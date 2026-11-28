import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Vendor } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const search = searchParams.get('search') || '';

    if (!companyId) return jsonError('companyId parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();

    const query: any = { companyId };
    if (search) {
      query.$or = [
        { vendorName: { $regex: search, $options: 'i' } },
        { vendorCode: { $regex: search, $options: 'i' } },
        { vendorId: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const vendors = await Vendor.find(query).sort({ createdAt: -1 });
    return jsonSuccess(vendors);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { companyId, vendorName, vendorCode, contactPerson, email, phone, address, country, currency, bankDetails, notes } = body;

    if (!companyId || !vendorName || !email || !phone || !currency) {
      return jsonError('companyId, vendorName, email, phone, and currency are required', 400);
    }

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await connectToDatabase();

    // Generate collision-free vendorId based on highest existing number
    const prefix = `VEND-${companyId.slice(-3).toUpperCase()}-`;
    const existingVendors = await Vendor.find({ companyId }, { vendorId: 1 }).lean();
    let maxNum = 0;
    existingVendors.forEach((v) => {
      if (v.vendorId) {
        const match = v.vendorId.match(/(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
    });

    let nextSeq = Math.max(maxNum + 1, existingVendors.length + 1, 1);
    let vendorId = `${prefix}${String(nextSeq).padStart(4, '0')}`;
    while (await Vendor.exists({ companyId, vendorId })) {
      nextSeq++;
      vendorId = `${prefix}${String(nextSeq).padStart(4, '0')}`;
    }

    const vendor = await Vendor.create({
      vendorId,
      companyId,
      vendorName,
      vendorCode: vendorCode || vendorName.slice(0, 4).toUpperCase(),
      contactPerson,
      email,
      phone,
      address,
      country: country || 'Sweden',
      currency,
      bankDetails,
      notes,
      status: 'ACTIVE',
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'CREATE_VENDOR',
      module: 'VENDORS',
      recordId: vendor._id.toString(),
      newValues: { vendorId, vendorName, email },
    });

    return jsonSuccess(vendor, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { _id, ...updateData } = body;

    if (!_id) return jsonError('Vendor ID is required', 400);

    await connectToDatabase();
    const existing = await Vendor.findById(_id);
    if (!existing) return jsonError('Vendor not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const updated = await Vendor.findByIdAndUpdate(_id, updateData, { new: true });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: existing.companyId,
      action: 'UPDATE_VENDOR',
      module: 'VENDORS',
      recordId: _id,
      oldValues: { vendorName: existing.vendorName },
      newValues: updateData,
    });

    return jsonSuccess(updated);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
