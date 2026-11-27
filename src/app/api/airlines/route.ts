import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Airline } from '@/models';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    await connectToDatabase();
    const airlines = await Airline.find().sort({ name: 1 });
    return jsonSuccess(airlines);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { name, iataCode, icaoCode, country, logoUrl, contactEmail, contactPhone } = body;

    if (!name || !iataCode || !icaoCode || !country) {
      return jsonError('name, iataCode, icaoCode, and country are required', 400);
    }

    await connectToDatabase();

    const existing = await Airline.findOne({ iataCode: iataCode.toUpperCase() });
    if (existing) return jsonError('Airline with this IATA code already exists.', 400);

    const airline = await Airline.create({
      name,
      iataCode: iataCode.toUpperCase(),
      icaoCode: icaoCode.toUpperCase(),
      country,
      logoUrl,
      contactEmail,
      contactPhone,
      status: 'ACTIVE',
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      action: 'CREATE_AIRLINE',
      module: 'AIRLINES',
      recordId: airline._id.toString(),
      newValues: { name, iataCode },
    });

    return jsonSuccess(airline, 201);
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

    if (!_id) return jsonError('Airline ID is required', 400);

    await connectToDatabase();
    const updated = await Airline.findByIdAndUpdate(_id, updateData, { new: true });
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
    const id = searchParams.get('id') || searchParams.get('_id');

    if (!id) return jsonError('Airline ID is required', 400);

    await connectToDatabase();
    const deleted = await Airline.findByIdAndDelete(id);
    if (!deleted) return jsonError('Airline not found', 404);

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      action: 'DELETE_AIRLINE',
      module: 'AIRLINES',
      recordId: id,
      oldValues: { name: deleted.name, iataCode: deleted.iataCode },
    });

    return jsonSuccess({ message: 'Airline deleted successfully', id });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
