import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import {
  Quotation,
  Invoice,
  Bill,
  Payment,
  RefundNote,
  CreditNote,
  Expense,
  Ticket,
  AccountingTransaction,
} from '@/models';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    if (!['SUPER_ADMIN', 'COMPANY_ADMIN'].includes(auth.role)) {
      return jsonError('Forbidden: Only administrators can clear test data', 403);
    }

    await connectToDatabase();

    const [quotations, invoices, bills, payments, refunds, credits, expenses, tickets, txs] =
      await Promise.all([
        Quotation.deleteMany({}),
        Invoice.deleteMany({}),
        Bill.deleteMany({}),
        Payment.deleteMany({}),
        RefundNote.deleteMany({}),
        CreditNote.deleteMany({}),
        Expense.deleteMany({}),
        Ticket.deleteMany({}),
        AccountingTransaction.deleteMany({}),
      ]);

    const summary = {
      quotations: quotations.deletedCount || 0,
      invoices: invoices.deletedCount || 0,
      bills: bills.deletedCount || 0,
      payments: payments.deletedCount || 0,
      refundNotes: refunds.deletedCount || 0,
      creditNotes: credits.deletedCount || 0,
      expenses: expenses.deletedCount || 0,
      tickets: tickets.deletedCount || 0,
      accountingTransactions: txs.deletedCount || 0,
    };

    try {
      await recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: 'ALL',
        action: 'CLEAR_TEST_DATA',
        module: 'ADMIN',
        recordId: 'SYSTEM_RESET',
        newValues: summary,
      });
    } catch {
      // ignore audit failure
    }

    return jsonSuccess({ message: 'All test transactions cleared successfully', summary });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
