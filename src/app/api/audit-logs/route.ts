import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { AuditLog } from '@/models';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const moduleName = searchParams.get('module');

    await connectToDatabase();

    const query: any = {};
    if (companyId && companyId !== 'ALL') {
      query.$or = [{ companyId }, { companyId: 'ALL' }, { companyId: { $exists: false } }];
    }
    if (moduleName) query.module = moduleName;

    const logs = await AuditLog.find(query).sort({ timestamp: -1 }).limit(200).lean();
    return jsonSuccess(logs);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
