import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Vendor, Ticket, Payment, RefundNote, Company, Expense } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const vendorId = params.id;
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');

    if (!companyId) return jsonError('companyId parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();

    const vendor = await Vendor.findOne({ $or: [{ _id: vendorId }, { vendorId }] });
    if (!vendor) return jsonError('Vendor not found', 404);

    const company = await Company.findById(companyId);

    const [tickets, payments, expenses, refundNotes] = await Promise.all([
      Ticket.find({ companyId, vendorId: vendor.vendorId, status: { $ne: 'CANCELLED' } }),
      Payment.find({ companyId, entityId: vendor.vendorId, entityType: 'VENDOR' }),
      Expense.find({ companyId, vendorId: vendor.vendorId }),
      RefundNote.find({ companyId, vendorId: vendor.vendorId, status: { $ne: 'CANCELLED' } }),
    ]);

    const transactions: any[] = [];

    tickets.forEach((tk) => {
      transactions.push({
        date: tk.issueDate,
        reference: tk.ticketNumber,
        type: 'TICKET_COST',
        description: `Ticket Purchase ${tk.ticketNumber} (PNR ${tk.pnr}) - Passenger ${tk.passengerName}`,
        debit: 0,
        credit: tk.vendorCost,
        currency: tk.currency,
      });
    });

    expenses.forEach((exp) => {
      transactions.push({
        date: exp.expenseDate,
        reference: exp.expenseNumber,
        type: 'EXPENSE',
        description: `Vendor Expense: ${exp.description}`,
        debit: 0,
        credit: exp.amount,
        currency: exp.currency,
      });
    });

    payments.forEach((pay) => {
      transactions.push({
        date: pay.paymentDate,
        reference: pay.paymentNumber,
        type: 'VENDOR_PAYMENT',
        description: `Payment Paid to Vendor (${pay.paymentMethod})`,
        debit: pay.amount,
        credit: 0,
        currency: pay.currency,
      });
    });

    refundNotes.forEach((rn) => {
      transactions.push({
        date: rn.refundDate,
        reference: rn.refundNumber,
        type: 'VENDOR_REFUND',
        description: `Vendor Refund Received: ${rn.refundReason}`,
        debit: rn.originalAmount,
        credit: 0,
        currency: rn.currency,
      });
    });

    transactions.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let runningBalance = 0;
    let totalDebit = 0;
    let totalCredit = 0;

    const statementLines = transactions.map((t) => {
      runningBalance += (t.credit - t.debit); // Vendor payable balance (credit increases payable)
      totalDebit += t.debit;
      totalCredit += t.credit;
      return {
        ...t,
        balance: runningBalance,
      };
    });

    return jsonSuccess({
      vendor,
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
