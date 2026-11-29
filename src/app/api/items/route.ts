import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Item } from '@/models';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const search = searchParams.get('search') || '';

    await connectToDatabase();

    const query: any = {};
    if (companyId) {
      query.companyId = companyId;
    }
    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    const items = await Item.find(query).sort({ createdAt: -1 }).lean();
    return jsonSuccess(items);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { name, price, airlineCode, imageUrl, companyId } = body;

    if (!name || !name.trim()) {
      return jsonError('Item name is required', 400);
    }

    await connectToDatabase();

    const parsedPrice = price !== undefined && price !== '' && !isNaN(Number(price)) ? Number(price) : 0;

    const item = await Item.create({
      name: name.trim(),
      price: parsedPrice,
      airlineCode: airlineCode?.trim() || '',
      imageUrl: imageUrl?.trim() || '',
      companyId: companyId || auth.assignedCompanies?.[0] || 'all',
    });

    try {
      await recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: item.companyId,
        action: 'CREATE_ITEM',
        module: 'ITEMS',
        recordId: item._id.toString(),
        newValues: { name: item.name, imageUrl: item.imageUrl },
      });
    } catch {
      // Ignore audit log error if not critical
    }

    return jsonSuccess(item, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { _id, name, price, airlineCode, imageUrl } = body;

    if (!_id) {
      return jsonError('Item ID is required', 400);
    }
    if (!name || !name.trim()) {
      return jsonError('Item name is required', 400);
    }

    await connectToDatabase();

    const existing = await Item.findById(_id);
    if (!existing) {
      return jsonError('Item not found', 404);
    }

    const updateData: any = {
      name: name.trim(),
      imageUrl: imageUrl !== undefined ? imageUrl.trim() : existing.imageUrl,
    };

    if (price !== undefined) {
      updateData.price = price !== '' && !isNaN(Number(price)) ? Number(price) : 0;
    }
    if (airlineCode !== undefined) {
      updateData.airlineCode = airlineCode.trim();
    }

    const updated = await Item.findByIdAndUpdate(_id, updateData, { new: true });

    try {
      await recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: existing.companyId,
        action: 'UPDATE_ITEM',
        module: 'ITEMS',
        recordId: _id,
        oldValues: { name: existing.name, imageUrl: existing.imageUrl },
        newValues: { name: updated?.name, imageUrl: updated?.imageUrl },
      });
    } catch {
      // Ignore audit log error
    }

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
    let id = searchParams.get('id');

    if (!id) {
      try {
        const body = await req.json();
        id = body.id || body._id;
      } catch {
        // No body
      }
    }

    if (!id) {
      return jsonError('Item ID is required', 400);
    }

    await connectToDatabase();

    const deleted = await Item.findByIdAndDelete(id);
    if (!deleted) {
      return jsonError('Item not found', 404);
    }

    try {
      await recordAuditLog({
        userId: auth.userId,
        userName: auth.email,
        companyId: deleted.companyId,
        action: 'DELETE_ITEM',
        module: 'ITEMS',
        recordId: id,
        oldValues: { name: deleted.name },
      });
    } catch {
      // Ignore audit log error
    }

    return jsonSuccess({ message: 'Item deleted successfully', id });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

