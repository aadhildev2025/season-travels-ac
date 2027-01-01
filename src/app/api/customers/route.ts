import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Customer, Invoice, Quotation, CreditNote } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { checkAndSendBirthdayWishes } from '@/lib/birthday';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const search = searchParams.get('search') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const invoicedOnly = searchParams.get('invoicedOnly') === 'true' || searchParams.get('invoicedOnly') === '1';

    if (!companyId) return jsonError('companyId parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();

    void checkAndSendBirthdayWishes(companyId);

    const query: any = companyId && companyId !== 'ALL' ? { companyId } : {};
    if (invoicedOnly) {
      const invMatch = companyId && companyId !== 'ALL'
        ? { companyId, paymentStatus: { $ne: 'CANCELLED' } }
        : { paymentStatus: { $ne: 'CANCELLED' } };
      const invoicedCustIds = await Invoice.distinct('customerId', invMatch);
      const cleanIds = invoicedCustIds.filter(Boolean).map((id: any) => String(id));
      const objectIds = cleanIds.filter((id: string) => /^[a-f0-9]{24}$/i.test(id));
      query.$and = [
        ...(query.$and || []),
        {
          $or: [
            { customerId: { $in: cleanIds } },
            ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : []),
          ],
        },
      ];
    }
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { displayName: { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } },
        { customerId: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { mobile: { $regex: search, $options: 'i' } },
      ];
    }

    const [total, customers, invoiceReceivables] = await Promise.all([
      Customer.countDocuments(query),
      Customer.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Invoice.aggregate([
        {
          $match: {
            companyId,
            paymentStatus: { $ne: 'CANCELLED' },
            outstandingAmount: { $gt: 0 }
          }
        },
        {
          $group: {
            _id: '$customerId',
            totalReceivablesBCY: {
              $sum: { $ifNull: ['$baseOutstandingAmount', '$outstandingAmount'] }
            }
          }
        }
      ]),
    ]);

    // Auto-migrate legacy CUST-XXX-0001 / CUSID-0001 IDs to CUSID0001
    for (const c of customers as any[]) {
      const oldId = String(c.customerId || '');
      if (oldId && !/^CUSID\d{4,}$/.test(oldId)) {
        const m = oldId.match(/(\d+)$/);
        if (m) {
          const newId = `CUSID${m[1].padStart(4, '0')}`;
          if (newId !== oldId) {
            const exists = await Customer.exists({ companyId: c.companyId, customerId: newId, _id: { $ne: c._id } });
            if (!exists) {
              await Promise.all([
                Customer.updateOne({ _id: c._id }, { $set: { customerId: newId } }),
                Invoice.updateMany({ companyId: c.companyId, customerId: oldId }, { $set: { customerId: newId } }),
                Quotation.updateMany({ companyId: c.companyId, customerId: oldId }, { $set: { customerId: newId } }),
                CreditNote.updateMany({ companyId: c.companyId, customerId: oldId }, { $set: { customerId: newId } }),
              ]);
              c.customerId = newId;
            }
          }
        }
      }
    }

    const receivablesMap: Record<string, number> = {};
    invoiceReceivables.forEach((r) => {
      if (r._id) {
        receivablesMap[r._id] = r.totalReceivablesBCY || 0;
      }
    });

    const customersWithReceivables = customers.map((c: any) => {
      const obj: any = typeof c.toObject === 'function' ? c.toObject() : { ...c };
      obj.receivablesBCY = receivablesMap[c.customerId] || receivablesMap[c._id?.toString()] || 0;
      return obj;
    });

    return jsonSuccess({
      customers: customersWithReceivables,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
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
    const {
      companyId,
      customerType = 'INDIVIDUAL',
      firstName,
      lastName,
      displayName,
      fullName: rawFullName,
      companyName,
      organizationNumber,
      email: rawEmail,
      mobile: rawMobile,
      altPhone,
      address,
      country,
      preferredCurrency,
      taxId,
      notes,
      dateOfBirth,
    } = body;

    const resolvedDisplayName = displayName || rawFullName || [firstName, lastName].filter(Boolean).join(' ') || companyName || 'New Customer';
    const fullName = resolvedDisplayName;
    const email = rawEmail || '';
    const mobile = rawMobile || '';

    if (!companyId || !fullName) {
      return jsonError('companyId and customer Name are required', 400);
    }

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await connectToDatabase();

    void checkAndSendBirthdayWishes(companyId);

    // Generate collision-free customerId starting at CUSID0001
    const prefix = 'CUSID';
    const existingCusts = await Customer.find({ companyId }, { customerId: 1 }).lean();
    let maxNum = 0;
    existingCusts.forEach((c) => {
      if (c.customerId) {
        const match = c.customerId.match(/(\d+)$/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
    });

    let nextSeq = Math.max(maxNum + 1, 1);
    let customerId = `${prefix}${String(nextSeq).padStart(4, '0')}`;
    while (await Customer.exists({ companyId, customerId })) {
      nextSeq++;
      customerId = `${prefix}${String(nextSeq).padStart(4, '0')}`;
    }

    const customer = await Customer.create({
      customerId,
      companyId,
      customerType: customerType.toUpperCase() === 'BUSINESS' ? 'BUSINESS' : 'INDIVIDUAL',
      firstName: firstName || '',
      lastName: lastName || '',
      displayName: resolvedDisplayName,
      fullName,
      companyName: companyName || '',
      organizationNumber: organizationNumber || '',
      email,
      mobile,
      altPhone: altPhone || '',
      address: address || '',
      country: country || 'Sweden',
      preferredCurrency: preferredCurrency || 'SEK',
      taxId: taxId || '',
      notes: notes || '',
      dateOfBirth: dateOfBirth || '',
      status: 'ACTIVE',
    });

    if (dateOfBirth) {
      void checkAndSendBirthdayWishes(companyId, true);
    }

    void recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'CREATE_CUSTOMER',
      module: 'CUSTOMERS',
      recordId: customer._id.toString(),
      newValues: { customerId, fullName, email },
    });

    return jsonSuccess(customer, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { _id, id, customerId: lookupCustId, companyId: lookupCompId, ...updateData } = body;
    const customerDocId = _id || id;

    await connectToDatabase();

    let existing = customerDocId ? await Customer.findById(customerDocId) : null;
    if (!existing && lookupCustId) {
      existing = await Customer.findOne({
        ...(lookupCompId ? { companyId: lookupCompId } : {}),
        customerId: lookupCustId,
      }) || await Customer.findOne({ customerId: lookupCustId });
    }

    if (!existing) {
      if (lookupCustId && lookupCompId) {
        if (!hasCompanyAccess(auth, lookupCompId)) {
          return jsonError('Forbidden: No access to company', 403);
        }
        const created = await Customer.create({
          customerId: lookupCustId,
          companyId: lookupCompId,
          customerType: updateData.customerType === 'BUSINESS' ? 'BUSINESS' : 'INDIVIDUAL',
          firstName: updateData.firstName || '',
          lastName: updateData.lastName || '',
          displayName: updateData.displayName || updateData.fullName || lookupCustId,
          fullName: updateData.fullName || updateData.displayName || lookupCustId,
          companyName: updateData.companyName || '',
          organizationNumber: updateData.organizationNumber || '',
          email: updateData.email || '',
          mobile: updateData.mobile || '',
          address: updateData.address || '',
          country: updateData.country || 'Sweden',
          preferredCurrency: updateData.preferredCurrency || 'SEK',
          dateOfBirth: updateData.dateOfBirth || '',
          status: 'ACTIVE',
        });
        return jsonSuccess(created);
      }
      return jsonError('Customer not found', 404);
    }

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    const updated = await Customer.findByIdAndUpdate(existing._id, updateData, { new: true });

    if (updated?.dateOfBirth) {
      void checkAndSendBirthdayWishes(existing.companyId, true);
    }

    if (updated) {
      const nextName = updated.displayName || updated.fullName;
      const syncFields: any = {};
      if (nextName) syncFields.customerName = nextName;
      if (updated.email !== undefined) syncFields.customerEmail = updated.email;
      if (updated.mobile !== undefined) syncFields.customerMobile = updated.mobile;

      if (Object.keys(syncFields).length > 0 && updated.customerId) {
        await Promise.all([
          Quotation.updateMany(
            { companyId: existing.companyId, customerId: updated.customerId },
            { $set: syncFields }
          ),
          Invoice.updateMany(
            { companyId: existing.companyId, customerId: updated.customerId },
            { $set: syncFields }
          ),
          CreditNote.updateMany(
            { companyId: existing.companyId, customerId: updated.customerId },
            { $set: syncFields }
          ),
        ]);
      }
    }

    void recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: existing.companyId,
      action: 'UPDATE_CUSTOMER',
      module: 'CUSTOMERS',
      recordId: customerDocId,
      oldValues: { fullName: existing.fullName, email: existing.email },
      newValues: updateData,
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
    let id = searchParams.get('id') || searchParams.get('_id');

    if (!id) {
      try {
        const body = await req.json();
        id = body?.id || body?._id;
      } catch {
        // body wasn't JSON
      }
    }

    if (!id) return jsonError('Customer ID is required', 400);

    await connectToDatabase();

    const existing = await Customer.findById(id);
    if (!existing) return jsonError('Customer not found', 404);

    if (!hasCompanyAccess(auth, existing.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await Customer.findByIdAndDelete(id);

    void recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: existing.companyId,
      action: 'DELETE_CUSTOMER',
      module: 'CUSTOMERS',
      recordId: id,
      oldValues: {
        customerId: existing.customerId,
        fullName: existing.fullName,
        displayName: existing.displayName,
        email: existing.email,
      },
    });

    return jsonSuccess({ message: 'Customer removed successfully', id });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

