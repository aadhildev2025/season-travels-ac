import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { Invoice, Company, FinancialYear, Customer, AccountingTransaction, Vendor, Bill } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { getCompanyInvoicePrefix } from '@/lib/countries';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const financialYearId = searchParams.get('financialYearId');
    const search = searchParams.get('search') || '';
    const country = searchParams.get('country') || '';
    const allCompanies = searchParams.get('allCompanies') === 'true' || companyId === 'ALL' || !companyId;

    await connectToDatabase();

    const query: any = {};

    if (!allCompanies && companyId) {
      if (!hasCompanyAccess(auth, companyId)) {
        return jsonError('Forbidden: No access to requested company', 403);
      }
      query.companyId = companyId;
    } else {
      // User requested all companies / global invoices
      if (auth.role !== 'SUPER_ADMIN' && (!auth.assignedCompanies || !auth.assignedCompanies.includes('*'))) {
        query.companyId = { $in: auth.assignedCompanies || [] };
      }
    }

    // Country filter
    if (country && country !== 'ALL') {
      const countryRegex = new RegExp(`^${country}$`, 'i');
      const matchingCompanies = await Company.find({
        $or: [
          { code: country.toUpperCase() },
          { country: countryRegex },
          { name: { $regex: country, $options: 'i' } },
        ],
      }).select('_id code country name').lean();

      const matchingIds = matchingCompanies.map((c) => c._id.toString());
      if (query.companyId && query.companyId.$in) {
        query.companyId = { $in: query.companyId.$in.filter((id: string) => matchingIds.includes(id)) };
      } else {
        query.companyId = { $in: matchingIds };
      }
    }

    if (financialYearId && financialYearId !== 'ALL') {
      query.financialYearId = financialYearId;
    }

    if (search) {
      query.$or = [
        { invoiceNumber: { $regex: search, $options: 'i' } },
        { customerId: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } },
        { paymentStatus: { $regex: search, $options: 'i' } },
      ];
    }

    const [invoices, allCompaniesList, allCustomersList] = await Promise.all([
      Invoice.find(query).sort({ createdAt: -1 }).lean(),
      Company.find({}).select('_id name code country defaultCurrency prefixes startingNumbers').lean(),
      Customer.find({}).select('customerId fullName displayName').lean(),
    ]);

    const compMap = new Map(allCompaniesList.map((c) => [c._id.toString(), c]));
    const custMap = new Map(allCustomersList.map((cu: any) => [cu.customerId, cu.displayName || cu.fullName]));

    const enrichedInvoices = invoices.map((inv: any) => {
      const comp = compMap.get(inv.companyId?.toString());
      const custName = inv.customerName || custMap.get(inv.customerId) || inv.customerId;
      return {
        ...inv,
        customerName: custName,
        companyName: comp?.name || '',
        companyCode: comp?.code || '',
        companyCountry: comp?.country || '',
        companyCurrency: comp?.defaultCurrency || inv.currency || 'SEK',
      };
    });

    return jsonSuccess(enrichedInvoices);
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
    const prefix = getCompanyInvoicePrefix(company);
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
    const formattedNum = nextNum < 1000 ? String(nextNum).padStart(4, '0') : String(nextNum);
    let invoiceNumber = `${prefix}-${formattedNum}`;
    while (await Invoice.exists({ companyId, invoiceNumber })) {
      nextNum++;
      invoiceNumber = `${prefix}-${nextNum < 1000 ? String(nextNum).padStart(4, '0') : nextNum}`;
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

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    await connectToDatabase();
    const body = await req.json();
    const { id, vendorCostVendorId, vendorCostAmount, vendorCostPaid, vendorCostNote } = body;

    if (!id) return jsonError('Invoice id is required', 400);

    const invoice = await Invoice.findById(id);
    if (!invoice) return jsonError('Invoice not found', 404);

    if (!hasCompanyAccess(auth, invoice.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    if (invoice.vendorCostPaid) {
      return jsonError('Vendor cost is already marked as paid and locked', 400);
    }

    const updateData: any = {};
    if (vendorCostVendorId !== undefined) updateData.vendorCostVendorId = vendorCostVendorId;
    if (vendorCostAmount !== undefined) updateData.vendorCostAmount = Number(vendorCostAmount) || 0;
    if (vendorCostPaid !== undefined) updateData.vendorCostPaid = Boolean(vendorCostPaid);
    if (vendorCostNote !== undefined) updateData.vendorCostNote = vendorCostNote;

    const updated = await Invoice.findByIdAndUpdate(id, { $set: updateData }, { new: true });

    // When marked as PAID with a valid vendor and amount, sync to Purchase Bills
    const finalPaid = vendorCostPaid !== undefined ? Boolean(vendorCostPaid) : invoice.vendorCostPaid;
    const finalVendorId = vendorCostVendorId !== undefined ? vendorCostVendorId : invoice.vendorCostVendorId;
    const finalAmount = vendorCostAmount !== undefined ? (Number(vendorCostAmount) || 0) : (invoice.vendorCostAmount || 0);
    const finalNote = vendorCostNote !== undefined ? vendorCostNote : (invoice.vendorCostNote || '');

    if (finalPaid && finalVendorId && finalAmount > 0) {
      const vendorDoc = await Vendor.findById(finalVendorId).lean();
      const resolvedVendorName = (vendorDoc as any)?.vendorName || (vendorDoc as any)?.displayName || 'Vendor';
      const billNumber = `BILL-${invoice.invoiceNumber}`;

      await Bill.findOneAndUpdate(
        { companyId: invoice.companyId, orderNumber: invoice.invoiceNumber },
        {
          $set: {
            billNumber,
            vendorId: finalVendorId,
            vendorName: resolvedVendorName,
            companyId: invoice.companyId,
            financialYearId: invoice.financialYearId || '',
            billDate: new Date().toISOString().split('T')[0],
            orderNumber: invoice.invoiceNumber,
            currency: invoice.currency || 'SEK',
            items: [
              {
                itemName: `Vendor / Ticket Cost (${invoice.invoiceNumber})`,
                quantity: 1,
                unitPrice: finalAmount,
                total: finalAmount,
              },
            ],
            subtotal: finalAmount,
            taxAmount: 0,
            totalAmount: finalAmount,
            paidAmount: finalAmount,
            status: 'PAID',
            notes: finalNote || `Vendor payment for Invoice ${invoice.invoiceNumber}`,
          },
        },
        { upsert: true, new: true }
      );
    }

    return jsonSuccess({ invoice: updated });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
