import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Quotation, Company, FinancialYear } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const financialYearId = searchParams.get('financialYearId');
    const search = searchParams.get('search') || '';
    const action = searchParams.get('action');

    if (!companyId) return jsonError('companyId parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();

    if (action === 'next-number') {
      const company = await Company.findById(companyId);
      if (!company) return jsonError('Company not found', 404);
      const count = await Quotation.countDocuments({ companyId });
      const nextNum = (company.startingNumbers?.quotation || 1000) + count;
      const prefix = company.prefixes?.quotation || 'QT';
      return jsonSuccess({ quotationNumber: `${prefix}-${nextNum}` });
    }

    const query: any = { companyId };
    if (financialYearId && financialYearId !== 'ALL') {
      query.financialYearId = financialYearId;
    }

    if (search) {
      query.$or = [
        { quotationNumber: { $regex: search, $options: 'i' } },
        { customerId: { $regex: search, $options: 'i' } },
        { customerEmail: { $regex: search, $options: 'i' } },
      ];
    }

    const quotations = await Quotation.find(query).sort({ createdAt: -1 });
    return jsonSuccess(quotations);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const {
      companyId,
      financialYearId,
      customerId,
      customerEmail,
      customerMobile,
      quotationDate,
      validUntil,
      currency,
      exchangeRate = 1,
      items = [],
      subtotal,
      taxAmount = 0,
      discountAmount = 0,
      totalAmount,
      notes,
      terms,
    } = body;

    if (!companyId || !financialYearId || !customerId || !customerEmail || !totalAmount) {
      return jsonError('Missing required quotation fields', 400);
    }

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await connectToDatabase();

    const fy = await FinancialYear.findById(financialYearId);
    if (!fy) return jsonError('Financial Year not found', 404);
    if (fy.status === 'CLOSED' && !['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT'].includes(auth.role)) {
      return jsonError('Financial year is closed.', 403);
    }

    const company = await Company.findById(companyId);
    if (!company) return jsonError('Company not found', 404);

    // Auto Number Generation per company
    const count = await Quotation.countDocuments({ companyId });
    const nextNum = (company.startingNumbers?.quotation || 1000) + count;
    const prefix = company.prefixes?.quotation || 'QT';
    const quotationNumber = `${prefix}-${nextNum}`;

    const numRate = Number(exchangeRate) || 1;

    // Process item profits
    let vendorCostTotal = 0;
    let profitTotal = 0;

    const processedItems = items.map((item: any) => {
      const itemVendorCost = Number(item.vendorCost) || 0;
      const itemTotal = Number(item.total) || 0;
      const itemProfit = itemTotal - itemVendorCost;
      vendorCostTotal += itemVendorCost;
      profitTotal += itemProfit;
      return {
        ...item,
        profit: itemProfit,
      };
    });

    const quotation = await Quotation.create({
      quotationNumber,
      companyId,
      financialYearId,
      customerId,
      customerEmail,
      customerMobile: customerMobile || 'N/A',
      quotationDate: quotationDate || new Date().toISOString().split('T')[0],
      validUntil: validUntil || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      items: processedItems,
      subtotal: Number(subtotal) || Number(totalAmount),
      taxAmount: Number(taxAmount) || 0,
      discountAmount: Number(discountAmount) || 0,
      totalAmount: Number(totalAmount),
      baseTotalAmount: Number(totalAmount) * numRate,
      vendorCostTotal,
      profitTotal,
      notes: notes || '',
      terms: terms || company.termsAndConditions || '',
      status: 'DRAFT',
      createdBy: auth.userId,
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'CREATE_QUOTATION',
      module: 'QUOTATIONS',
      recordId: quotation._id.toString(),
      newValues: { quotationNumber, totalAmount },
    });

    return jsonSuccess(quotation, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
