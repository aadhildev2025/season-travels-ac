import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { Invoice, Company, FinancialYear, AccountingTransaction } from '@/models';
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

    if (!companyId) return jsonError('companyId parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();

    const query: any = { companyId };
    if (financialYearId && financialYearId !== 'ALL') {
      query.financialYearId = financialYearId;
    }

    if (search) {
      query.$or = [
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { customerId: { $regex: search, $options: 'i' } },
        { paymentStatus: { $regex: search, $options: 'i' } },
      ];
    }

    const invoices = await Invoice.find(query).sort({ createdAt: -1 });
    return jsonSuccess(invoices);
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
      invoiceDate,
      dueDate,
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

    if (!companyId || !financialYearId || !customerId || !totalAmount) {
      return jsonError('Missing required invoice fields', 400);
    }

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await connectToDatabase();

    const fy = await FinancialYear.findById(financialYearId);
    if (!fy) return jsonError('Financial Year not found', 404);

    if (fy.status === 'CLOSED' && !['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT'].includes(auth.role)) {
      return jsonError('Financial year is closed. Modifying closed years requires administrator privileges.', 403);
    }

    const company = await Company.findById(companyId);
    if (!company) return jsonError('Company not found', 404);

    // Backend Unique Per-Company Invoice Numbering Engine (Collision-Free)
    const prefix = company.prefixes?.invoice || 'INV';
    const existingInvoices = await Invoice.find({ companyId }, { invoiceNumber: 1 }).lean();
    let maxNum = (company.startingNumbers?.invoice || 1000) - 1;
    existingInvoices.forEach((inv) => {
      if (inv.invoiceNumber) {
        const match = inv.invoiceNumber.match(/(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
    });
    let nextNum = maxNum + 1;
    let invoiceNumber = `${prefix}-${nextNum}`;
    while (await Invoice.exists({ companyId, invoiceNumber })) {
      nextNum++;
      invoiceNumber = `${prefix}-${nextNum}`;
    }

    const numRate = Number(exchangeRate) || 1;
    const numTotal = Number(totalAmount);

    let vendorCostTotal = 0;
    let profitTotal = 0;

    const processedItems = items.map((item: any) => {
      const itemVendorCost = Number(item.vendorCost) || 0;
      const itemTotal = Number(item.total) || Number(item.unitPrice) * (Number(item.quantity) || 1);
      const itemProfit = itemTotal - itemVendorCost;
      vendorCostTotal += itemVendorCost;
      profitTotal += itemProfit;
      return {
        ...item,
        total: itemTotal,
        profit: itemProfit,
      };
    });

    const invoice = await Invoice.create({
      invoiceNumber,
      companyId,
      financialYearId,
      customerId,
      invoiceDate: invoiceDate || new Date().toISOString().split('T')[0],
      dueDate: dueDate || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      items: processedItems,
      subtotal: Number(subtotal) || numTotal,
      taxAmount: Number(taxAmount) || 0,
      discountAmount: Number(discountAmount) || 0,
      totalAmount: numTotal,
      paidAmount: 0,
      outstandingAmount: numTotal,
      baseTotalAmount: numTotal * numRate,
      basePaidAmount: 0,
      baseOutstandingAmount: numTotal * numRate,
      vendorCostTotal,
      profitTotal,
      paymentStatus: 'ISSUED',
      notes: notes || '',
      terms: terms || company.termsAndConditions || '',
      createdBy: auth.userId,
    });

    // Create Accounting Transaction (Accounts Receivable -> Sales Revenue)
    await AccountingTransaction.create({
      transactionNumber: `TX-${Date.now()}`,
      companyId,
      financialYearId,
      transactionDate: invoice.invoiceDate,
      sourceModule: 'INVOICE',
      sourceId: invoice._id.toString(),
      description: `Invoice ${invoiceNumber} created for Customer ${customerId}`,
      accountDebit: 'Accounts Receivable',
      accountCredit: 'Sales Revenue',
      amount: numTotal,
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      baseAmount: numTotal * numRate,
      createdBy: auth.userId,
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'CREATE_INVOICE',
      module: 'INVOICING',
      recordId: invoice._id.toString(),
      newValues: { invoiceNumber, totalAmount: numTotal },
    });

    return jsonSuccess(invoice, 201);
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
    if (!id) return jsonError('Invoice ID is required', 400);

    await connectToDatabase();
    let existing = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      existing = await Invoice.findById(id);
    }
    if (!existing) {
      existing = await Invoice.findOne({ invoiceNumber: id });
    }
    if (!existing) return jsonError('Invoice not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await Invoice.findByIdAndDelete(existing._id);
    await AccountingTransaction.deleteMany({ sourceId: existing._id.toString() });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: existing.companyId,
      action: 'DELETE_INVOICE',
      module: 'INVOICING',
      recordId: existing._id.toString(),
      oldValues: { invoiceNumber: existing.invoiceNumber },
    });

    return jsonSuccess({ message: 'Invoice deleted successfully' });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
