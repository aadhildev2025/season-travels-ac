import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { Invoice, Company, FinancialYear, Customer, AccountingTransaction, Vendor, Bill, Item, Payment, Quotation, CreditNote } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { getCompanyInvoicePrefix, computeNextSeqNumber } from '@/lib/countries';
import { buildBillItemsFromInvoice } from '@/lib/bill-items';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const financialYearId = searchParams.get('financialYearId');
    const search = searchParams.get('search') || '';
    const country = searchParams.get('country') || '';
    const action = searchParams.get('action') || '';
    const allCompanies = searchParams.get('allCompanies') === 'true' || companyId === 'ALL' || !companyId;

    await connectToDatabase();

    const invoiceIdParam = searchParams.get('id');
    if (invoiceIdParam) {
      const inv: any = await Invoice.findById(invoiceIdParam).lean();
      if (!inv) return jsonError('Invoice not found', 404);
      if (!hasCompanyAccess(auth, inv.companyId)) {
        return jsonError('Forbidden: No access to requested company', 403);
      }
      if (Array.isArray(inv.items) && inv.items.some((it: any) => !it.imageUrl && !it.logoUrl)) {
        const names = inv.items.map((it: any) => it.airlineName || it.itemName).filter(Boolean);
        if (names.length > 0) {
          const catalogItems = await Item.find({ companyId: inv.companyId, name: { $in: names } })
            .select('name imageUrl')
            .lean();
          const imgMap = new Map<string, string>();
          catalogItems.forEach((ci: any) => {
            if (ci.name && ci.imageUrl) imgMap.set(ci.name.trim().toUpperCase(), ci.imageUrl);
          });
          inv.items = inv.items.map((it: any) => {
            if (it.imageUrl || it.logoUrl) return it;
            const key = String(it.airlineName || it.itemName || '').trim().toUpperCase();
            const found = imgMap.get(key);
            return found ? { ...it, imageUrl: found } : it;
          });
        }
      }
      return jsonSuccess(inv);
    }

    if (action === 'next-number' && companyId && companyId !== 'ALL') {
      if (!hasCompanyAccess(auth, companyId)) {
        return jsonError('Forbidden: No access to requested company', 403);
      }
      const company = await Company.findById(companyId).lean();
      if (!company) return jsonError('Company not found', 404);
      const prefix = getCompanyInvoicePrefix(company);
      const existingInvoices = await Invoice.find({ companyId }, { invoiceNumber: 1 }).lean();
      let nextNum = computeNextSeqNumber(
        existingInvoices.map((inv: any) => inv.invoiceNumber),
        (company as any).startingNumbers?.invoice ?? 1000
      );
      let invoiceNumber = `${prefix}${String(nextNum).padStart(5, '0')}`;
      while (await Invoice.exists({ companyId, invoiceNumber })) {
        nextNum++;
        invoiceNumber = `${prefix}${String(nextNum).padStart(5, '0')}`;
      }
      return jsonSuccess({ invoiceNumber });
    }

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
        { pnr: { $regex: search, $options: 'i' } },
        { referenceNumber: { $regex: search, $options: 'i' } },
        { bookingReference: { $regex: search, $options: 'i' } },
        { customerId: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } },
        { paymentStatus: { $regex: search, $options: 'i' } },
      ];
    }

    const [invoicesRaw, allCompaniesList, allCustomersList] = await Promise.all([
      Invoice.find(query)
        .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
        .sort({ createdAt: -1 })
        .lean(),
      Company.find({}).select('_id name code country defaultCurrency prefixes startingNumbers').lean(),
      Customer.find({}).select('customerId fullName displayName').lean(),
    ]);

    const extractSeqNum = (numStr: any) => {
      const m = String(numStr || '').match(/(\d+)(?!.*\d)/);
      return m ? parseInt(m[1], 10) : 0;
    };
    const invoices = [...invoicesRaw].sort((a: any, b: any) => {
      const na = extractSeqNum(a.invoiceNumber);
      const nb = extractSeqNum(b.invoiceNumber);
      if (nb !== na) return nb - na;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    const compMap = new Map(allCompaniesList.map((c) => [c._id.toString(), c]));
    const custMap = new Map(allCustomersList.map((cu: any) => [cu.customerId, cu.displayName || cu.fullName]));

    const enrichedInvoices = invoices.map((inv: any) => {
      const comp = compMap.get(inv.companyId?.toString());
      const custName = inv.customerName || custMap.get(inv.customerId) || inv.customerId;
      return {
        ...inv,
        invoiceNumber: String(inv.invoiceNumber || '').replace(/-/g, ''),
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
      invoiceNumber: requestedInvoiceNumber,
      customerId,
      customerName,
      customerEmail,
      customerMobile,
      bookingReference,
      pnr,
      subject,
      salesperson,
      invoiceDate,
      dueDate,
      currency,
      exchangeRate = 1,
      items = [],
      subtotal,
      taxAmount = 0,
      discountAmount = 0,
      totalAmount,
      quotePaymentStatus,
      paymentStatus: requestedPaymentStatus,
      notes,
      terms,
    } = body;

    if (!companyId || !customerId || !totalAmount) {
      return jsonError('Missing required invoice fields', 400);
    }

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await connectToDatabase();

    const [fyDoc, company, existingInvoices] = await Promise.all([
      financialYearId
        ? FinancialYear.findById(financialYearId).lean()
        : FinancialYear.findOne({ companyId, status: 'OPEN' }).lean().then((f) => f || FinancialYear.findOne({ companyId }).lean()),
      Company.findById(companyId).select('defaultCurrency code country name prefixes startingNumbers termsAndConditions').lean(),
      Invoice.find({ companyId }, { invoiceNumber: 1 }).lean(),
    ]);

    const fy: any = fyDoc;
    if (!fy) return jsonError('Financial Year not found for company', 404);
    const resolvedFyId = fy._id.toString();

    if (fy.status === 'CLOSED' && !['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT'].includes(auth.role)) {
      return jsonError('Financial year is closed. Modifying closed years requires administrator privileges.', 403);
    }

    if (!company) return jsonError('Company not found', 404);

    // Backend Unique Per-Company Invoice Numbering Engine (Collision-Free)
    const prefix = getCompanyInvoicePrefix(company);
    let invoiceNumber = (requestedInvoiceNumber || '').trim();
    if (invoiceNumber) {
      if (await Invoice.exists({ companyId, invoiceNumber })) {
        return jsonError(`Invoice number "${invoiceNumber}" already exists.`, 400);
      }
    } else {
      let nextNum = computeNextSeqNumber(
        existingInvoices.map((inv) => inv.invoiceNumber),
        (company as any).startingNumbers?.invoice ?? 1000
      );
      invoiceNumber = `${prefix}${String(nextNum).padStart(5, '0')}`;
      while (await Invoice.exists({ companyId, invoiceNumber })) {
        nextNum++;
        invoiceNumber = `${prefix}${String(nextNum).padStart(5, '0')}`;
      }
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
      const rawImg = String(item.imageUrl || item.logoUrl || '');
      const safeImg = rawImg.startsWith('data:') && rawImg.length > 8192 ? '' : rawImg;
      return {
        ...item,
        imageUrl: safeImg,
        logoUrl: safeImg,
        total: itemTotal,
        profit: itemProfit,
      };
    });

    const isMarkedPaid = quotePaymentStatus === 'PAID' || requestedPaymentStatus === 'PAID';
    const isMarkedDraft = requestedPaymentStatus === 'DRAFT';

    if (customerId) {
      const hasCust = await Customer.exists({
        companyId,
        $or: [
          { customerId },
          ...(/^[a-f0-9]{24}$/i.test(String(customerId)) ? [{ _id: customerId }] : []),
        ],
      });
      if (!hasCust) {
        const parts = String(customerName || '').trim().split(/\s+/);
        await Customer.create({
          customerId,
          companyId,
          customerType: 'INDIVIDUAL',
          firstName: parts[0] || '',
          lastName: parts.slice(1).join(' '),
          displayName: customerName || customerId,
          fullName: customerName || customerId,
          email: customerEmail || '',
          mobile: customerMobile || '',
          country: company.country || 'Sweden',
          preferredCurrency: company.defaultCurrency || currency || 'SEK',
          status: 'ACTIVE',
        }).catch(() => {});
      }
    }

    const invoice = await Invoice.create({
      invoiceNumber,
      companyId,
      financialYearId: resolvedFyId,
      customerId,
      customerName: customerName || '',
      customerEmail: customerEmail || '',
      customerMobile: customerMobile || '',
      bookingReference: (bookingReference || pnr || '').trim() || 'HOLD',
      pnr: (pnr || bookingReference || '').trim(),
      subject: subject || '',
      salesperson: salesperson || auth.email || '',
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
      paidAmount: isMarkedPaid ? numTotal : 0,
      outstandingAmount: isMarkedPaid ? 0 : numTotal,
      baseTotalAmount: numTotal * numRate,
      basePaidAmount: isMarkedPaid ? numTotal * numRate : 0,
      baseOutstandingAmount: isMarkedPaid ? 0 : numTotal * numRate,
      vendorCostTotal,
      profitTotal,
      quotePaymentStatus: quotePaymentStatus === 'PAID' ? 'PAID' : 'DUE',
      paymentStatus: isMarkedPaid ? 'PAID' : isMarkedDraft ? 'DRAFT' : 'ISSUED',
      notes: notes || '',
      terms: terms || company.termsAndConditions || '',
      createdBy: auth.userId,
    });

    // Create Accounting Transaction (Accounts Receivable -> Sales Revenue) & fire-and-forget audit log
    await AccountingTransaction.create({
      transactionNumber: `TX-${Date.now()}`,
      companyId,
      financialYearId: resolvedFyId,
      transactionDate: invoice.invoiceDate,
      sourceModule: 'INVOICE',
      sourceId: invoice._id.toString(),
      description: `Invoice ${invoiceNumber} created for Customer ${customerId}`,
      accountDebit: 'Accounts Receivable',
      accountCredit: 'Sales Revenue',
      amount: numTotal,
      currency,
      exchangeRate: numRate,
      baseCurrency: (company as any).defaultCurrency,
      baseAmount: numTotal * numRate,
      createdBy: auth.userId,
    });

    void recordAuditLog({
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
    if (!['SUPER_ADMIN', 'COMPANY_ADMIN', 'STAFF'].includes(auth.role)) {
      return jsonError('Forbidden: Insufficient permissions to delete invoice', 403);
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') || searchParams.get('_id');
    if (!id) return jsonError('Invoice ID is required', 400);

    await connectToDatabase();

    let existing: any = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      existing = await Invoice.findById(id).select('_id companyId invoiceNumber quotationId').lean();
    }
    if (!existing) {
      existing = await Invoice.findOne({ invoiceNumber: id }).select('_id companyId invoiceNumber quotationId').lean();
    }
    if (!existing) return jsonError('Invoice not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const quoteFilters: any[] = [{ convertedInvoiceId: existing._id.toString() }];
    if (existing.quotationId && mongoose.Types.ObjectId.isValid(existing.quotationId)) {
      quoteFilters.push({ _id: existing.quotationId });
    }

    await Promise.all([
      Invoice.findByIdAndDelete(existing._id),
      AccountingTransaction.deleteMany({ sourceId: existing._id.toString() }),
      Payment.deleteMany({ invoiceId: existing._id.toString(), entityType: 'CUSTOMER' }),
      Quotation.updateMany(
        { $or: quoteFilters },
        { $set: { status: 'DRAFT' }, $unset: { convertedInvoiceId: 1 } }
      ),
    ]);

    void recordAuditLog({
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
    const {
      id,
      attachments,
      vendorCostVendorId,
      vendorCostAmount,
      vendorCostPaid,
      vendorCostNote,
      vendorCostPaymentMethod,
      vendorCostDate,
      vendorCostItems,
      vendorBillNumber,
      vendorDescription,
      vendorCostDraft,
    } = body;

    if (!id) return jsonError('Invoice id is required', 400);

    const invoice: any = await Invoice.findById(id)
      .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
      .lean();
    if (!invoice) return jsonError('Invoice not found', 404);

    if (!hasCompanyAccess(auth, invoice.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    // Handle general invoice edits (from Edit Invoice builder)
    if (body.editInvoice) {
      const nextTotal = body.totalAmount !== undefined ? Number(body.totalAmount) : Number(invoice.totalAmount || 0);
      const paidAmt = Number(invoice.paidAmount || 0);
      const nextOutstanding = Math.max(0, nextTotal - paidAmt);
      const nextPaymentStatus =
        invoice.paymentStatus === 'CREDIT'
          ? 'CREDIT'
          : nextOutstanding <= 0
          ? 'PAID'
          : paidAmt > 0
          ? 'PARTIALLY_PAID'
          : body.paymentStatus || invoice.paymentStatus || 'ISSUED';
      const invRate = Number(body.exchangeRate ?? invoice.exchangeRate) || 1;

      const updatedInvoice = await Invoice.findByIdAndUpdate(
        id,
        {
          $set: {
            ...(body.invoiceNumber ? { invoiceNumber: body.invoiceNumber } : {}),
            ...(body.customerId ? { customerId: body.customerId } : {}),
            ...(body.customerName !== undefined ? { customerName: body.customerName } : {}),
            ...(body.customerEmail !== undefined ? { customerEmail: body.customerEmail } : {}),
            ...(body.customerMobile !== undefined ? { customerMobile: body.customerMobile } : {}),
            ...(body.bookingReference !== undefined ? { bookingReference: body.bookingReference } : {}),
            ...(body.pnr !== undefined ? { pnr: body.pnr } : {}),
            ...(body.salesperson !== undefined ? { salesperson: body.salesperson } : {}),
            ...(body.subject !== undefined ? { subject: body.subject } : {}),
            ...(body.invoiceDate ? { invoiceDate: body.invoiceDate } : {}),
            ...(body.dueDate ? { dueDate: body.dueDate } : {}),
            ...(body.currency ? { currency: body.currency } : {}),
            ...(body.quotePaymentStatus ? { quotePaymentStatus: body.quotePaymentStatus } : {}),
            ...(Array.isArray(body.items) ? { items: body.items } : {}),
            ...(body.subtotal !== undefined ? { subtotal: Number(body.subtotal) } : {}),
            ...(body.discountAmount !== undefined ? { discountAmount: Number(body.discountAmount) } : {}),
            totalAmount: nextTotal,
            outstandingAmount: nextOutstanding,
            paymentStatus: nextPaymentStatus,
            ...(body.notes !== undefined ? { notes: body.notes } : {}),
            ...(body.terms !== undefined ? { terms: body.terms } : {}),
          },
        },
        { new: true }
      );
      await Bill.updateMany(
        {
          companyId: invoice.companyId,
          $or: [
            { invoiceId: id.toString() },
            ...(invoice.invoiceNumber ? [{ orderNumber: invoice.invoiceNumber }] : []),
          ],
        },
        {
          $set: {
            ...(body.bookingReference !== undefined ? { bookingReference: body.bookingReference } : {}),
          },
        }
      );
      return jsonSuccess(updatedInvoice);
    }

    // Handle standalone Invoice Status update (from Invoice Status dropdown)
    if (
      body.quotePaymentStatus !== undefined &&
      !body.editInvoice &&
      vendorCostItems === undefined &&
      vendorCostVendorId === undefined &&
      attachments === undefined
    ) {
      const nextStatus = String(body.quotePaymentStatus);
      const effectiveTotal = Number(invoice.totalAmount || 0);
      const invStatusUpdate: any = { quotePaymentStatus: nextStatus };

      if (invoice.paymentStatus !== 'CREDIT') {
        if (nextStatus === 'PAID') {
          invStatusUpdate.paymentStatus = 'PAID';
          invStatusUpdate.paidAmount = effectiveTotal;
          invStatusUpdate.outstandingAmount = 0;
        } else {
          invStatusUpdate.paymentStatus = nextStatus === 'PARTLY_PAID' ? 'PARTIALLY_PAID' : nextStatus;
          const recordedPayments = await Payment.find({
            companyId: invoice.companyId,
            invoiceId: id.toString(),
          }).lean();
          const actualPaid = recordedPayments.reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0);
          invStatusUpdate.paidAmount = actualPaid;
          invStatusUpdate.outstandingAmount = Math.max(0, effectiveTotal - actualPaid);
        }
      }

      const updatedWithStatus = await Invoice.findByIdAndUpdate(
        id,
        { $set: invStatusUpdate },
        { new: true }
      );
      return jsonSuccess({ invoice: updatedWithStatus });
    }

    // Handle standalone Booking Reference update (even if vendor cost is paid/locked)
    if (
      body.bookingReference !== undefined &&
      vendorCostItems === undefined &&
      vendorCostVendorId === undefined &&
      attachments === undefined
    ) {
      const nextBookingRef = String(body.bookingReference || '').trim();
      const updatedWithRef = await Invoice.findByIdAndUpdate(
        id,
        { $set: { bookingReference: nextBookingRef, pnr: nextBookingRef } },
        { new: true }
      );
      await Promise.all([
        Bill.updateMany(
          {
            companyId: invoice.companyId,
            $or: [
              { invoiceId: id.toString() },
              ...(invoice.invoiceNumber ? [{ orderNumber: invoice.invoiceNumber }] : []),
            ],
          },
          { $set: { bookingReference: nextBookingRef } }
        ),
        CreditNote.updateMany(
          {
            companyId: invoice.companyId,
            $or: [
              { invoiceId: id.toString() },
              { passengerInvoiceId: id.toString() },
              ...(invoice.invoiceNumber ? [{ passengerInvoiceNumber: invoice.invoiceNumber }] : []),
            ],
          },
          { $set: { bookingReference: nextBookingRef } }
        ),
      ]);
      return jsonSuccess({ invoice: updatedWithRef });
    }

    // Handle attachment updates independently of vendor cost lock
    if (attachments !== undefined) {
      const updatedWithAtt = await Invoice.findByIdAndUpdate(
        id,
        { $set: { attachments: Array.isArray(attachments) ? attachments : [] } },
        { new: true }
      );
      return jsonSuccess({ invoice: updatedWithAtt });
    }

    const existingVendorItems: any[] = Array.isArray((invoice as any).vendorCostItems)
      ? (invoice as any).vendorCostItems
      : [];
    const incomingItems: any[] = Array.isArray(vendorCostItems) ? vendorCostItems : [];

    // Lock only if already fully paid and no new separate item payments are being added
    if (invoice.vendorCostPaid && incomingItems.length === 0) {
      return jsonError('Vendor cost is already marked as paid and locked', 400);
    }

    const effectiveDate = vendorCostDate || new Date().toISOString().split('T')[0];
    const cleanInvNum = String(invoice.invoiceNumber || '').replace(/-\d+$/, '').trim();
    const shouldSyncBills =
      (vendorCostVendorId !== undefined || invoice.vendorCostVendorId || incomingItems.some((x: any) => x.vendorId)) &&
      (Number(vendorCostAmount) || 0) >= 0 &&
      (incomingItems.length > 0 || vendorCostAmount !== undefined);

    const [vendorDoc, invCompany, catalogDocs, existingBillsCount] = await Promise.all([
      vendorCostVendorId ? Vendor.findById(vendorCostVendorId).select('vendorName displayName').lean() : null,
      !body.vendorCostCurrency ? Company.findById(invoice.companyId).select('defaultCurrency').lean() : null,
      shouldSyncBills ? Item.find({ companyId: invoice.companyId }).select('name airlineCode').lean() : Promise.resolve([]),
      shouldSyncBills
        ? Bill.countDocuments({
            companyId: invoice.companyId,
            orderNumber: { $regex: `^${cleanInvNum}(-\\d+)?$` },
          })
        : Promise.resolve(0),
    ]);
    const vendorBillCurrency = body.vendorCostCurrency || (invCompany as any)?.defaultCurrency || invoice.currency || 'SEK';
    const resolvedVendorName = (vendorDoc as any)?.vendorName || (vendorDoc as any)?.displayName || 'Vendor';

    const mergedVendorItems = [
      ...existingVendorItems,
      ...incomingItems.map((it: any) => ({
        itemIndex: Number(it.itemIndex),
        itemName: it.itemName || '',
        description: (it.description || '').trim(),
        vendorId: it.vendorId || vendorCostVendorId || '',
        vendorName: it.vendorName || resolvedVendorName,
        amount: Number(it.amount) || 0,
        currency: vendorBillCurrency,
        date: effectiveDate,
        note: vendorCostNote || '',
      })),
    ];

    const isDraftBill = Boolean(vendorCostDraft);
    const totalItemsCount = Array.isArray(invoice.items) ? invoice.items.length : 0;
    const paidItemIndices = new Set(mergedVendorItems.map((it: any) => it.itemIndex));
    const allItemsPaid = isDraftBill
      ? false
      : totalItemsCount > 0 && incomingItems.length > 0
        ? paidItemIndices.size >= totalItemsCount
        : Boolean(vendorCostPaid);

    const totalPaidCost =
      mergedVendorItems.length > 0
        ? mergedVendorItems.reduce((sum: number, it: any) => sum + (Number(it.amount) || 0), 0)
        : Number(vendorCostAmount) || 0;

    const updateData: any = {};
    if (vendorCostVendorId !== undefined) updateData.vendorCostVendorId = vendorCostVendorId;
    if (vendorCostAmount !== undefined) updateData.vendorCostAmount = totalPaidCost;
    if (vendorCostDate !== undefined) updateData.vendorCostDate = effectiveDate;
    if (incomingItems.length > 0) updateData.vendorCostItems = mergedVendorItems;
    updateData.vendorCostPaid = allItemsPaid;
    if (vendorCostNote !== undefined) updateData.vendorCostNote = vendorCostNote;

    const invoiceUpdatePromise = Invoice.findByIdAndUpdate(id, { $set: updateData }, { new: true })
      .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
      .lean();

    // When marked as PAID (or Draft) with a valid vendor and amount, sync to Purchase Bills (grouped by per-item vendor)
    const finalVendorId = vendorCostVendorId !== undefined ? vendorCostVendorId : invoice.vendorCostVendorId;
    const batchAmount = Number(vendorCostAmount) || 0;
    const finalNote = isDraftBill ? (vendorCostNote || '') : (vendorCostNote || '');

    let billSyncPromise: Promise<any> = Promise.resolve();

    if (shouldSyncBills && (finalVendorId || incomingItems.some((x: any) => x.vendorId)) && batchAmount >= 0) {
      const catalogMap = new Map<string, any>();
      (catalogDocs as any[]).forEach((ci: any) => {
        if (ci.name) catalogMap.set(ci.name.trim().toUpperCase(), ci);
      });

      const resolvedPayMethod = vendorCostPaymentMethod || 'TRUSTLY_PAYMENT';

      // Group incoming items by vendorId so different vendors create separate bills: SV1001, SV1001-1, SV1001-2...
      const groups: Array<{ vId: string; vName: string; items: any[]; amount: number }> = [];
      if (incomingItems.length > 0) {
        const groupMap = new Map<string, { vId: string; vName: string; items: any[]; amount: number }>();
        for (const it of incomingItems) {
          const vId = String(it.vendorId || finalVendorId || '').trim();
          if (!vId) continue;
          let g = groupMap.get(vId);
          if (!g) {
            const vName =
              String(it.vendorName || '').trim() ||
              (vId === String(vendorCostVendorId || '') ? resolvedVendorName : 'Vendor');
            g = { vId, vName, items: [], amount: 0 };
            groupMap.set(vId, g);
            groups.push(g);
          }
          g.items.push(it);
          g.amount += Number(it.amount) || 0;
        }
      } else if (finalVendorId) {
        groups.push({ vId: String(finalVendorId), vName: resolvedVendorName, items: [], amount: batchAmount });
      }

      const rawInvoicePnr = String(invoice.bookingReference || (invoice as any).pnr || '').trim();
      const splitPnrs = rawInvoicePnr
        .split('-')
        .map((s) => s.trim())
        .filter(Boolean);

      const tasks: Promise<any>[] = [];

      if (existingBillsCount > 0 && splitPnrs.length > 1) {
        tasks.push(
          Bill.updateOne(
            { companyId: invoice.companyId, orderNumber: cleanInvNum },
            { $set: { bookingReference: splitPnrs[0], pnr: splitPnrs[0] } }
          ).exec()
        );
      }

      groups.forEach((grp, gIdx) => {
        if (grp.amount < 0) return;
        const seqNum = existingBillsCount + gIdx;
        const suffix = seqNum > 0 ? `-${seqNum}` : '';
        const billNumber =
          groups.length === 1 && (vendorBillNumber || '').trim()
            ? (vendorBillNumber || '').trim()
            : `BILL${cleanInvNum}${suffix}`;
        const orderRef = `${cleanInvNum}${suffix}`;
        const billItems = buildBillItemsFromInvoice(invoice, grp.items, grp.amount, catalogMap, vendorDescription);
        const isMultiVendorSplit = groups.length > 1 || existingBillsCount > 0;
        const billBookingRef =
          isMultiVendorSplit && splitPnrs.length > 1
            ? splitPnrs[seqNum] || splitPnrs[splitPnrs.length - 1] || rawInvoicePnr
            : rawInvoicePnr;

        tasks.push(
          Bill.findOneAndUpdate(
            { companyId: invoice.companyId, orderNumber: orderRef },
            {
              $set: {
                billNumber,
                vendorId: grp.vId,
                vendorName: grp.vName,
                companyId: invoice.companyId,
                financialYearId: invoice.financialYearId || '',
                billDate: effectiveDate,
                dueDate: effectiveDate,
                orderNumber: orderRef,
                bookingReference: billBookingRef,
                pnr: billBookingRef,
                currency: vendorBillCurrency,
                items: billItems,
                subtotal: grp.amount,
                taxAmount: 0,
                totalAmount: grp.amount,
                paidAmount: isDraftBill ? 0 : grp.amount,
                status: isDraftBill ? 'DRAFT' : 'PAID',
                paymentMethod: resolvedPayMethod,
                notes: finalNote || '',
              },
            },
            { upsert: true, new: true }
          )
            .select('_id')
            .lean()
            .then((savedBill: any) => {
              if (isDraftBill || !savedBill?._id) return;
              return Payment.findOneAndUpdate(
                {
                  companyId: invoice.companyId,
                  entityType: 'VENDOR',
                  invoiceId: savedBill._id.toString(),
                },
                {
                  $set: {
                    amount: grp.amount,
                    baseAmount: grp.amount,
                    paymentDate: effectiveDate,
                    paymentMethod: resolvedPayMethod,
                  },
                  $setOnInsert: {
                    companyId: invoice.companyId,
                    financialYearId: invoice.financialYearId || 'DEFAULT',
                    paymentNumber: `VPAY-${Date.now().toString().slice(-6)}-${gIdx + 1}`,
                    entityType: 'VENDOR',
                    entityId: grp.vId,
                    entityName: grp.vName,
                    invoiceId: savedBill._id.toString(),
                    currency: vendorBillCurrency,
                    exchangeRate: 1,
                    baseCurrency: vendorBillCurrency,
                    referenceNumber: billNumber,
                    notes: finalNote || '',
                    createdBy: auth.userId,
                  },
                },
                { upsert: true }
              ).exec();
            })
        );
      });

      billSyncPromise = Promise.all(tasks);
    }

    const [updated] = await Promise.all([invoiceUpdatePromise, billSyncPromise]);

    return jsonSuccess({ invoice: updated });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
