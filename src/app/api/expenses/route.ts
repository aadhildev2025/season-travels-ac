import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Expense, Company, FinancialYear, AccountingTransaction } from '@/models';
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

    const query: any = { companyId };
    if (financialYearId && financialYearId !== 'ALL') {
      query.financialYearId = financialYearId;
    }

    const expenses = await Expense.find(query).sort({ createdAt: -1 });
    return jsonSuccess(expenses);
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
    let expenseNumber = `${prefix}-${nextNum}`;
    while (await Expense.exists({ companyId, expenseNumber })) {
      nextNum++;
      expenseNumber = `${prefix}-${nextNum}`;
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
