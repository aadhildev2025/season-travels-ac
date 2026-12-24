import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Expense, Company, FinancialYear, AccountingTransaction } from '@/models';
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

    const expenses = await Expense.find(query).sort({ createdAt: -1 }).lean();
    const normalizedExpenses = expenses.map((ex: any) => ({
      ...ex,
      expenseNumber: String(ex.expenseNumber || '').replace(/-/g, ''),
    }));
    return jsonSuccess(normalizedExpenses);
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
      category,
      vendorId,
      vendorName,
      expenseDate,
      description,
      amount,
      currency,
      exchangeRate = 1,
      paymentMethod = 'BANK_TRANSFER',
      referenceNumber,
      attachmentUrl,
    } = body;

    if (!companyId || !financialYearId || !category || !description || !amount) {
      return jsonError('Missing required expense fields', 400);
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

    const prefix = company.prefixes?.expense || 'EXP';
    const existingExpenses = await Expense.find({ companyId }, { expenseNumber: 1 }).lean();
    let maxNum = (company.startingNumbers?.expense || 1000) - 1;
    existingExpenses.forEach((e) => {
      if (e.expenseNumber) {
        const match = e.expenseNumber.match(/(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
    });
    let nextNum = maxNum + 1;
    let expenseNumber = `${prefix}${nextNum}`;
    while (await Expense.exists({ companyId, expenseNumber })) {
      nextNum++;
      expenseNumber = `${prefix}${nextNum}`;
    }

    const numAmount = Number(amount);
    const numRate = Number(exchangeRate) || 1;

    const expense = await Expense.create({
      expenseNumber,
      companyId,
      financialYearId,
      category,
      vendorId,
      vendorName,
      expenseDate: expenseDate || new Date().toISOString().split('T')[0],
      description,
      amount: numAmount,
      currency,
      exchangeRate: numRate,
      baseCurrency: company.defaultCurrency,
      baseAmount: numAmount * numRate,
      paymentMethod,
      referenceNumber,
      attachmentUrl,
      createdBy: auth.userId,
    });

    // Accounting Entry (Operating Expense -> Bank/Cash)
    await AccountingTransaction.create({
      transactionNumber: `TX-${Date.now()}`,
      companyId,
      financialYearId,
      transactionDate: expense.expenseDate,
      sourceModule: 'EXPENSE',
      sourceId: expense._id.toString(),
      description: `Expense ${expenseNumber} (${category}): ${description}`,
      accountDebit: `Operating Expense - ${category}`,
      accountCredit: paymentMethod === 'CASH' ? 'Cash in Hand' : 'Bank Account',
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
      action: 'CREATE_EXPENSE',
      module: 'EXPENSES',
      recordId: expense._id.toString(),
      newValues: { expenseNumber, category, amount: numAmount },
    });

    return jsonSuccess(expense, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { _id, category, description, amount, expenseDate, paymentMethod } = body;
    if (!_id) return jsonError('Expense _id is required', 400);

    await connectToDatabase();
    const existing = await Expense.findById(_id);
    if (!existing) return jsonError('Expense not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const numAmount = amount !== undefined ? Number(amount) : existing.amount;
    const rate = Number(existing.exchangeRate) || 1;

    if (category !== undefined) existing.category = category;
    if (description !== undefined) existing.description = description;
    existing.amount = numAmount;
    existing.baseAmount = numAmount * rate;
    if (expenseDate !== undefined) existing.expenseDate = expenseDate;
    if (paymentMethod !== undefined) existing.paymentMethod = paymentMethod;
    await existing.save();

    await AccountingTransaction.updateMany(
      { sourceModule: 'EXPENSE', sourceId: existing._id.toString() },
      {
        $set: {
          transactionDate: existing.expenseDate,
          amount: numAmount,
          baseAmount: numAmount * rate,
          description: `Expense ${existing.expenseNumber} (${existing.category}): ${existing.description}`,
        },
      }
    );

    return jsonSuccess(existing);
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
    if (!id) return jsonError('Expense id is required', 400);

    await connectToDatabase();
    const existing = await Expense.findById(id);
    if (!existing) return jsonError('Expense not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await AccountingTransaction.deleteMany({ sourceModule: 'EXPENSE', sourceId: existing._id.toString() });
    await Expense.findByIdAndDelete(id);

    try {
      await recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: existing.companyId,
        action: 'DELETE_EXPENSE',
        module: 'EXPENSES',
        recordId: id,
        oldValues: { expenseNumber: existing.expenseNumber, amount: existing.amount },
      });
    } catch {
      // ignore
    }

    return jsonSuccess({ message: 'Expense deleted' });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
