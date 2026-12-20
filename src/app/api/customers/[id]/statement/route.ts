import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/db';
import { Customer, Invoice, Payment, CreditNote, RefundNote, Company } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const customerId = params.id;
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const financialYearId = searchParams.get('financialYearId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    if (!companyId) return jsonError('companyId parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();

    const customer = await Customer.findOne({
      companyId,
      $or: [
        ...(mongoose.Types.ObjectId.isValid(customerId) ? [{ _id: customerId }] : []),
        { customerId },
      ],
    }) || await Customer.findOne({
      $or: [
        ...(mongoose.Types.ObjectId.isValid(customerId) ? [{ _id: customerId }] : []),
        { customerId },
      ],
    });
    if (!customer) return jsonError('Customer not found', 404);

    const company = await Company.findById(companyId);

    // Queries scoped by customer & company
    const baseQuery: any = { companyId, customerId: customer.customerId };
    if (financialYearId) baseQuery.financialYearId = financialYearId;

    if (startDate || endDate) {
      baseQuery.transactionDate = {};
      if (startDate) baseQuery.transactionDate.$gte = startDate;
      if (endDate) baseQuery.transactionDate.$lte = endDate;
    }

    const [invoices, payments, creditNotes, refundNotes] = await Promise.all([
      Invoice.find({ companyId, customerId: customer.customerId, paymentStatus: { $ne: 'CANCELLED' } }),
      Payment.find({
        companyId,
        $or: [{ entityId: customer.customerId }, { entityId: customer._id.toString() }, { customerId: customer.customerId }],
        entityType: 'CUSTOMER'
      }),
      CreditNote.find({ companyId, customerId: customer.customerId, status: { $ne: 'CANCELLED' } }),
      RefundNote.find({ companyId, customerId: customer.customerId, status: { $ne: 'CANCELLED' } }),
    ]);

    // Build Chronological Transactions Array
    const transactions: any[] = [];

    invoices.forEach((inv) => {
      transactions.push({
        date: inv.invoiceDate,
        reference: inv.invoiceNumber,
        type: 'INVOICE',
        description: `Invoice ${inv.invoiceNumber} - Air Tickets / Sales`,
        debit: inv.totalAmount,
        credit: 0,
        currency: inv.currency,
      });
    });

    payments.forEach((pay) => {
      transactions.push({
        date: pay.paymentDate,
        reference: pay.paymentNumber,
        type: 'PAYMENT',
        description: `Payment Received (${pay.paymentMethod}) - Ref ${pay.referenceNumber || 'N/A'}`,
        debit: 0,
        credit: pay.amount,
        currency: pay.currency,
      });
    });

    creditNotes.forEach((cn) => {
      transactions.push({
        date: cn.issueDate,
        reference: cn.creditNoteNumber,
        type: 'CREDIT_NOTE',
        description: `Credit Note Issued: ${cn.reason}`,
        debit: 0,
        credit: cn.amount,
        currency: cn.currency,
      });
    });

    refundNotes.forEach((rn) => {
      transactions.push({
        date: rn.refundDate,
        reference: rn.refundNumber,
        type: 'REFUND',
        description: `Refund Issued: ${rn.refundReason}`,
        debit: rn.netRefundAmount,
        credit: 0,
        currency: rn.currency,
      });
    });

    // Sort by date ascending
    transactions.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Compute Running Balances
    let runningBalance = 0;
    let totalDebit = 0;
    let totalCredit = 0;

    const statementLines = transactions.map((t) => {
      runningBalance += (t.debit - t.credit);
      totalDebit += t.debit;
      totalCredit += t.credit;
      return {
        ...t,
        balance: runningBalance,
      };
    });

    return jsonSuccess({
      customer,
      company,
      openingBalance: 0,
      totalDebit,
      totalCredit,
      closingBalance: runningBalance,
      statementLines,
    });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
