import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Item } from '@/models';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const search = searchParams.get('search') || '';
    const action = searchParams.get('action') || '';
    const idParam = searchParams.get('id') || searchParams.get('_id');
    const excludeImages = searchParams.get('excludeImages') === '1' || searchParams.get('lite') === '1';

    await connectToDatabase();

    if (idParam) {
      const single = await Item.findById(idParam).lean();
      if (!single) return jsonError('Item not found', 404);
      return jsonSuccess(single);
    }

    if (action === 'logos' && companyId && companyId !== 'ALL') {
      const logoDocs = await Item.find({
        companyId,
        imageUrl: { $exists: true, $ne: '' },
      })
        .select('name airlineCode imageUrl')
        .lean();
      const itemLogos: Record<string, string> = {};
      logoDocs.forEach((ci: any) => {
        const url = String(ci.imageUrl || '').trim();
        if (!url) return;
        const code = String(ci.airlineCode || '').trim().toUpperCase();
        const name = String(ci.name || '').trim().toUpperCase();
        const firstTok = name.split(/\s+/)[0] || '';
        if (code && !itemLogos[code]) itemLogos[code] = url;
        if (name && !itemLogos[name]) itemLogos[name] = url;
        if (/^[A-Z0-9]{2}$/.test(firstTok) && !itemLogos[firstTok]) itemLogos[firstTok] = url;
      });
      return jsonSuccess(itemLogos);
    }

    const query: any = {};
    if (companyId && companyId !== 'ALL') {
      query.companyId = companyId;
    }
    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    let itemsQuery = Item.find(query).sort({ createdAt: -1 });
    if (excludeImages) {
      itemsQuery = itemsQuery.select('-imageUrl');
    }
    let items = await itemsQuery.lean();

    // Auto-seed CHILD and INFANT standard presets if not yet created for this company
    if (companyId && !search) {
      const hasChild = items.some((i: any) => (i.name || '').toUpperCase().trim() === 'CHILD');
      const hasInfant = items.some((i: any) => (i.name || '').toUpperCase().trim() === 'INFANT');
      if (!hasChild || !hasInfant) {
        const toSeed: any[] = [];
        if (!hasChild) {
          toSeed.push({
            name: 'CHILD',
            price: 0,
            airlineCode: '',
            imageUrl: '',
            description: '2-11 YEARS',
            baggage: '7+40KG',
            companyId,
          });
        }
        if (!hasInfant) {
          toSeed.push({
            name: 'INFANT',
            price: 0,
            airlineCode: '',
            imageUrl: '',
            description: '',
            baggage: '10KG',
            companyId,
          });
        }
        if (toSeed.length > 0) {
          await Item.insertMany(toSeed);
          items = await Item.find(query).sort({ createdAt: -1 }).lean();
        }
      }
    }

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
    const { name, price, airlineCode, imageUrl, companyId, description, baggage } = body;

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
      description: description !== undefined ? description.trim() : '',
      baggage: baggage !== undefined ? baggage.trim() : '',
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
    const { _id, name, price, airlineCode, imageUrl, description, baggage } = body;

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
    if (description !== undefined) {
      updateData.description = description.trim();
    }
    if (baggage !== undefined) {
      updateData.baggage = baggage.trim();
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
    if (deleted) {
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
    }

    return jsonSuccess({ message: 'Item deleted successfully', id });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

