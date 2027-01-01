import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { Quotation, Company, FinancialYear, Customer, Invoice, Item, Payment } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

function getQuotationPrefix(company: any): string {
  const code = String(company?.code || '').toUpperCase();
  const country = String(company?.country || '').toLowerCase();
  const raw = String(company?.prefixes?.quotation || '').trim().toUpperCase();
  if (raw && !['QT', 'SE-QT', 'DK-QT', 'IT-QT', 'LK-QT', 'AE-QT'].includes(raw)) {
    return raw;
  }
  if (code === 'DK' || country.includes('denmark')) {
    return 'DK';
  }
  return 'QT';
}

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const financialYearId = searchParams.get('financialYearId');
    const search = searchParams.get('search') || '';
    const action = searchParams.get('action');
    const id = searchParams.get('id') || searchParams.get('_id');

    if (!companyId) return jsonError('companyId parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();

    if (id) {
      let quotation: any = null;
      if (mongoose.Types.ObjectId.isValid(id)) {
        quotation = await Quotation.findOne({ _id: id, companyId }).lean();
      }
      if (!quotation) {
        quotation = await Quotation.findOne({ quotationNumber: id, companyId }).lean();
      }
      if (!quotation) return jsonError('Quotation not found', 404);
      if (quotation.status === 'INVOICED') {
        const invExists = await Invoice.exists({
          companyId: quotation.companyId,
          $or: [
            { quotationId: String(quotation._id) },
            ...(quotation.convertedInvoiceId && mongoose.Types.ObjectId.isValid(quotation.convertedInvoiceId)
              ? [{ _id: quotation.convertedInvoiceId }]
              : []),
          ],
        });
        if (!invExists) {
          await Quotation.updateOne(
            { _id: quotation._id },
            { $set: { status: 'DRAFT' }, $unset: { convertedInvoiceId: 1 } }
          );
          quotation.status = 'DRAFT';
          quotation.convertedInvoiceId = undefined;
        }
      }
      if (Array.isArray(quotation.items) && quotation.items.some((it: any) => !it.imageUrl && !it.logoUrl)) {
        const names = quotation.items.map((it: any) => it.airlineName || it.itemName).filter(Boolean);
        if (names.length > 0) {
          const catalogItems = await Item.find({ companyId: quotation.companyId, name: { $in: names } })
            .select('name imageUrl')
            .lean();
          const imgMap = new Map<string, string>();
          catalogItems.forEach((ci: any) => {
            if (ci.name && ci.imageUrl) imgMap.set(ci.name.trim().toUpperCase(), ci.imageUrl);
          });
          quotation.items = quotation.items.map((it: any) => {
            if (it.imageUrl || it.logoUrl) return it;
            const key = String(it.airlineName || it.itemName || '').trim().toUpperCase();
            const found = imgMap.get(key);
            return found ? { ...it, imageUrl: found } : it;
          });
        }
      }
      return jsonSuccess(quotation);
    }

    if (action === 'next-number') {
      const company = await Company.findById(companyId).lean();
      if (!company) return jsonError('Company not found', 404);
      const prefix = getQuotationPrefix(company);
      const existingQuotes = await Quotation.find({ companyId }, { quotationNumber: 1 }).lean();
      let maxNum = (company.startingNumbers?.quotation ?? 1000) - 1;
      existingQuotes.forEach((q) => {
        if (q.quotationNumber) {
          const match = q.quotationNumber.match(/(\d+)$/);
          if (match) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > maxNum) {
              maxNum = num;
            }
          }
        }
      });
      let nextNum = maxNum + 1;
      let quotationNumber = `${prefix}00${nextNum}`;
      while (await Quotation.exists({ companyId, quotationNumber })) {
        nextNum++;
        quotationNumber = `${prefix}00${nextNum}`;
      }
      return jsonSuccess({ quotationNumber });
    }

    const query: any = companyId && companyId !== 'ALL' ? { companyId } : {};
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

    const [quotationsRaw, customerDocs, companyInvoices] = await Promise.all([
      Quotation.find(query)
        .select('-items.imageUrl -items.logoUrl')
        .sort({ createdAt: -1 })
        .lean(),
      Customer.find({ companyId }).select('customerId displayName fullName email mobile').lean(),
      Invoice.find(companyId && companyId !== 'ALL' ? { companyId } : {})
        .select('_id quotationId invoiceNumber')
        .lean(),
    ]);

    const existingInvIds = new Set<string>();
    const invById = new Map<string, any>();
    const invByQuoteId = new Map<string, any>();
    companyInvoices.forEach((inv: any) => {
      if (inv._id) {
        const idStr = String(inv._id);
        existingInvIds.add(idStr);
        invById.set(idStr, inv);
      }
      if (inv.quotationId) invByQuoteId.set(String(inv.quotationId), inv);
    });

    const orphanedQuoteIds: any[] = [];
    quotationsRaw.forEach((q: any) => {
      if (q.status === 'INVOICED') {
        const hasByConvId = q.convertedInvoiceId && existingInvIds.has(String(q.convertedInvoiceId));
        const hasByQuoteId = invByQuoteId.has(String(q._id));
        if (!hasByConvId && !hasByQuoteId) {
          orphanedQuoteIds.push(q._id);
        }
      }
    });
    if (orphanedQuoteIds.length > 0) {
      await Quotation.updateMany(
        { _id: { $in: orphanedQuoteIds } },
        { $set: { status: 'DRAFT' }, $unset: { convertedInvoiceId: 1 } }
      );
    }
    const orphanedSet = new Set(orphanedQuoteIds.map((id) => String(id)));

    const extractQuoteNum = (numStr: any) => {
      const m = String(numStr || '').match(/(\d+)(?!.*\d)/);
      return m ? parseInt(m[1], 10) : 0;
    };
    const quotations = [...quotationsRaw].sort((a: any, b: any) => {
      const na = extractQuoteNum(a.quotationNumber);
      const nb = extractQuoteNum(b.quotationNumber);
      if (nb !== na) return nb - na;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    const customerMap = new Map<string, any>();
    customerDocs.forEach((c: any) => {
      if (c.customerId) customerMap.set(c.customerId, c);
      if (c._id) customerMap.set(String(c._id), c);
    });

    const enrichedQuotations = quotations.map((q: any) => {
      const cust = q.customerId ? customerMap.get(String(q.customerId)) : null;
      const isOrphaned = orphanedSet.has(String(q._id));
      const linkedInv =
        (q.convertedInvoiceId ? invById.get(String(q.convertedInvoiceId)) : null) ||
        invByQuoteId.get(String(q._id));
      return {
        ...q,
        status: isOrphaned ? 'DRAFT' : q.status,
        convertedInvoiceId: isOrphaned ? undefined : q.convertedInvoiceId || (linkedInv ? String(linkedInv._id) : undefined),
        convertedInvoiceNumber: isOrphaned ? undefined : linkedInv?.invoiceNumber,
        customerName: cust?.displayName || cust?.fullName || q.customerName,
        customerEmail: cust?.email || q.customerEmail,
        customerMobile: cust?.mobile || q.customerMobile,
        quotationNumber: String(q.quotationNumber || '').replace(/-/g, ''),
      };
    });

    return jsonSuccess(enrichedQuotations);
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
      expiryHours,
      quotePaymentStatus,
      hideTotalOnPdf,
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

    const [fy, company, existingQuotes] = await Promise.all([
      FinancialYear.findById(financialYearId).lean(),
      Company.findById(companyId).select('defaultCurrency prefixes startingNumbers termsAndConditions').lean(),
      customQuotationNumber?.trim()
        ? Promise.resolve([])
        : Quotation.find({ companyId }, { quotationNumber: 1 }).lean(),
    ]);
    if (!fy) return jsonError('Financial Year not found', 404);
    if ((fy as any).status === 'CLOSED' && !['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT'].includes(auth.role)) {
      return jsonError('Financial year is closed.', 403);
    }

    if (!company) return jsonError('Company not found', 404);

    // Auto Number Generation or Custom Number
    let quotationNumber = customQuotationNumber && customQuotationNumber.trim();
    if (!quotationNumber) {
      const prefix = getQuotationPrefix(company);
      let maxNum = ((company as any).startingNumbers?.quotation ?? 1000) - 1;
      existingQuotes.forEach((q) => {
        if (q.quotationNumber) {
          const match = q.quotationNumber.match(/(\d+)$/);
          if (match) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > maxNum) {
              maxNum = num;
            }
          }
        }
      });
      let nextNum = maxNum + 1;
      quotationNumber = `${prefix}00${nextNum}`;
      while (await Quotation.exists({ companyId, quotationNumber })) {
        nextNum++;
        quotationNumber = `${prefix}00${nextNum}`;
      }
    } else {
      quotationNumber = quotationNumber.replace(/^[A-Z]{2}-QT-/i, 'QT').replace(/-/g, '');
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
      const rawImg = String(item.imageUrl || item.logoUrl || '');
      const safeImg = rawImg.startsWith('data:') && rawImg.length > 8192 ? '' : rawImg;
      return {
        ...item,
        imageUrl: safeImg,
        logoUrl: safeImg,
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
      expiryHours: expiryHours !== undefined && expiryHours !== null && !isNaN(Number(expiryHours)) ? Number(expiryHours) : 24,
      quotePaymentStatus: quotePaymentStatus || 'DUE',
      hideTotalOnPdf: Boolean(hideTotalOnPdf),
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

    void recordAuditLog({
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

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const {
      id,
      _id,
      companyId,
      customerId,
      firstName,
      lastName,
      displayName,
      customerName,
      customerEmail,
      customerMobile,
      referenceNumber,
      quotationNumber,
      salesperson,
      subject,
      quotationDate,
      validUntil,
      expiryHours,
      quotePaymentStatus,
      hideTotalOnPdf,
      currency,
      exchangeRate = 1,
      items = [],
      subtotal,
      taxAmount = 0,
      discountAmount = 0,
      totalAmount,
      vendorCostTotal = 0,
      profitTotal = 0,
      notes,
      terms,
      status,
    } = body;

    const quoteId = id || _id;
    if (!quoteId) return jsonError('Quotation ID is required', 400);

    await connectToDatabase();
    let existing = null;
    if (mongoose.Types.ObjectId.isValid(quoteId)) {
      existing = await Quotation.findById(quoteId);
    }
    if (!existing) {
      existing = await Quotation.findOne({ quotationNumber: quoteId });
    }
    if (!existing) return jsonError('Quotation not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const finalDisplayName = (customerName || displayName || [firstName, lastName].filter(Boolean).join(' ')).trim();

    const isAlreadyInvoiced =
      existing.status === 'INVOICED' ||
      existing.status === 'CONVERTED' ||
      Boolean(existing.convertedInvoiceId);

    // 1. Update Quotation
    const updatedQuotation = await Quotation.findByIdAndUpdate(
      existing._id,
      {
        ...(customerId ? { customerId } : {}),
        customerName: finalDisplayName || existing.customerName,
        customerEmail: customerEmail !== undefined ? customerEmail : existing.customerEmail,
        customerMobile: customerMobile !== undefined ? customerMobile : existing.customerMobile,
        referenceNumber: referenceNumber !== undefined ? referenceNumber : existing.referenceNumber,
        quotationNumber: quotationNumber ? quotationNumber.replace(/^[A-Z]{2}-QT-/i, 'QT').replace(/-/g, '') : String(existing.quotationNumber || '').replace(/-/g, ''),
        salesperson: salesperson !== undefined ? salesperson : existing.salesperson,
        subject: subject !== undefined ? subject : existing.subject,
        quotationDate: quotationDate || existing.quotationDate,
        validUntil: validUntil || existing.validUntil,
        ...(expiryHours !== undefined && expiryHours !== null && !isNaN(Number(expiryHours)) ? { expiryHours: Number(expiryHours) } : {}),
        ...(quotePaymentStatus !== undefined ? { quotePaymentStatus } : {}),
        ...(hideTotalOnPdf !== undefined ? { hideTotalOnPdf: Boolean(hideTotalOnPdf) } : {}),
        currency: currency || existing.currency,
        exchangeRate: exchangeRate || existing.exchangeRate,
        items: items || existing.items,
        subtotal: subtotal !== undefined ? subtotal : existing.subtotal,
        taxAmount: taxAmount !== undefined ? taxAmount : existing.taxAmount,
        discountAmount: discountAmount !== undefined ? discountAmount : existing.discountAmount,
        totalAmount: totalAmount !== undefined ? totalAmount : existing.totalAmount,
        vendorCostTotal: vendorCostTotal !== undefined ? vendorCostTotal : existing.vendorCostTotal,
        profitTotal: profitTotal !== undefined ? profitTotal : existing.profitTotal,
        notes: notes !== undefined ? notes : existing.notes,
        terms: terms !== undefined ? terms : existing.terms,
        ...(isAlreadyInvoiced ? { status: 'INVOICED' } : status ? { status } : {}),
      },
      { new: true }
    );

    // 2. Update Customer Record in database if customerId or match exists
    const targetCustId = customerId || existing.customerId;
    if (targetCustId) {
      const custUpdate: any = {};
      if (firstName !== undefined) custUpdate.firstName = firstName;
      if (lastName !== undefined) custUpdate.lastName = lastName;
      if (finalDisplayName) {
        custUpdate.displayName = finalDisplayName;
        custUpdate.fullName = finalDisplayName;
      }
      if (customerEmail !== undefined) custUpdate.email = customerEmail;
      if (customerMobile !== undefined) custUpdate.mobile = customerMobile;

      if (Object.keys(custUpdate).length > 0) {
        let cust = null;
        if (mongoose.Types.ObjectId.isValid(targetCustId)) {
          cust = await Customer.findOne({
            companyId: existing.companyId,
            $or: [{ customerId: targetCustId }, { _id: targetCustId }],
          });
        } else {
          cust = await Customer.findOne({
            companyId: existing.companyId,
            customerId: targetCustId,
          });
        }
        if (cust) {
          await Customer.findByIdAndUpdate(cust._id, { $set: custUpdate });
        }
      }
    }

    // 3. Update linked Invoice if this quotation was converted to an invoice
    const invOrClauses: any[] = [
      { quotationId: existing._id.toString() },
      { quotationId: quoteId.toString() },
    ];
    if (existing.convertedInvoiceId && mongoose.Types.ObjectId.isValid(existing.convertedInvoiceId)) {
      invOrClauses.unshift({ _id: existing.convertedInvoiceId });
    }
    const linkedInvoice = await Invoice.findOne({
      companyId: existing.companyId,
      $or: invOrClauses,
    });

    if (linkedInvoice) {
      const invUpdate: any = {
        customerName: finalDisplayName || existing.customerName,
        customerEmail: customerEmail !== undefined ? customerEmail : existing.customerEmail,
        customerMobile: customerMobile !== undefined ? customerMobile : existing.customerMobile,
      };
      if (referenceNumber !== undefined) {
        invUpdate.bookingReference = referenceNumber;
      }
      const effectiveTotal = totalAmount !== undefined ? Number(totalAmount) : Number(linkedInvoice.totalAmount || 0);
      if (quotePaymentStatus !== undefined) {
        invUpdate.quotePaymentStatus = quotePaymentStatus;
        if (linkedInvoice.paymentStatus !== 'CREDIT') {
          if (quotePaymentStatus === 'PAID') {
            invUpdate.paymentStatus = 'PAID';
            invUpdate.paidAmount = effectiveTotal;
            invUpdate.outstandingAmount = 0;
          } else {
            invUpdate.paymentStatus = quotePaymentStatus === 'PARTLY_PAID' ? 'PARTIALLY_PAID' : quotePaymentStatus;
            const recordedPayments = await Payment.find({
              companyId: existing.companyId,
              referenceId: linkedInvoice._id.toString(),
              entityType: 'CUSTOMER',
            }).lean();
            const actualPaid = recordedPayments.reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0);
            invUpdate.paidAmount = actualPaid;
            invUpdate.outstandingAmount = Math.max(0, effectiveTotal - actualPaid);
          }
        }
      }
      if (items && items.length > 0) {
        invUpdate.items = items.map((item: any) => ({
          airlineName: item.airlineName,
          flightNumber: item.flightNumber,
          passengerName: item.passengerName || 'Passenger',
          route: item.route || item.description || 'Flight Booking',
          quantity: item.quantity || 1,
          unitPrice: (item.rate || item.baseFare || item.total || 0) + (item.taxes || 0) + (item.serviceFee || 0),
          discount: item.discount || 0,
          tax: item.taxes || 0,
          total: item.total || 0,
          vendorCost: item.vendorCost || 0,
          profit: item.profit || 0,
        }));
        invUpdate.subtotal = subtotal !== undefined ? subtotal : linkedInvoice.subtotal;
        invUpdate.taxAmount = taxAmount !== undefined ? taxAmount : linkedInvoice.taxAmount;
        invUpdate.discountAmount = discountAmount !== undefined ? discountAmount : linkedInvoice.discountAmount;
        invUpdate.totalAmount = effectiveTotal;
        if (invUpdate.outstandingAmount === undefined) {
          invUpdate.outstandingAmount = Math.max(0, effectiveTotal - (invUpdate.paidAmount ?? (linkedInvoice.paidAmount || 0)));
        }
      }
      await Invoice.findByIdAndUpdate(linkedInvoice._id, { $set: invUpdate });
    }

    void recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: existing.companyId,
      action: 'UPDATE_QUOTATION',
      module: 'QUOTATIONS',
      recordId: quoteId,
      newValues: { quotationNumber: updatedQuotation?.quotationNumber, totalAmount: updatedQuotation?.totalAmount },
    });

    return jsonSuccess(updatedQuotation);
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
    let existing = null;
    if (mongoose.Types.ObjectId.isValid(quoteId)) {
      existing = await Quotation.findById(quoteId);
    }
    if (!existing) {
      existing = await Quotation.findOne({ quotationNumber: quoteId });
    }
    if (!existing) return jsonError('Quotation not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const isAlreadyInvoiced =
      existing.status === 'INVOICED' ||
      existing.status === 'CONVERTED' ||
      Boolean(existing.convertedInvoiceId);

    const updateData: any = { ...rest };
    if (isAlreadyInvoiced) {
      updateData.status = 'INVOICED';
    } else if (status) {
      updateData.status = status;
    }

    const updated = await Quotation.findByIdAndUpdate(existing._id, updateData, { new: true });

    void recordAuditLog({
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
    let existing = null;
    if (mongoose.Types.ObjectId.isValid(id)) {
      existing = await Quotation.findById(id);
    }
    if (!existing) {
      existing = await Quotation.findOne({ quotationNumber: id });
    }
    if (!existing) return jsonError('Quotation not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await Quotation.findByIdAndDelete(existing._id);

    void recordAuditLog({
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
