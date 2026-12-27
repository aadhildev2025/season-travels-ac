import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Invoice, Bill } from '@/models';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    if (!['SUPER_ADMIN', 'COMPANY_ADMIN'].includes(auth.role)) {
      return jsonError('Forbidden: Only Admins can remove attachments by year.', 403);
    }

    const body = await req.json().catch(() => ({}));
    const year = String(body.year || '').trim();
    const companyId = String(body.companyId || 'ALL').trim();

    if (!year || (year !== 'ALL' && !/^\d{4}$/.test(year))) {
      return jsonError('A valid 4-digit year (e.g. 2026) or ALL is required.', 400);
    }

    await connectToDatabase();

    const baseFilter: any = companyId && companyId !== 'ALL' ? { companyId } : {};

    const invFilter: any = {
      ...baseFilter,
      'attachments.0': { $exists: true },
    };
    const billFilter: any = {
      ...baseFilter,
      'attachments.0': { $exists: true },
    };

    if (year !== 'ALL') {
      const yearPrefix = new RegExp(`^${year}`);
      const start = new Date(`${year}-01-01T00:00:00.000Z`);
      const end = new Date(`${Number(year) + 1}-01-01T00:00:00.000Z`);
      invFilter.$or = [
        { invoiceDate: yearPrefix },
        { invoiceDate: { $in: ['', null] }, createdAt: { $gte: start, $lt: end } },
      ];
      billFilter.$or = [
        { billDate: yearPrefix },
        { billDate: { $in: ['', null] }, createdAt: { $gte: start, $lt: end } },
      ];
    }

    const [invoicesWithAtts, billsWithAtts] = await Promise.all([
      Invoice.find(invFilter).select('_id attachments').lean(),
      Bill.find(billFilter).select('_id attachments').lean(),
    ]);

    const deletedUrls: string[] = [];
    const collectUrls = (docs: any[]) => {
      for (const doc of docs) {
        if (Array.isArray(doc.attachments)) {
          for (const att of doc.attachments) {
            if (att?.dataUrl && typeof att.dataUrl === 'string' && /^https?:\/\//i.test(att.dataUrl)) {
              deletedUrls.push(att.dataUrl);
            }
          }
        }
      }
    };
    collectUrls(invoicesWithAtts);
    collectUrls(billsWithAtts);

    const invIds = invoicesWithAtts.map((d: any) => d._id);
    const billIds = billsWithAtts.map((d: any) => d._id);

    const [invRes, billRes] = await Promise.all([
      invIds.length > 0 ? Invoice.updateMany({ _id: { $in: invIds } }, { $set: { attachments: [] } }) : { modifiedCount: 0 },
      billIds.length > 0 ? Bill.updateMany({ _id: { $in: billIds } }, { $set: { attachments: [] } }) : { modifiedCount: 0 },
    ]);

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: companyId && companyId !== 'ALL' ? companyId : 'ALL',
      action: 'CLEAR_YEAR_ATTACHMENTS',
      module: 'SETTINGS',
      recordId: year,
      newValues: {
        year,
        clearedInvoices: invRes.modifiedCount || 0,
        clearedBills: billRes.modifiedCount || 0,
        fileCount: deletedUrls.length,
      },
    });

    return jsonSuccess({
      year,
      clearedInvoices: invRes.modifiedCount || 0,
      clearedBills: billRes.modifiedCount || 0,
      deletedUrls,
    });
  } catch (error: any) {
    return jsonError(error.message || 'Failed to clear attachments', 500);
  }
}
