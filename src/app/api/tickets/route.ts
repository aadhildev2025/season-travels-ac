import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { Ticket, Company, FinancialYear } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const financialYearId = searchParams.get('financialYearId');
    const search = searchParams.get('search') || '';

    if (!companyId) return jsonError('companyId is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();

    const query: any = companyId && companyId !== 'ALL' ? { companyId } : {};
    if (financialYearId && financialYearId !== 'ALL') {
      query.financialYearId = financialYearId;
    }

    if (search) {
      query.$or = [
        { ticketNumber: { $regex: search, $options: 'i' } },
        { pnr: { $regex: search, $options: 'i' } },
        { passengerName: { $regex: search, $options: 'i' } },
        { customerId: { $regex: search, $options: 'i' } },
      ];
    }

    const tickets = await Ticket.find(query).sort({ createdAt: -1 }).lean();
    return jsonSuccess(tickets);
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
      financialYearId,
      customerId,
      passengerName,
      passportNumber,
      pnr,
      ticketNumber,
      issueDate,
      travelDate,
      vendorId,
      segments,
      currency,
      exchangeRate = 1,
      vendorCost,
      sellingPrice,
    } = body;

    if (!companyId || !financialYearId || !customerId || !passengerName || !pnr || !ticketNumber || !vendorId || vendorCost === undefined || sellingPrice === undefined) {
      return jsonError('Required ticket parameters missing', 400);
    }

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await connectToDatabase();

    // Check financial year status
    const fy = await FinancialYear.findById(financialYearId);
    if (!fy) return jsonError('Financial Year not found', 404);

    if (fy.status === 'CLOSED' && !['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT'].includes(auth.role)) {
      return jsonError('This financial year is closed. You cannot modify records in a closed year.', 403);
    }

    const company = await Company.findById(companyId);
    const baseCurrency = company?.defaultCurrency || currency;

    // Automatic Profit Calculations
    const numVendorCost = Number(vendorCost);
    const numSellingPrice = Number(sellingPrice);
    const numRate = Number(exchangeRate) || 1;
    const profit = numSellingPrice - numVendorCost;

    const baseVendorCost = numVendorCost * numRate;
    const baseSellingPrice = numSellingPrice * numRate;
    const baseProfit = profit * numRate;

    const ticket = await Ticket.create({
      ticketNumber,
      companyId,
      financialYearId,
      customerId,
      passengerName,
      passportNumber,
      pnr,
      issueDate: issueDate || new Date().toISOString().split('T')[0],
      travelDate: travelDate || new Date().toISOString().split('T')[0],
      vendorId,
      segments: segments || [],
      currency,
      exchangeRate: numRate,
      baseCurrency,
      vendorCost: numVendorCost,
      sellingPrice: numSellingPrice,
      profit,
      baseVendorCost,
      baseSellingPrice,
      baseProfit,
      status: 'ISSUED',
      createdBy: auth.userId,
    });

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'CREATE_TICKET',
      module: 'TICKETING',
      recordId: ticket._id.toString(),
      newValues: { ticketNumber, pnr, sellingPrice, vendorCost, profit },
    });

    return jsonSuccess(ticket, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
