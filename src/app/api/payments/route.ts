import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Payment, Invoice, Bill, Company, FinancialYear, AccountingTransaction } from '@/models';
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

    const query: any = {};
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
      convertInvoiceToSek = false,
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
    const shouldConvertToSek = Boolean(convertInvoiceToSek || (currency && currency !== 'SEK' && numRate > 0));
    const effectivePaymentCurrency = shouldConvertToSek ? 'SEK' : currency;
    const effectivePaymentAmount = shouldConvertToSek ? Math.round(numAmount * numRate * 100) / 100 : numAmount;

    let invoice = null;
    if (invoiceId) {
      invoice = await Invoice.findById(invoiceId);
      if (invoice) {
        if (numAmount > invoice.outstandingAmount + 0.01) {
          return jsonError(`Payment amount (${numAmount}) cannot exceed outstanding invoice balance (${invoice.outstandingAmount})`, 400);
        }

        if (shouldConvertToSek && invoice.currency !== 'SEK') {
          const round2 = (v: number) => Math.round(v * 100) / 100;
          invoice.subtotal = round2(Number(invoice.subtotal || 0) * numRate);
          invoice.taxAmount = round2(Number(invoice.taxAmount || 0) * numRate);
          invoice.discountAmount = round2(Number(invoice.discountAmount || 0) * numRate);
          invoice.totalAmount = round2(Number(invoice.totalAmount || 0) * numRate);
          invoice.paidAmount = round2(Number(invoice.paidAmount || 0) * numRate);
          invoice.outstandingAmount = round2(Number(invoice.outstandingAmount || 0) * numRate);
          if (Array.isArray(invoice.items)) {
            invoice.items = invoice.items.map((it: any) => ({
              ...it,
              unitPrice: round2(Number(it.unitPrice || 0) * numRate),
              discount: round2(Number(it.discount || 0) * numRate),
              tax: round2(Number(it.tax || 0) * numRate),
              total: round2(Number(it.total || 0) * numRate),
              vendorCost: round2(Number(it.vendorCost || 0) * numRate),
              profit: round2(Number(it.profit || 0) * numRate),
            }));
          }
          invoice.currency = 'SEK';
          invoice.exchangeRate = 1;
        }

        invoice.paidAmount = Math.round((invoice.paidAmount + effectivePaymentAmount) * 100) / 100;
        invoice.outstandingAmount = Math.max(0, Math.round((invoice.totalAmount - invoice.paidAmount) * 100) / 100);

        invoice.basePaidAmount = invoice.paidAmount * (invoice.exchangeRate || 1);
        invoice.baseOutstandingAmount = invoice.outstandingAmount * (invoice.exchangeRate || 1);

        if (invoice.outstandingAmount === 0) {
          invoice.paymentStatus = 'PAID';
          invoice.quotePaymentStatus = 'PAID';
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
      amount: effectivePaymentAmount,
      currency: effectivePaymentCurrency,
      exchangeRate: numRate,
      baseCurrency: 'SEK',
      baseAmount: effectivePaymentAmount,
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

    return jsonSuccess({ payment, invoice }, 201);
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
      await recordAuditLog({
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

    await recordAuditLog({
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
