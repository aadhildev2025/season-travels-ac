import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { RefundNote, Company, FinancialYear, AccountingTransaction, Invoice } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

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

    const refundNotes = await RefundNote.find(query).sort({ createdAt: -1 }).lean();
    return jsonSuccess(refundNotes);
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
      vendorId,
      invoiceId,
      ticketId,
      refundDate,
      currency,
      exchangeRate = 1,
      originalAmount,
      refundAmount,
      refundFee = 0,
      refundReason,
      items = [],
      status = 'DRAFT',
    } = body;

    if (!companyId || !financialYearId || !customerId || !refundAmount || !refundReason) {
      return jsonError('Missing required refund note fields', 400);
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

    // Set refund number to be the same as invoice number if invoiceId provided (with unique suffix if multiple refunds exist)
    let refundNumber = '';
    if (invoiceId) {
      const inv = await Invoice.findById(invoiceId);
      if (inv?.invoiceNumber) {
        let candidate = inv.invoiceNumber;
        let suffix = 2;
        while (await RefundNote.exists({ companyId, refundNumber: candidate })) {
          candidate = `${inv.invoiceNumber}-${suffix}`;
          suffix++;
        }
        refundNumber = candidate;
      }
    }
    if (!refundNumber) {
      const prefix = company.prefixes?.refundNote || 'RN';
      const existingRNs = await RefundNote.find({ companyId }, { refundNumber: 1 }).lean();
      let maxNum = (company.startingNumbers?.refundNote || 1000) - 1;
      existingRNs.forEach((rn) => {
        if (rn.refundNumber) {
          const match = rn.refundNumber.match(/(\d+)$/);
          if (match) {
            const num = parseInt(match[1], 10);
            if (!isNaN(num) && num > maxNum) {
              maxNum = num;
            }
          }
        }
      });
      let nextNum = maxNum + 1;
      refundNumber = `${prefix}-${nextNum}`;
      while (await RefundNote.exists({ companyId, refundNumber })) {
        nextNum++;
        refundNumber = `${prefix}-${nextNum}`;
      }
    }

    const numOrig = Number(originalAmount) || Number(refundAmount);
    const numRef = Number(refundAmount);
    const numFee = Number(refundFee) || 0;
    const netRefund = numRef - numFee;
    const numRate = Number(exchangeRate) || 1;

    const refundNote = await RefundNote.create({
      refundNumber,
      companyId,
      financialYearId,
      customerId,
      vendorId,
      invoiceId,
      ticketId,
      refundDate: refundDate || new Date().toISOString().split('T')[0],
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      originalAmount: numOrig,
      refundAmount: numRef,
      refundFee: numFee,
      netRefundAmount: netRefund,
      baseRefundAmount: numRef * numRate,
      baseRefundFee: numFee * numRate,
      refundReason,
      items: Array.isArray(items)
        ? items
            .filter((it: any) => String(it?.description || '').trim())
            .map((it: any) => ({ description: String(it.description).trim(), amount: Number(it.amount) || 0 }))
        : [],
      status,
      bookingReference: invoiceId ? (await Invoice.findById(invoiceId))?.bookingReference || '' : '',
      createdBy: auth.userId,
    });

    // Accounting Entry (Refund Expense / Bank -> Customer Receivable)
    await AccountingTransaction.create({
      transactionNumber: `TX-${Date.now()}`,
      companyId,
      financialYearId,
      transactionDate: refundNote.refundDate,
      sourceModule: 'REFUND',
      sourceId: refundNote._id.toString(),
      description: `Refund Note ${refundNumber} processed: ${refundReason}`,
      accountDebit: 'Refund Expense / Cash',
      accountCredit: 'Accounts Receivable',
      amount: netRefund,
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      baseAmount: netRefund * numRate,
      createdBy: auth.userId,
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'CREATE_REFUND_NOTE',
      module: 'REFUNDS',
      recordId: refundNote._id.toString(),
      newValues: { refundNumber, netRefundAmount: netRefund, refundReason },
    });

    return jsonSuccess(refundNote, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { id, refundReason, refundAmount, refundFee, items, status } = body;
    if (!id) return jsonError('Refund Note id is required', 400);

    await connectToDatabase();
    const rn = await RefundNote.findById(id);
    if (!rn) return jsonError('Refund note not found', 404);
    if (!hasCompanyAccess(auth, rn.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const nextRef = refundAmount !== undefined ? Number(refundAmount) || 0 : Number(rn.refundAmount || 0);
    const nextFee = refundFee !== undefined ? Number(refundFee) || 0 : Number(rn.refundFee || 0);
    const nextNet = Math.max(0, nextRef - nextFee);
    const cleanedItems = Array.isArray(items)
      ? items
          .filter((it: any) => String(it?.description || '').trim())
          .map((it: any) => ({ description: String(it.description).trim(), amount: Number(it.amount) || 0 }))
      : undefined;

    if (cleanedItems && cleanedItems.length > 0) {
      const itemsSum = cleanedItems.reduce((s: number, it: any) => s + it.amount, 0);
      if (itemsSum > nextNet + 0.01 && itemsSum > nextRef + 0.01) {
        return jsonError(
          `Sum of items (${itemsSum.toFixed(2)}) cannot exceed Refund total (${nextNet.toFixed(2)})`,
          400
        );
      }
    }

    const numRate = Number(rn.exchangeRate || 1);
    const updated = await RefundNote.findByIdAndUpdate(
      id,
      {
        $set: {
          ...(refundReason !== undefined ? { refundReason: String(refundReason).trim() } : {}),
          ...(refundAmount !== undefined || refundFee !== undefined
            ? {
                refundAmount: nextRef,
                refundFee: nextFee,
                netRefundAmount: nextNet,
                baseRefundAmount: nextRef * numRate,
                baseRefundFee: nextFee * numRate,
              }
            : {}),
          ...(cleanedItems !== undefined ? { items: cleanedItems } : {}),
          ...(status !== undefined ? { status } : {}),
        },
      },
      { new: true }
    );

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
    const id = searchParams.get('id');
    if (!id) return jsonError('Refund Note id is required', 400);

    await connectToDatabase();
    const rn = await RefundNote.findById(id);
    if (!rn) return jsonError('Refund note not found', 404);

    if (!hasCompanyAccess(auth, rn.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await AccountingTransaction.deleteMany({ sourceModule: 'REFUND', sourceId: rn._id.toString() });
    await RefundNote.findByIdAndDelete(id);

    try {
      await recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: rn.companyId,
        action: 'DELETE_REFUND_NOTE',
        module: 'REFUND_NOTES',
        recordId: id,
        oldValues: { refundNumber: rn.refundNumber, netRefundAmount: rn.netRefundAmount },
      });
    } catch {
      // ignore
    }

    return jsonSuccess({ message: 'Refund note deleted' });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
