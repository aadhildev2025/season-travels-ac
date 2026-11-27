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
        { referenceNumber: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } },
        { customerId: { $regex: search, $options: 'i' } },
        { customerEmail: { $regex: search, $options: 'i' } },
        { subject: { $regex: search, $options: 'i' } },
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
      customerName,
      customerEmail,
      customerMobile,
      referenceNumber,
      quotationNumber: customQuotationNumber,
      salesperson,
      subject,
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
      status: requestedStatus,
    } = body;

    if (!companyId || !financialYearId || !customerId || !totalAmount) {
      return jsonError('Missing required quotation fields (companyId, financialYearId, customerId, totalAmount)', 400);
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

    // Auto Number Generation or Custom Number
    let quotationNumber = customQuotationNumber && customQuotationNumber.trim();
    if (!quotationNumber) {
      const count = await Quotation.countDocuments({ companyId });
      const nextNum = (company.startingNumbers?.quotation || 1000) + count;
      const prefix = company.prefixes?.quotation || 'QT';
      quotationNumber = `${prefix}-${nextNum}`;
    }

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
      referenceNumber: referenceNumber || '',
      customerName: customerName || '',
      salesperson: salesperson || '',
      subject: subject || '',
      companyId,
      financialYearId,
      customerId,
      customerEmail: customerEmail || 'customer@season.local',
      customerMobile: customerMobile || 'N/A',
      quotationDate: quotationDate || new Date().toISOString().split('T')[0],
      validUntil: validUntil || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      currency: currency || company.defaultCurrency,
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
      status: requestedStatus || 'DRAFT',
      createdBy: auth.userId,
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'CREATE_QUOTATION',
      module: 'QUOTATIONS',
      recordId: quotation._id.toString(),
      newValues: { quotationNumber, totalAmount, status: quotation.status },
    });

    return jsonSuccess(quotation, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { id, _id, status, ...rest } = body;
    const quoteId = id || _id;

    if (!quoteId) return jsonError('Quotation ID is required', 400);

    await connectToDatabase();
    const existing = await Quotation.findById(quoteId);
    if (!existing) return jsonError('Quotation not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const updateData: any = { ...rest };
    if (status) updateData.status = status;

    const updated = await Quotation.findByIdAndUpdate(quoteId, updateData, { new: true });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: existing.companyId,
      action: 'UPDATE_QUOTATION_STATUS',
      module: 'QUOTATIONS',
      recordId: quoteId,
      newValues: { status: updated?.status },
    });

    return jsonSuccess(updated);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') || searchParams.get('_id');
    if (!id) return jsonError('Quotation ID is required', 400);

    await connectToDatabase();
    const existing = await Quotation.findById(id);
    if (!existing) return jsonError('Quotation not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await Quotation.findByIdAndDelete(id);

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: existing.companyId,
      action: 'DELETE_QUOTATION',
      module: 'QUOTATIONS',
      recordId: id,
      oldValues: { quotationNumber: existing.quotationNumber },
    });

    return jsonSuccess({ message: 'Quotation deleted successfully' });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
