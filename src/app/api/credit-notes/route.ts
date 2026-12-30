import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { CreditNote, Company, FinancialYear, AccountingTransaction, Invoice } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const financialYearId = searchParams.get('financialYearId');

    if (!companyId) return jsonError('companyId parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();

    const query: any = companyId && companyId !== 'ALL' ? { companyId } : {};
    if (financialYearId && financialYearId !== 'ALL') {
      query.financialYearId = financialYearId;
    }

    const creditNotes = await CreditNote.find(query).sort({ createdAt: -1 }).lean();

    const invIdsToFetch = Array.from(
      new Set(
        creditNotes
          .flatMap((cn: any) => [cn.passengerInvoiceId, cn.invoiceId])
          .filter((id: any) => id && /^[0-9a-fA-F]{24}$/.test(String(id)))
          .map(String)
      )
    );
    const invNumsToFetch = Array.from(
      new Set(
        creditNotes
          .map((cn: any) => cn.passengerInvoiceNumber)
          .filter(Boolean)
          .map((n: any) => String(n).trim())
      )
    );

    const linkedInvs =
      invIdsToFetch.length > 0 || invNumsToFetch.length > 0
        ? await Invoice.find({
            ...(companyId && companyId !== 'ALL' ? { companyId } : {}),
            $or: [
              ...(invIdsToFetch.length > 0 ? [{ _id: { $in: invIdsToFetch } }] : []),
              ...(invNumsToFetch.length > 0 ? [{ invoiceNumber: { $in: invNumsToFetch } }] : []),
            ],
          })
            .select('_id invoiceNumber bookingReference pnr')
            .lean()
        : [];

    const invById = new Map<string, any>();
    const invByNum = new Map<string, any>();
    linkedInvs.forEach((inv: any) => {
      invById.set(String(inv._id), inv);
      if (inv.invoiceNumber) invByNum.set(String(inv.invoiceNumber).replace(/-/g, '').toUpperCase(), inv);
    });

    const normalized = creditNotes.map((cn: any) => {
      const cleanInvNum = cn.passengerInvoiceNumber ? String(cn.passengerInvoiceNumber).replace(/-/g, '') : '';
      const linkedInv =
        (cn.passengerInvoiceId && invById.get(String(cn.passengerInvoiceId))) ||
        (cn.invoiceId && invById.get(String(cn.invoiceId))) ||
        (cleanInvNum && invByNum.get(cleanInvNum.toUpperCase()));
      const invRef = String(linkedInv?.bookingReference || linkedInv?.pnr || '').trim();
      const cnRef = String(cn.bookingReference || '').trim();
      const resolvedRef = invRef && (!cnRef || cnRef === 'HOLD' || cnRef === '-') ? invRef : cnRef || invRef;
      return {
        ...cn,
        bookingReference: resolvedRef,
        creditNoteNumber: String(cn.creditNoteNumber || '').replace(/-/g, ''),
        ...(cleanInvNum ? { passengerInvoiceNumber: cleanInvNum } : {}),
      };
    });
    return jsonSuccess(normalized);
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
      invoiceId,
      issueDate,
      refundDate = '',
      currency,
      exchangeRate = 1,
      amount,
      reason,
      paymentMethod = 'Bank Transfer',
      note = '',
      items = [],
      status = 'DRAFT',
      passengerInvoiceId,
      passengerInvoiceNumber,
      bookingReference,
    } = body;

    if (!companyId || !financialYearId || !customerId || !amount) {
      return jsonError('Missing required credit note fields', 400);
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

    const rawPrefix = String(company.prefixes?.creditNote || 'CN').trim();
    const isSweden =
      String(company.code || '').toUpperCase() === 'SE' ||
      String(company.country || '').toLowerCase().includes('sweden') ||
      rawPrefix.toUpperCase().startsWith('SE');
    const prefix = (isSweden ? rawPrefix.replace(/^(SVE|SE)/i, 'SV') : rawPrefix).replace(/-/g, '');
    const existingCNs = await CreditNote.find({ companyId }, { creditNoteNumber: 1 }).lean();
    let maxNum = (company.startingNumbers?.creditNote || 1000) - 1;
    existingCNs.forEach((cn) => {
      if (cn.creditNoteNumber) {
        const match = cn.creditNoteNumber.match(/(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
    });
    let nextNum = maxNum + 1;
    let creditNoteNumber = `${prefix}${nextNum}`;
    while (await CreditNote.exists({ companyId, creditNoteNumber })) {
      nextNum++;
      creditNoteNumber = `${prefix}${nextNum}`;
    }

    const numAmount = Number(amount);
    const numRate = Number(exchangeRate) || 1;
    const cleanedPostItems = Array.isArray(items)
      ? items
          .filter((it: any) => String(it?.title || it?.description || '').trim() || Number(it?.amount) > 0)
          .map((it: any) => ({
            title: String(it.title || '').trim(),
            description: String(it.description || it.title || '').trim() || 'Item',
            quantity: Number(it.quantity) || 1,
            rate: Number(it.rate ?? it.amount) || 0,
            amount: Number(it.amount) || 0,
          }))
      : [];
    const postItemsSum = cleanedPostItems.reduce((s: number, it: any) => s + it.amount, 0);
    const initialUsed = Math.min(numAmount, postItemsSum);
    const initialRefunded = status === 'REFUNDED' ? Math.max(0, numAmount - initialUsed) : 0;
    const initialRemaining = status === 'REFUNDED' ? 0 : Math.max(0, numAmount - initialUsed);

    const creditNote = await CreditNote.create({
      creditNoteNumber,
      companyId,
      financialYearId,
      customerId,
      invoiceId: invoiceId || passengerInvoiceId || 'MANUAL',
      passengerInvoiceId: passengerInvoiceId || '',
      passengerInvoiceNumber: passengerInvoiceNumber || '',
      bookingReference:
        bookingReference ||
        ((passengerInvoiceId || invoiceId)
          ? await Invoice.findById(passengerInvoiceId || invoiceId)
              .select('bookingReference pnr')
              .lean()
              .then((inv: any) => inv?.bookingReference || inv?.pnr || '')
          : ''),
      issueDate: issueDate || new Date().toISOString().split('T')[0],
      refundDate: String(refundDate || ''),
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      amount: numAmount,
      usedAmount: initialUsed,
      refundedAmount: initialRefunded,
      remainingAmount: initialRemaining,
      baseAmount: numAmount * numRate,
      reason: reason || 'Credit Note',
      paymentMethod: 'Bank Transfer',
      note: String(note || ''),
      items: cleanedPostItems,
      status,
      createdBy: auth.userId,
    });

    if (invoiceId) {
      const inv = await Invoice.findById(invoiceId);
      if (inv) {
        const totalAmt = Number(inv.totalAmount) || 0;
        const nextPaid = Math.min(totalAmt, (Number(inv.paidAmount) || 0) + numAmount);
        const nextOutstanding = Math.max(0, totalAmt - nextPaid);
        const invRate = Number(inv.exchangeRate) || 1;
        inv.paidAmount = nextPaid;
        inv.outstandingAmount = nextOutstanding;
        inv.basePaidAmount = nextPaid * invRate;
        inv.baseOutstandingAmount = nextOutstanding * invRate;
        inv.paymentStatus = 'CREDIT';
        await inv.save();
      }
    }

    // Accounting Entry (Sales Returns/Adjustments -> Accounts Receivable)
    await AccountingTransaction.create({
      transactionNumber: `TX-${Date.now()}`,
      companyId,
      financialYearId,
      transactionDate: creditNote.issueDate,
      sourceModule: 'CREDIT_NOTE',
      sourceId: creditNote._id.toString(),
      description: `Credit Note ${creditNoteNumber} issued: ${reason}`,
      accountDebit: 'Sales Allowances & Adjustments',
      accountCredit: 'Accounts Receivable',
      amount: numAmount,
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      baseAmount: numAmount * numRate,
      createdBy: auth.userId,
    });

    void recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'CREATE_CREDIT_NOTE',
      module: 'CREDIT_NOTES',
      recordId: creditNote._id.toString(),
      newValues: { creditNoteNumber, amount: numAmount, reason },
    });

    return jsonSuccess(creditNote, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const id = body.id || body._id;
    const {
      reason,
      paymentMethod,
      note,
      amount,
      items,
      status,
      passengerInvoiceId,
      passengerInvoiceNumber,
      bookingReference,
      customerId,
      issueDate,
      refundDate,
      refunded,
      undoRefund,
    } = body;
    if (!id) return jsonError('Credit Note id is required', 400);

    await connectToDatabase();
    const cn = await CreditNote.findById(id);
    if (!cn) return jsonError('Credit note not found', 404);
    if (!hasCompanyAccess(auth, cn.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const nextAmount = amount !== undefined ? Number(amount) || 0 : Number(cn.amount || 0);
    const cleanedItems = Array.isArray(items)
      ? items
          .filter((it: any) => String(it?.title || it?.description || '').trim() || Number(it?.amount) > 0)
          .map((it: any) => ({
            title: String(it.title || '').trim(),
            description: String(it.description || it.title || '').trim() || 'Item',
            quantity: Number(it.quantity) || 1,
            rate: Number(it.rate ?? it.amount) || 0,
            amount: Number(it.amount) || 0,
          }))
      : undefined;

    if (cleanedItems && cleanedItems.length > 0) {
      const itemsSum = cleanedItems.reduce((s: number, it: any) => s + it.amount, 0);
      if (itemsSum > nextAmount + 0.01) {
        return jsonError(
          `Sum of items (${itemsSum.toFixed(2)}) cannot exceed Credit Note total (${nextAmount.toFixed(2)})`,
          400
        );
      }
    }

    const itemsSum = cleanedItems !== undefined
      ? cleanedItems.reduce((s: number, it: any) => s + it.amount, 0)
      : Array.isArray(cn.items)
      ? cn.items.reduce((s: number, it: any) => s + (Number(it.amount) || 0), 0)
      : Number(cn.usedAmount || 0);
    const usedAmt = Math.min(nextAmount, itemsSum);
    const isCurrentlyRefunded = undoRefund ? false : refunded ? true : (status !== undefined ? status === 'REFUNDED' : cn.status === 'REFUNDED');
    const refundedAmt = isCurrentlyRefunded ? Math.max(0, nextAmount - usedAmt) : 0;
    const nextRemaining = isCurrentlyRefunded ? 0 : Math.max(0, nextAmount - usedAmt);
    const nextStatus = undoRefund ? 'ISSUED' : refunded ? 'REFUNDED' : status;
    const nextRefundDate = undoRefund
      ? ''
      : refunded && !cn.refundDate && refundDate === undefined
      ? new Date().toISOString().split('T')[0]
      : refundDate;
    const numRate = Number(cn.exchangeRate || 1);

    const updated = await CreditNote.findByIdAndUpdate(
      id,
      {
        $set: {
          ...(reason !== undefined ? { reason: String(reason).trim() } : {}),
          ...(paymentMethod !== undefined ? { paymentMethod: 'Bank Transfer' } : {}),
          ...(note !== undefined ? { note: String(note) } : {}),
          ...(issueDate !== undefined && String(issueDate).trim() ? { issueDate: String(issueDate).trim() } : {}),
          ...(nextRefundDate !== undefined ? { refundDate: String(nextRefundDate).trim() } : {}),
          ...(passengerInvoiceId !== undefined ? { passengerInvoiceId: String(passengerInvoiceId) } : {}),
          ...(passengerInvoiceNumber !== undefined ? { passengerInvoiceNumber: String(passengerInvoiceNumber) } : {}),
          ...(bookingReference !== undefined ? { bookingReference: String(bookingReference) } : {}),
          ...(customerId !== undefined && String(customerId).trim() ? { customerId: String(customerId).trim() } : {}),
          ...(amount !== undefined || cleanedItems !== undefined || refunded || undoRefund || status !== undefined
            ? {
                amount: nextAmount,
                usedAmount: usedAmt,
                refundedAmount: refundedAmt,
                remainingAmount: nextRemaining,
                baseAmount: nextAmount * numRate,
              }
            : {}),
          ...(cleanedItems !== undefined ? { items: cleanedItems } : {}),
          ...(nextStatus !== undefined ? { status: nextStatus } : {}),
        },
      },
      { new: true }
    );

    const linkedInvIds = Array.from(
      new Set([cn.invoiceId, cn.passengerInvoiceId].filter((v) => v && v !== 'MANUAL'))
    );
    if (linkedInvIds.length > 0 && (refunded || undoRefund || status !== undefined)) {
      await Invoice.updateMany(
        { _id: { $in: linkedInvIds } },
        { $set: { paymentStatus: isCurrentlyRefunded ? 'REFUNDED' : 'CREDIT' } }
      );
    }

    return jsonSuccess(updated);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);
    if (auth.role !== 'SUPER_ADMIN') {
      return jsonError('Forbidden: Only Super Admin can delete credit notes', 403);
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return jsonError('Credit Note id is required', 400);

    await connectToDatabase();
    const cn = await CreditNote.findById(id);
    if (!cn) return jsonError('Credit note not found', 404);

    if (!hasCompanyAccess(auth, cn.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    if (cn.invoiceId) {
      const inv = await Invoice.findById(cn.invoiceId);
      if (inv) {
        const totalAmt = Number(inv.totalAmount) || 0;
        const nextPaid = Math.max(0, (Number(inv.paidAmount) || 0) - (Number(cn.amount) || 0));
        const nextOutstanding = Math.max(0, totalAmt - nextPaid);
        const invRate = Number(inv.exchangeRate) || 1;
        inv.paidAmount = nextPaid;
        inv.outstandingAmount = nextOutstanding;
        inv.basePaidAmount = nextPaid * invRate;
        inv.baseOutstandingAmount = nextOutstanding * invRate;
        inv.paymentStatus = nextPaid <= 0 ? 'ISSUED' : nextOutstanding <= 0 ? 'PAID' : 'PARTIALLY_PAID';
        await inv.save();
      }
    }

    await AccountingTransaction.deleteMany({ sourceModule: 'CREDIT_NOTE', sourceId: cn._id.toString() });
    await CreditNote.findByIdAndDelete(id);

    try {
      void recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: cn.companyId,
        action: 'DELETE_CREDIT_NOTE',
        module: 'CREDIT_NOTES',
        recordId: id,
        oldValues: { creditNoteNumber: cn.creditNoteNumber, amount: cn.amount },
      });
    } catch {
      // ignore
    }

    return jsonSuccess({ message: 'Credit note deleted' });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
