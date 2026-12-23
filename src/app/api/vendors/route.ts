import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Vendor } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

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

    const query: any = companyId && companyId !== 'ALL' ? { companyId } : {};
    if (search) {
      query.$or = [
        { vendorName: { $regex: search, $options: 'i' } },
        { displayName: { $regex: search, $options: 'i' } },
        { vendorCode: { $regex: search, $options: 'i' } },
        { vendorId: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const vendors = await Vendor.find(query).sort({ createdAt: -1 }).lean();
    const formatted = vendors.map((v: any) => ({
      ...v,
      name: v.vendorName || v.name || '',
      displayName: v.displayName || v.vendorName || v.name || '',
      email: v.email || '',
      phone: v.phone || '',
    }));

    return NextResponse.json({
      success: true,
      data: { vendors: formatted },
      vendors: formatted,
    });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { companyId, vendorName, name, displayName, email, phone, organizationNumber } = body;

    const actualVendorName = (vendorName || name || '').trim();
    if (!companyId || !actualVendorName) {
      return jsonError('Company and Vendor Name are required', 400);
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

    const actualDisplayName = (displayName || actualVendorName).trim();

    const vendor = await Vendor.create({
      vendorId,
      companyId,
      vendorName: actualVendorName,
      vendorCode: actualVendorName.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, 'X'),
      organizationNumber: (organizationNumber || '').trim(),
      displayName: actualDisplayName,
      contactPerson: actualDisplayName,
      email: (email || '').trim(),
      phone: (phone || '').trim(),
      address: '',
      country: 'Sweden',
      currency: 'SEK',
      status: 'ACTIVE',
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'CREATE_VENDOR',
      module: 'VENDORS',
      recordId: vendor._id.toString(),
      newValues: { vendorId, vendorName: actualVendorName, displayName: actualDisplayName, email, phone },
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
    const { _id, id, vendorName, name, displayName, email, phone, organizationNumber } = body;
    const targetId = _id || id;

    if (!targetId) return jsonError('Vendor ID is required', 400);

    await connectToDatabase();
    const existing = await Vendor.findById(targetId);
    if (!existing) return jsonError('Vendor not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const updatePayload: any = {};
    if (vendorName !== undefined || name !== undefined) {
      updatePayload.vendorName = (vendorName || name).trim();
    }
    if (displayName !== undefined) {
      updatePayload.displayName = displayName.trim();
      updatePayload.contactPerson = displayName.trim();
    }
    if (email !== undefined) updatePayload.email = email.trim();
    if (phone !== undefined) updatePayload.phone = phone.trim();
    if (organizationNumber !== undefined) updatePayload.organizationNumber = organizationNumber.trim();

    const updated = await Vendor.findByIdAndUpdate(targetId, updatePayload, { new: true });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: existing.companyId,
      action: 'UPDATE_VENDOR',
      module: 'VENDORS',
      recordId: targetId,
      oldValues: { vendorName: existing.vendorName },
      newValues: updatePayload,
    });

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

    if (!id) return jsonError('Vendor ID is required', 400);

    await connectToDatabase();
    const vendor = await Vendor.findById(id);
    if (!vendor) return jsonError('Vendor not found', 404);

    if (!hasCompanyAccess(auth, vendor.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await Vendor.findByIdAndDelete(id);

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: vendor.companyId,
      action: 'DELETE_VENDOR',
      module: 'VENDORS',
      recordId: id,
      oldValues: { vendorId: vendor.vendorId, vendorName: vendor.vendorName },
    });

    return jsonSuccess({ message: 'Vendor deleted successfully' });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
