import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Payment, Invoice, Bill, Company, FinancialYear, AccountingTransaction } from '@/models';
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

    const payments = await Payment.find(query).sort({ createdAt: -1 }).lean();
    const normalizedPayments = payments.map((p: any) => ({
      ...p,
      paymentNumber: String(p.paymentNumber || '').replace(/-/g, ''),
    }));
    return jsonSuccess(normalizedPayments);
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
      targetBaseCurrency,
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

    const [fy, company, existingPayments, invoiceDoc]: [any, any, any[], any] = await Promise.all([
      FinancialYear.findById(financialYearId).select('status').lean(),
      Company.findById(companyId).select('defaultCurrency prefixes startingNumbers bankDetails').lean(),
      Payment.find({ companyId }, { paymentNumber: 1 }).lean(),
      invoiceId
        ? Invoice.findById(invoiceId)
            .select('companyId totalAmount paidAmount outstandingAmount currency paymentStatus quotePaymentStatus')
            .lean()
        : Promise.resolve(null),
    ]);

    if (!fy) return jsonError('Financial Year not found', 404);
    if (fy.status === 'CLOSED' && !['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT'].includes(auth.role)) {
      return jsonError('Financial year is closed.', 403);
    }

    if (!company) return jsonError('Company not found', 404);

    const prefix = company.prefixes?.payment || 'PAY';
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
    let paymentNumber = `${prefix}${nextNum}`;
    while (await Payment.exists({ companyId, paymentNumber })) {
      nextNum++;
      paymentNumber = `${prefix}${nextNum}`;
    }

    const numAmount = Number(amount);
    const numRate = Number(exchangeRate) || 1;
    const targetCurr = targetBaseCurrency || company.defaultCurrency || 'SEK';
    const baseEquivalent = Math.round(numAmount * numRate * 100) / 100;

    let invoiceUpdateFields: Record<string, any> | null = null;
    if (invoiceDoc) {
      if (numAmount > (Number(invoiceDoc.outstandingAmount) || 0) + 0.01) {
        return jsonError(`Payment amount (${numAmount}) cannot exceed outstanding invoice balance (${invoiceDoc.outstandingAmount})`, 400);
      }

      const nextPaid = Math.round(((Number(invoiceDoc.paidAmount) || 0) + numAmount) * 100) / 100;
      const nextOut = Math.max(0, Math.round(((Number(invoiceDoc.totalAmount) || 0) - nextPaid) * 100) / 100);
      invoiceUpdateFields = {
        paidAmount: nextPaid,
        outstandingAmount: nextOut,
        exchangeRate: numRate,
        baseTotalAmount: Math.round((Number(invoiceDoc.totalAmount) || 0) * numRate * 100) / 100,
        basePaidAmount: Math.round(nextPaid * numRate * 100) / 100,
        baseOutstandingAmount: Math.round(nextOut * numRate * 100) / 100,
        ...(nextOut === 0
          ? { paymentStatus: 'PAID', quotePaymentStatus: 'PAID' }
          : nextPaid > 0
          ? { paymentStatus: 'PARTIALLY_PAID' }
          : {}),
      };
    }

    const effectivePayDate = paymentDate || new Date().toISOString().split('T')[0];

    const [updatedInvoice, payment] = await Promise.all([
      invoiceId && invoiceUpdateFields
        ? Invoice.findByIdAndUpdate(invoiceId, { $set: invoiceUpdateFields }, { new: true })
            .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
            .lean()
        : Promise.resolve(null),
      Payment.create({
        paymentNumber,
        companyId,
        financialYearId,
        entityType,
        entityId,
        invoiceId,
        paymentDate: effectivePayDate,
        amount: numAmount,
        currency: invoiceDoc?.currency || currency,
        exchangeRate: numRate,
        baseCurrency: targetCurr,
        baseAmount: baseEquivalent,
        paymentMethod,
        bankAccount: bankAccount || company.bankDetails?.bankName || 'Main Bank Account',
        referenceNumber,
        notes,
        createdBy: auth.userId,
      }),
    ]);

    void AccountingTransaction.create({
      transactionNumber: `TX-${Date.now()}`,
      companyId,
      financialYearId,
      transactionDate: effectivePayDate,
      sourceModule: 'PAYMENT',
      sourceId: (payment as any)._id.toString(),
      description: `Payment ${paymentNumber} received (${paymentMethod})`,
      accountDebit: paymentMethod === 'CASH' ? 'Cash in Hand' : 'Bank Account',
      accountCredit: entityType === 'CUSTOMER' ? 'Accounts Receivable' : 'Accounts Payable',
      amount: numAmount,
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      baseAmount: numAmount * numRate,
      createdBy: auth.userId,
    }).catch(() => {});

    void recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'RECORD_PAYMENT',
      module: 'PAYMENTS',
      recordId: (payment as any)._id.toString(),
      newValues: { paymentNumber, amount: numAmount, invoiceStatus: (updatedInvoice as any)?.paymentStatus },
    });

    return jsonSuccess({ payment, invoice: updatedInvoice }, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { _id, paymentDate, amount, paymentMethod, referenceNumber, notes } = body;
    if (!_id) return jsonError('Payment _id is required', 400);

    await connectToDatabase();
    const payment = await Payment.findById(_id);
    if (!payment) return jsonError('Payment not found', 404);

    if (!hasCompanyAccess(auth, payment.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const oldAmount = Number(payment.amount) || 0;
    const newAmount = amount !== undefined ? Number(amount) : oldAmount;
    if (isNaN(newAmount) || newAmount <= 0) {
      return jsonError('Payment amount must be greater than 0', 400);
    }
    const diff = newAmount - oldAmount;

    let updatedInvoice: any = null;
    if (payment.invoiceId && diff !== 0) {
      if (payment.entityType === 'VENDOR') {
        const bill = await Bill.findById(payment.invoiceId);
        if (bill) {
          const totalAmt = Number(bill.totalAmount) || 0;
          const basePaid = bill.status === 'PAID' ? totalAmt : (Number(bill.paidAmount) || 0);
          const nextPaid = Math.min(totalAmt, Math.max(0, basePaid + diff));
          bill.paidAmount = nextPaid;
          bill.status = nextPaid >= totalAmt ? 'PAID' : 'OPEN';
          await bill.save();
        }
      } else {
        const invoice = await Invoice.findById(payment.invoiceId);
        if (invoice) {
          const totalAmt = Number(invoice.totalAmount) || 0;
          const nextPaid = Math.min(totalAmt, Math.max(0, (Number(invoice.paidAmount) || 0) + diff));
          const nextOutstanding = Math.max(0, totalAmt - nextPaid);
          const rate = Number(invoice.exchangeRate) || 1;
          invoice.paidAmount = nextPaid;
          invoice.outstandingAmount = nextOutstanding;
          invoice.basePaidAmount = nextPaid * rate;
          invoice.baseOutstandingAmount = nextOutstanding * rate;
          invoice.paymentStatus =
            nextPaid <= 0 ? 'ISSUED' : nextOutstanding <= 0 ? 'PAID' : 'PARTIALLY_PAID';
          await invoice.save();
          updatedInvoice = invoice;
        }
      }
    }

    const rate = Number(payment.exchangeRate) || 1;
    if (paymentDate !== undefined) payment.paymentDate = paymentDate;
    payment.amount = newAmount;
    payment.baseAmount = newAmount * rate;
    if (paymentMethod !== undefined) payment.paymentMethod = paymentMethod;
    if (referenceNumber !== undefined) payment.referenceNumber = referenceNumber;
    if (notes !== undefined) payment.notes = notes;
    await payment.save();

    await AccountingTransaction.updateMany(
      { sourceModule: 'PAYMENT', sourceId: payment._id.toString() },
      {
        $set: {
          transactionDate: payment.paymentDate,
          amount: newAmount,
          baseAmount: newAmount * rate,
          description: `Payment ${payment.paymentNumber} (${payment.paymentMethod})`,
        },
      }
    );

    try {
      void recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: payment.companyId,
        action: 'UPDATE_PAYMENT',
        module: 'PAYMENTS',
        recordId: _id,
        oldValues: { amount: oldAmount },
        newValues: { amount: newAmount, paymentMethod: payment.paymentMethod, paymentDate: payment.paymentDate },
      });
    } catch {
      // ignore
    }

    return jsonSuccess({ payment, invoice: updatedInvoice });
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
    if (!id) return jsonError('Payment id is required', 400);

    await connectToDatabase();
    const payment = await Payment.findById(id);
    if (!payment) return jsonError('Payment not found', 404);

    if (!hasCompanyAccess(auth, payment.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    let updatedInvoice: any = null;
    if (payment.invoiceId) {
      if (payment.entityType === 'VENDOR') {
        const bill = await Bill.findById(payment.invoiceId);
        if (bill) {
          const totalAmt = Number(bill.totalAmount) || 0;
          const prevPaid = bill.status === 'PAID' ? totalAmt : (Number(bill.paidAmount) || 0);
          const nextPaid = Math.max(0, prevPaid - (Number(payment.amount) || 0));
          bill.paidAmount = nextPaid;
          bill.status = nextPaid >= totalAmt ? 'PAID' : 'OPEN';
          await bill.save();
          if (bill.orderNumber && bill.status !== 'PAID') {
            const baseInvNum = String(bill.orderNumber).replace(/-\d+$/, '');
            await Invoice.updateMany(
              { companyId: bill.companyId, invoiceNumber: { $in: [bill.orderNumber, baseInvNum] } },
              { $set: { vendorCostPaid: false } }
            );
          }
        }
      } else {
        const invoice = await Invoice.findById(payment.invoiceId);
        if (invoice) {
          const newPaid = Math.max(0, (Number(invoice.paidAmount) || 0) - (Number(payment.amount) || 0));
          const newOutstanding = Math.max(0, (Number(invoice.totalAmount) || 0) - newPaid);
          const rate = Number(invoice.exchangeRate) || 1;
          invoice.paidAmount = newPaid;
          invoice.outstandingAmount = newOutstanding;
          invoice.basePaidAmount = newPaid * rate;
          invoice.baseOutstandingAmount = newOutstanding * rate;
          if (newPaid <= 0) {
            invoice.paymentStatus = 'ISSUED';
          } else if (newOutstanding <= 0) {
            invoice.paymentStatus = 'PAID';
          } else {
            invoice.paymentStatus = 'PARTIALLY_PAID';
          }
          await invoice.save();
          updatedInvoice = invoice;
        }
      }
    }

    await AccountingTransaction.deleteMany({ sourceModule: 'PAYMENT', sourceId: payment._id.toString() });
    await Payment.findByIdAndDelete(id);

    void recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: payment.companyId,
      action: 'DELETE_PAYMENT',
      module: 'PAYMENTS',
      recordId: id,
      oldValues: { paymentNumber: payment.paymentNumber, amount: payment.amount, invoiceId: payment.invoiceId },
    });

    return jsonSuccess({ message: 'Payment deleted', invoice: updatedInvoice });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
