import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Company } from '@/models';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    await connectToDatabase();

    let query = {};
    if (auth.role !== 'SUPER_ADMIN' && !auth.assignedCompanies.includes('*')) {
      query = { _id: { $in: auth.assignedCompanies } };
    }

    const companies = await Company.find(query).sort({ name: 1 });
    return jsonSuccess(companies);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth || auth.role !== 'SUPER_ADMIN') {
      return jsonError('Super Admin access required to create companies.', 403);
    }

    await connectToDatabase();
    const body = await req.json();

    const existing = await Company.findOne({ code: body.code.toUpperCase() });
    if (existing) {
      return jsonError('Company code already exists.', 400);
    }

    const company = await Company.create({
      ...body,
      code: body.code.toUpperCase(),
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: company._id.toString(),
      action: 'CREATE_COMPANY',
      module: 'ADMINISTRATION',
      recordId: company._id.toString(),
      newValues: body,
    });

    return jsonSuccess(company, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    await connectToDatabase();
    const body = await req.json();
    const targetId = body._id || body.companyId;
    const { _id, companyId, ...updateData } = body;

    if (!targetId) return jsonError('Company ID required', 400);

    if (auth.role !== 'SUPER_ADMIN' && !auth.assignedCompanies.includes(targetId) && !auth.assignedCompanies.includes('*')) {
      return jsonError('Forbidden: No access to modify this company', 403);
    }

    const updated = await Company.findByIdAndUpdate(targetId, updateData, { new: true });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: targetId,
      action: 'UPDATE_COMPANY_SETTINGS',
      module: 'SETTINGS',
      recordId: targetId,
      newValues: updateData,
    });

    return jsonSuccess(updated);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export const PATCH = PUT;
