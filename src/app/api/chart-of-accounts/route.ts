import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { ChartOfAccount } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    if (!companyId) return jsonError('companyId parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();
    const query: any = companyId === 'ALL' ? {} : { companyId };
    const accounts = await ChartOfAccount.find(query).sort({ accountType: 1, accountCode: 1, accountName: 1 }).lean();
    return jsonSuccess(accounts);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { companyId, accountCode, accountName, accountType, description } = body;

    if (!companyId || !accountName?.trim() || !accountType) {
      return jsonError('Company, account name, and account type are required', 400);
    }

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await connectToDatabase();
    const account = await ChartOfAccount.create({
      companyId,
      accountCode: accountCode?.trim() || '',
      accountName: accountName.trim(),
      accountType,
      description: description?.trim() || '',
      isActive: true,
    });

    try {
      await recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId,
        action: 'CREATE_CHART_ACCOUNT',
        module: 'CHART_OF_ACCOUNTS',
        recordId: account._id.toString(),
        newValues: { accountName: account.accountName, accountType: account.accountType },
      });
    } catch {
      // ignore audit failure
    }

    return jsonSuccess(account, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { _id, accountCode, accountName, accountType, description, isActive } = body;
    if (!_id) return jsonError('Account _id is required', 400);

    await connectToDatabase();
    const existing = await ChartOfAccount.findById(_id);
    if (!existing) return jsonError('Account not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const updated = await ChartOfAccount.findByIdAndUpdate(
      _id,
      {
        $set: {
          ...(accountCode !== undefined ? { accountCode: String(accountCode).trim() } : {}),
          ...(accountName !== undefined ? { accountName: String(accountName).trim() } : {}),
          ...(accountType !== undefined ? { accountType } : {}),
          ...(description !== undefined ? { description: String(description).trim() } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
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
    if (!id) return jsonError('Account id is required', 400);

    await connectToDatabase();
    const existing = await ChartOfAccount.findById(id);
    if (!existing) return jsonError('Account not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await ChartOfAccount.findByIdAndDelete(id);
    return jsonSuccess({ message: 'Account deleted' });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
