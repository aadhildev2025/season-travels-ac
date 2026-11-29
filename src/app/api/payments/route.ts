import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Payment, Invoice, Company, FinancialYear, AccountingTransaction } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { sendPaidInvoiceEmail } from '@/lib/email';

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

    const query: any = { companyId };
    if (financialYearId && financialYearId !== 'ALL') {
      query.financialYearId = financialYearId;
    }

    const payments = await Payment.find(query).sort({ createdAt: -1 }).lean();
    return jsonSuccess(payments);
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
      entityType = 'CUSTOMER',
      entityId,
      invoiceId,
      paymentDate,
      amount,
      currency,
      exchangeRate = 1,
      paymentMethod = 'BANK_TRANSFER',
      bankAccount,
      referenceNumber,
      notes,
    } = body;

    if (!companyId || !financialYearId || !entityId || !amount) {
      return jsonError('Missing required payment fields', 400);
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

    const prefix = company.prefixes?.payment || 'PAY';
    const existingPayments = await Payment.find({ companyId }, { paymentNumber: 1 }).lean();
    let maxNum = (company.startingNumbers?.payment || 1000) - 1;
    existingPayments.forEach((p) => {
      if (p.paymentNumber) {
        const match = p.paymentNumber.match(/(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
    });
    let nextNum = maxNum + 1;
    let paymentNumber = `${prefix}-${nextNum}`;
    while (await Payment.exists({ companyId, paymentNumber })) {
      nextNum++;
      paymentNumber = `${prefix}-${nextNum}`;
    }

    const numAmount = Number(amount);
    const numRate = Number(exchangeRate) || 1;

    let invoice = null;
    if (invoiceId) {
      invoice = await Invoice.findById(invoiceId);
      if (invoice) {
        if (numAmount > invoice.outstandingAmount + 0.01) {
          return jsonError(`Payment amount (${numAmount}) cannot exceed outstanding invoice balance (${invoice.outstandingAmount})`, 400);
        }

        invoice.paidAmount += numAmount;
        invoice.outstandingAmount = Math.max(0, invoice.totalAmount - invoice.paidAmount);

        invoice.basePaidAmount = invoice.paidAmount * invoice.exchangeRate;
        invoice.baseOutstandingAmount = invoice.outstandingAmount * invoice.exchangeRate;

        if (invoice.outstandingAmount === 0) {
          invoice.paymentStatus = 'PAID';
        } else if (invoice.paidAmount > 0) {
          invoice.paymentStatus = 'PARTIALLY_PAID';
        }

        await invoice.save();
      }
    }

    const payment = await Payment.create({
      paymentNumber,
      companyId,
      financialYearId,
      entityType,
      entityId,
      invoiceId,
      paymentDate: paymentDate || new Date().toISOString().split('T')[0],
      amount: numAmount,
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      baseAmount: numAmount * numRate,
      paymentMethod,
      bankAccount: bankAccount || company.bankDetails?.bankName || 'Main Bank Account',
      referenceNumber,
      notes,
      createdBy: auth.userId,
    });

    // Accounting Entry
    await AccountingTransaction.create({
      transactionNumber: `TX-${Date.now()}`,
      companyId,
      financialYearId,
      transactionDate: payment.paymentDate,
      sourceModule: 'PAYMENT',
      sourceId: payment._id.toString(),
      description: `Payment ${paymentNumber} received (${paymentMethod})`,
      accountDebit: paymentMethod === 'CASH' ? 'Cash in Hand' : 'Bank Account',
      accountCredit: entityType === 'CUSTOMER' ? 'Accounts Receivable' : 'Accounts Payable',
      amount: numAmount,
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      baseAmount: numAmount * numRate,
      createdBy: auth.userId,
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'RECORD_PAYMENT',
      module: 'PAYMENTS',
      recordId: payment._id.toString(),
      newValues: { paymentNumber, amount: numAmount, invoiceStatus: invoice?.paymentStatus },
    });

    // If invoice is fully PAID, automatically generate and email the official Invoice PDF to customer
    if (invoice && invoice.paymentStatus === 'PAID') {
      sendPaidInvoiceEmail(invoice._id.toString())
        .then((res) => {
          if (res.success) {
            console.log(`[PAYMENT] ✓ Automatically emailed paid invoice PDF for ${invoice.invoiceNumber} to ${res.recipient}`);
          } else {
            console.warn(`[PAYMENT] Note: Auto-email for paid invoice ${invoice.invoiceNumber}: ${res.error}`);
          }
        })
        .catch((err) => {
          console.error(`[PAYMENT] Exception auto-emailing paid invoice ${invoice.invoiceNumber}:`, err);
        });
    }

    return jsonSuccess({ payment, invoice, emailScheduled: invoice?.paymentStatus === 'PAID' }, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
