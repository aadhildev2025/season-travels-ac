import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Bill, Vendor } from '@/models';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const vendorId = searchParams.get('vendorId');
    const search = searchParams.get('search') || '';

    await connectToDatabase();

    const query: any = {};
    if (companyId && companyId !== 'ALL') {
      query.companyId = companyId;
    }
    if (vendorId) {
      query.vendorId = vendorId;
    }
    if (search) {
      query.$or = [
        { billNumber: { $regex: search, $options: 'i' } },
        { vendorName: { $regex: search, $options: 'i' } },
        { orderNumber: { $regex: search, $options: 'i' } },
      ];
    }

    const bills = await Bill.find(query).sort({ createdAt: -1 }).lean();
    return jsonSuccess(bills);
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
      billNumber,
      vendorId,
      vendorName,
      companyId,
      financialYearId,
      billDate,
      dueDate,
      orderNumber,
      currency,
      items,
      subtotal,
      taxAmount,
      totalAmount,
      paidAmount,
      status,
      notes,
    } = body;

    if (!billNumber || !vendorId || !billDate) {
      return jsonError('Bill Number, Vendor, and Bill Date are required', 400);
    }

    await connectToDatabase();

    // If vendorName not passed, fetch from vendor
    let resolvedVendorName = vendorName;
    if (!resolvedVendorName) {
      const vendor = await Vendor.findById(vendorId).lean();
      resolvedVendorName = (vendor as any)?.vendorName || (vendor as any)?.displayName || 'Vendor';
    }

    const bill = await Bill.create({
      billNumber: billNumber.trim(),
      vendorId,
      vendorName: resolvedVendorName,
      companyId: companyId || auth.assignedCompanies?.[0] || 'ALL',
      financialYearId: financialYearId || '',
      billDate,
      dueDate: dueDate || '',
      orderNumber: orderNumber?.trim() || '',
      currency: currency || 'SEK',
      items: Array.isArray(items) ? items : [],
      subtotal: Number(subtotal) || 0,
      taxAmount: Number(taxAmount) || 0,
      totalAmount: Number(totalAmount) || 0,
      paidAmount: Number(paidAmount) || 0,
      status: status || 'OPEN',
      notes: notes?.trim() || '',
    });

    try {
      await recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: bill.companyId,
        action: 'CREATE_BILL',
        module: 'BILLS',
        recordId: bill._id.toString(),
        newValues: { billNumber: bill.billNumber, totalAmount: bill.totalAmount },
      });
    } catch {
      // ignore
    }

    return jsonSuccess(bill, 201);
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

    if (!_id) return jsonError('Bill ID (_id) is required', 400);

    await connectToDatabase();

    const updated = await Bill.findByIdAndUpdate(_id, updateData, { new: true });
    if (!updated) return jsonError('Bill not found', 404);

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
    if (!id) return jsonError('Bill ID is required', 400);

    await connectToDatabase();
    const deleted = await Bill.findByIdAndDelete(id);
    if (!deleted) return jsonError('Bill not found', 404);

    return jsonSuccess({ message: 'Bill deleted successfully' });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
