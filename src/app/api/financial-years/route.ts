import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { FinancialYear } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');

    if (!companyId) return jsonError('companyId query parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();
    const financialYears = await FinancialYear.find({ companyId }).sort({ yearLabel: -1 }).lean();
    return jsonSuccess(financialYears);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { companyId, yearLabel, startDate, endDate } = body;

    if (!companyId || !yearLabel || !startDate || !endDate) {
      return jsonError('companyId, yearLabel, startDate, and endDate are required', 400);
    }

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await connectToDatabase();

    const existing = await FinancialYear.findOne({ companyId, yearLabel });
    if (existing) {
      return jsonError(`Financial year ${yearLabel} already exists for this company.`, 400);
    }

    const fy = await FinancialYear.create({
      companyId,
      yearLabel,
      startDate,
      endDate,
      status: 'OPEN',
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'CREATE_FINANCIAL_YEAR',
      module: 'FINANCIAL_YEARS',
      recordId: fy._id.toString(),
      newValues: { yearLabel, startDate, endDate },
    });

    return jsonSuccess(fy, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    // Only Admins or Accountants can close financial years
    if (!['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT'].includes(auth.role)) {
      return jsonError('Forbidden: Only Admins or Accountants can close financial years.', 403);
    }

    const body = await req.json();
    const { _id, status } = body;

    if (!_id || !status) return jsonError('ID and status required', 400);

    await connectToDatabase();
    const fy = await FinancialYear.findById(_id);
    if (!fy) return jsonError('Financial year not found', 404);

    if (!hasCompanyAccess(auth, fy.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const oldStatus = fy.status;
    fy.status = status;

    if (status === 'CLOSED') {
      fy.closedAt = new Date().toISOString();
      fy.closedBy = auth.userId;
    }

    await fy.save();

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: fy.companyId,
      action: status === 'CLOSED' ? 'CLOSE_FINANCIAL_YEAR' : 'REOPEN_FINANCIAL_YEAR',
      module: 'FINANCIAL_YEARS',
      recordId: fy._id.toString(),
      oldValues: { status: oldStatus },
      newValues: { status: fy.status, closedAt: fy.closedAt, closedBy: fy.closedBy },
    });

    return jsonSuccess(fy);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
