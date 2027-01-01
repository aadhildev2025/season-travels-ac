import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Bill, Vendor, Invoice, Item, Payment, Company } from '@/models';
import { verifyApiAuth, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { buildBillItemsFromInvoice, isGenericBillItems } from '@/lib/bill-items';

export const dynamic = 'force-dynamic';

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

    const idParam = searchParams.get('id') || searchParams.get('_id');
    if (idParam) {
      const single: any = await Bill.findById(idParam).lean();
      if (!single) return jsonError('Bill not found', 404);
      const [vPays, catalogDocs] = await Promise.all([
        Payment.find({ entityType: 'VENDOR', invoiceId: String(single._id) })
          .select('invoiceId amount paymentDate paymentMethod referenceNumber')
          .sort({ paymentDate: 1, createdAt: 1 })
          .lean(),
        Array.isArray(single.items) && single.items.some((it: any) => !it.imageUrl && !it.logoUrl)
          ? Item.find({ companyId: single.companyId }).select('name imageUrl airlineCode').lean()
          : Promise.resolve([]),
      ]);
      if (vPays.length > 0) single.payments = vPays;
      if (Array.isArray(catalogDocs) && catalogDocs.length > 0) {
        const imgMap = new Map<string, string>();
        catalogDocs.forEach((ci: any) => {
          if (ci.name && ci.imageUrl) imgMap.set(ci.name.trim().toUpperCase(), ci.imageUrl);
        });
        single.items = single.items.map((it: any) => {
          if (it.imageUrl || it.logoUrl) return it;
          const k = String(it.itemName || it.airlineName || '').trim().toUpperCase();
          const url = imgMap.get(k);
          return url ? { ...it, imageUrl: url } : it;
        });
      }
      return jsonSuccess(single);
    }

    const bills = await Bill.find(query)
      .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
      .sort({ createdAt: -1 })
      .lean();

    // Hydrate bills from their linked Invoice & Item catalog (for logos, date, passenger name, baggage details)
    const orderNumsToFetch = Array.from(
      new Set(
        bills
          .filter((b: any) => b.orderNumber)
          .map((b: any) => String(b.orderNumber).replace(/-\d+$/, '').trim())
          .filter(Boolean)
      )
    );

    if (orderNumsToFetch.length > 0) {
      const linkedInvoices = await Invoice.find({ invoiceNumber: { $in: orderNumsToFetch } })
        .select('invoiceNumber bookingReference vendorCostItems customerName invoiceDate items.airlineName items.itemName items.airlineCode items.flightNumber items.description items.quantity items.vendorCost')
        .lean();

      const neededNames = new Set<string>();
      linkedInvoices.forEach((inv: any) => {
        (inv.items || []).forEach((ii: any) => {
          const n = (ii.airlineName || ii.itemName || '').trim();
          if (n) neededNames.add(n);
        });
      });
      bills.forEach((b: any) => {
        (b.items || []).forEach((it: any) => {
          const n = (it.itemName || String(it.description || '').split('\n')[0] || '').trim();
          if (n) neededNames.add(n);
        });
      });

      const catalogDocs = neededNames.size > 0
        ? await Item.find({
            ...(companyId && companyId !== 'ALL' ? { companyId } : {}),
            name: { $in: Array.from(neededNames) },
          })
            .select('name airlineCode baggage')
            .lean()
        : [];

      const invoiceMap = new Map<string, any>();
      linkedInvoices.forEach((inv: any) => {
        if (inv.invoiceNumber) invoiceMap.set(inv.invoiceNumber, inv);
      });

      const catalogMap = new Map<string, any>();
      catalogDocs.forEach((ci: any) => {
        if (ci.name) catalogMap.set(ci.name.trim().toUpperCase(), ci);
      });

      const billCountByBase = new Map<string, number>();
      bills.forEach((b: any) => {
        if (!b.orderNumber) return;
        const baseOrder = String(b.orderNumber).replace(/-\d+$/, '').trim();
        if (baseOrder) billCountByBase.set(baseOrder, (billCountByBase.get(baseOrder) || 0) + 1);
      });

      bills.forEach((b: any) => {
        if (!b.orderNumber) return;
        const rawOrder = String(b.orderNumber).trim();
        const baseOrder = rawOrder.replace(/-\d+$/, '').trim();
        const inv = invoiceMap.get(baseOrder);
        if (!inv) return;
        const invRef = String(inv.bookingReference || '').trim();
        const splitParts = invRef.split('-').map((s) => s.trim()).filter(Boolean);
        const splitMatch = rawOrder.match(/-(\d+)$/);
        const isSplitGroup = (billCountByBase.get(baseOrder) || 0) > 1 || Boolean(splitMatch);
        if (isSplitGroup && splitParts.length > 1) {
          const seqIdx = splitMatch ? parseInt(splitMatch[1], 10) : 0;
          b.bookingReference = splitParts[seqIdx] || splitParts[splitParts.length - 1] || invRef;
        } else if (!b.bookingReference || b.bookingReference === '-') {
          b.bookingReference = invRef;
        }

        if (isGenericBillItems(b.items)) {
          const vcItems = Array.isArray(inv.vendorCostItems)
            ? inv.vendorCostItems.filter((vc: any) => !b.vendorId || String(vc.vendorId) === String(b.vendorId))
            : [];
          b.items = buildBillItemsFromInvoice(inv, vcItems, Number(b.totalAmount) || 0, catalogMap);
        } else if (Array.isArray(b.items) && Array.isArray(inv.items)) {
          b.items = b.items.map((it: any, idx: number) => {
            const firstLine = (it.itemName || String(it.description || '').split('\n')[0] || '').trim().toUpperCase();
            const matchedInvItem =
              inv.items.find((ii: any) => (ii.airlineName || '').trim().toUpperCase() === firstLine) ||
              inv.items[idx];
            const catalogItem = catalogMap.get(firstLine);
            const hasExistingDesc = Boolean(it.description && String(it.description).trim() && !String(it.description).trim().startsWith('Vendor / Ticket Cost'));
            if (hasExistingDesc) {
              return {
                ...it,
                itemName: it.itemName || firstLine,
                airlineName: it.airlineName || matchedInvItem?.airlineName || firstLine,
                airlineCode: it.airlineCode || matchedInvItem?.airlineCode || catalogItem?.airlineCode || '',
                imageUrl: it.imageUrl || matchedInvItem?.imageUrl || catalogItem?.imageUrl || '',
              };
            }
            if (!matchedInvItem) {
              return catalogItem && !it.imageUrl ? { ...it, imageUrl: catalogItem.imageUrl || '' } : it;
            }
            const amount = Number(it.total) || Number(matchedInvItem.vendorCost) || 0;
            const formatted = buildBillItemsFromInvoice(
              { ...inv, items: [matchedInvItem] },
              [],
              amount,
              catalogMap
            )[0];
            return {
              ...formatted,
              quantity: it.quantity || formatted.quantity,
              unitPrice: it.unitPrice ?? formatted.unitPrice,
              total: it.total ?? formatted.total,
            };
          });
        }
      });
    }

    const billIds = bills.map((b: any) => String(b._id));
    const vendorPaymentsList = billIds.length > 0
      ? await Payment.find({ invoiceId: { $in: billIds }, entityType: 'VENDOR' })
          .sort({ paymentDate: 1, createdAt: 1 })
          .lean()
      : [];
    const billPaymentsMap = new Map<string, any[]>();
    vendorPaymentsList.forEach((p: any) => {
      const key = String(p.invoiceId);
      const list = billPaymentsMap.get(key) || [];
      list.push(p);
      billPaymentsMap.set(key, list);
    });

    const parseOrderSortKey = (b: any) => {
      const raw = String(b.orderNumber || b.billNumber || '').trim().toUpperCase();
      const m = raw.match(/(\d+)(?:-(\d+))?$/);
      return {
        base: m ? parseInt(m[1], 10) : 0,
        sub: m && m[2] ? parseInt(m[2], 10) : 0,
        raw,
      };
    };

    const normalizedBills = bills
      .map((b: any) => ({
        ...b,
        billNumber: String(b.billNumber || '').replace(/-/g, ''),
        ...(b.orderNumber ? { orderNumber: String(b.orderNumber).replace(/^([A-Z]+)-(\d+)/i, '$1$2') } : {}),
        payments: billPaymentsMap.get(String(b._id)) || [],
      }))
      .sort((a: any, b: any) => {
        const ka = parseOrderSortKey(a);
        const kb = parseOrderSortKey(b);
        if (kb.base !== ka.base) return kb.base - ka.base;
        if (ka.sub !== kb.sub) return ka.sub - kb.sub;
        return kb.raw.localeCompare(ka.raw);
      });
    return jsonSuccess(normalizedBills);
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

    const cleanItems = (Array.isArray(items) ? items : []).map((it: any) => {
      const rawImg = String(it?.imageUrl || it?.logoUrl || '');
      const safeImg = rawImg.startsWith('data:') && rawImg.length > 8192 ? '' : rawImg;
      return { ...it, imageUrl: safeImg, logoUrl: safeImg };
    });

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
      items: cleanItems,
      subtotal: Number(subtotal) || 0,
      taxAmount: Number(taxAmount) || 0,
      totalAmount: Number(totalAmount) || 0,
      paidAmount: Number(paidAmount) || 0,
      status: status || 'OPEN',
      notes: notes?.trim() || '',
    });

    try {
      void recordAuditLog({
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
    const { _id, recordPayment, paymentAmount, paymentDate, paymentMethod, referenceNumber, notes: payNotes, ...updateData } = body;

    if (!_id) return jsonError('Bill ID (_id) is required', 400);

    await connectToDatabase();

    if (recordPayment) {
      const bill = await Bill.findById(_id);
      if (!bill) return jsonError('Bill not found', 404);
      const amt = Number(paymentAmount) || 0;
      if (amt <= 0) return jsonError('Payment amount must be greater than 0', 400);

      const totalAmt = Number(bill.totalAmount) || 0;
      const prevPaid = bill.status === 'PAID' ? totalAmt : (Number(bill.paidAmount) || 0);
      const nextPaid = Math.min(totalAmt, prevPaid + amt);
      const nextStatus = nextPaid >= totalAmt ? 'PAID' : 'OPEN';

      const [updated, billCompany] = await Promise.all([
        Bill.findByIdAndUpdate(_id, { $set: { paidAmount: nextPaid, status: nextStatus } }, { new: true })
          .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
          .lean(),
        bill.currency ? Promise.resolve(null) : Company.findById(bill.companyId).select('defaultCurrency').lean(),
      ]);

      // Record vendor payment entry in branch currency
      const payCurrency = bill.currency || (billCompany as any)?.defaultCurrency || 'SEK';
      const payNum = `VPAY-${Date.now().toString().slice(-6)}`;
      const baseInvNum = bill.orderNumber ? String(bill.orderNumber).replace(/-\d+$/, '') : '';
      const [createdPayment] = await Promise.all([
        Payment.create({
          companyId: bill.companyId,
          financialYearId: bill.financialYearId || 'DEFAULT',
          paymentNumber: payNum,
          entityType: 'VENDOR',
          entityId: bill.vendorId || '',
          entityName: bill.vendorName || 'Vendor',
          invoiceId: bill._id.toString(),
          paymentDate: paymentDate || new Date().toISOString().split('T')[0],
          amount: amt,
          currency: payCurrency,
          exchangeRate: 1,
          baseCurrency: payCurrency,
          baseAmount: amt,
          paymentMethod: paymentMethod || 'TRUSTLY_PAYMENT',
          referenceNumber: referenceNumber || '',
          notes: payNotes || `Vendor payment for Bill ${bill.billNumber}`,
          createdBy: auth.userId,
        }),
        nextStatus === 'PAID' && bill.orderNumber
          ? Invoice.updateMany(
              { companyId: bill.companyId, invoiceNumber: { $in: [bill.orderNumber, baseInvNum] } },
              { $set: { vendorCostPaid: true } }
            ).exec()
          : Promise.resolve(),
      ]);

      const billPayments = await Payment.find({
        invoiceId: bill._id.toString(),
        entityType: 'VENDOR',
      })
        .sort({ paymentDate: 1, createdAt: 1 })
        .lean();

      return jsonSuccess({ ...(updated as any), payments: billPayments.length > 0 ? billPayments : [createdPayment] });
    }

    if (payNotes !== undefined) {
      updateData.notes = String(payNotes).trim();
    }

    if (Array.isArray(updateData.items)) {
      updateData.items = updateData.items.map((it: any) => {
        const rawImg = String(it?.imageUrl || it?.logoUrl || '');
        const safeImg = rawImg.startsWith('data:') && rawImg.length > 8192 ? '' : rawImg;
        return { ...it, imageUrl: safeImg, logoUrl: safeImg };
      });
    }
    const updated = await Bill.findByIdAndUpdate(_id, updateData, { new: true })
      .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
      .lean();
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
    if (auth.role !== 'SUPER_ADMIN') {
      return jsonError('Forbidden: Only Super Admin can delete vendor bills', 403);
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return jsonError('Bill ID is required', 400);

    await connectToDatabase();
    const deleted: any = await Bill.findByIdAndDelete(id)
      .select('companyId orderNumber vendorId items.itemName')
      .lean();
    if (!deleted) return jsonError('Bill not found', 404);

    const baseInvNum = deleted.orderNumber ? String(deleted.orderNumber).replace(/-\d+$/, '').trim() : '';
    const hyphenInvNum = baseInvNum.replace(/^([A-Z]+)(\d+)$/i, '$1-$2');
    const noHyphenInvNum = baseInvNum.replace(/-/g, '');

    const [, linkedInv]: [any, any] = await Promise.all([
      Payment.deleteMany({
        companyId: deleted.companyId,
        entityType: 'VENDOR',
        invoiceId: deleted._id.toString(),
      }),
      deleted.orderNumber
        ? Invoice.findOne({
            companyId: deleted.companyId,
            invoiceNumber: { $in: [deleted.orderNumber, baseInvNum, hyphenInvNum, noHyphenInvNum] },
          })
            .select('_id vendorCostItems items.airlineName items.itemName')
            .lean()
        : Promise.resolve(null),
    ]);

    // Revert vendor paid status on linked invoice when its bill is deleted (undo entry)
    if (linkedInv) {
      const existingItems: any[] = Array.isArray(linkedInv.vendorCostItems)
        ? linkedInv.vendorCostItems
        : [];
      const deletedItemNames = new Set(
        (Array.isArray(deleted.items) ? deleted.items : [])
          .map((it: any) => String(it.itemName || '').trim().toUpperCase())
          .filter((n: string) => n && !n.startsWith('VENDOR / TICKET COST'))
      );
      const remainingVendorItems = existingItems.filter((vi: any) => {
        const sameVendor = String(vi.vendorId || '') === String(deleted.vendorId || '');
        const sameItem = deletedItemNames.size === 0 || deletedItemNames.has(String(vi.itemName || '').trim().toUpperCase());
        return !(sameVendor && sameItem);
      });
      const nextTotalCost = remainingVendorItems.reduce((sum: number, vi: any) => sum + (Number(vi.amount) || 0), 0);
      const totalInvItems = Array.isArray(linkedInv.items) ? linkedInv.items.length : 0;
      const nextPaid = remainingVendorItems.length > 0 && totalInvItems > 0 && remainingVendorItems.length >= totalInvItems;

      await Invoice.findByIdAndUpdate(linkedInv._id, {
        $set: {
          vendorCostItems: remainingVendorItems,
          vendorCostAmount: nextTotalCost,
          vendorCostPaid: nextPaid,
        },
      });
    }

    return jsonSuccess({ message: 'Bill deleted successfully' });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
