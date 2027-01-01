import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import {
  Invoice,
  Payment,
  CreditNote,
  RefundNote,
  Ticket,
  Expense,
  Quotation,
  Customer,
  Vendor,
  Item,
  Company,
  User,
  Bill
} from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { checkAndSendBirthdayWishes } from '@/lib/birthday';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get('companyId');
    const financialYearId = searchParams.get('financialYearId');
    const reportType = searchParams.get('type') || 'dashboard';
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    if (!companyId) return jsonError('companyId parameter is required', 400);

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to requested company', 403);
    }

    await connectToDatabase();

    const company = await Company.findById(companyId);
    const baseCurrency = company?.defaultCurrency || 'SEK';

    const baseFilter: any = { companyId };
    if (financialYearId && financialYearId !== 'ALL') {
      baseFilter.financialYearId = financialYearId;
    }

    // 1. DASHBOARD OVERVIEW REPORT
    if (reportType === 'dashboard' || reportType === 'overview') {
      void checkAndSendBirthdayWishes(companyId);
      const todayStr = new Date().toISOString().split('T')[0];
      const monthStartStr = `${todayStr.slice(0, 7)}-01`;

      const [
        invoices,
        payments,
        creditNotes,
        refundNotes,
        tickets,
        expenses,
        bills,
        quotations,
        customersCount,
        vendorsCount
      ] = await Promise.all([
        Invoice.find({ ...baseFilter, paymentStatus: { $ne: 'CANCELLED' } })
          .select('invoiceNumber invoiceDate totalAmount baseTotalAmount vendorCostTotal profitTotal outstandingAmount baseOutstandingAmount paidAmount basePaidAmount currency exchangeRate paymentStatus items.airlineName items.itemName items.title items.airlineCode items.quantity items.total items.unitPrice items.rate')
          .lean(),
        Payment.find({ ...baseFilter }).select('amount baseAmount baseCurrency entityType currency exchangeRate paymentDate').lean(),
        CreditNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } })
          .select('amount usedAmount refundedAmount status refundDate issueDate currency exchangeRate')
          .lean(),
        RefundNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } })
          .select('refundDate refundAmount refundFee netRefundAmount')
          .lean(),
        Ticket.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }).select('vendorCost').lean(),
        Expense.find({ ...baseFilter }).select('amount category expenseDate').lean(),
        Bill.find({ companyId, status: { $ne: 'VOID' } }).select('totalAmount paidAmount billDate vendorName status').lean(),
        Quotation.find({ ...baseFilter }).select('status quotationDate').lean(),
        (async () => {
          const invoicedCustIds = await Invoice.distinct('customerId', {
            companyId,
            paymentStatus: { $ne: 'CANCELLED' },
          });
          const cleanIds = invoicedCustIds.filter(Boolean).map((id: any) => String(id));
          if (cleanIds.length === 0) return 0;
          const objectIds = cleanIds.filter((id: string) => /^[a-f0-9]{24}$/i.test(id));
          return Customer.countDocuments({
            companyId,
            status: { $ne: 'INACTIVE' },
            $and: [
              {
                $or: [
                  { customerId: { $in: cleanIds } },
                  ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : []),
                ],
              },
              {
                $or: [
                  { customerType: 'BUSINESS' },
                  { lastName: { $exists: true, $type: 'string', $regex: /\S/ } },
                  { fullName: { $regex: /\S+\s+\S+/ } },
                  { displayName: { $regex: /\S+\s+\S+/ } },
                ],
              },
            ],
          });
        })(),
        Vendor.countDocuments({ companyId }),
      ]);

      const todayInvoices = invoices.filter(i => i.invoiceDate === todayStr);
      const monthInvoices = invoices.filter(i => i.invoiceDate >= monthStartStr);

      const cnRefundInBase = (cn: any) => {
        const refAmt =
          Number(cn.refundedAmount) ||
          (cn.status === 'REFUNDED' ? Math.max(0, (Number(cn.amount) || 0) - (Number(cn.usedAmount) || 0)) : 0);
        if (!refAmt) return 0;
        if (cn.currency === baseCurrency) return refAmt;
        return Math.round(refAmt * (Number(cn.exchangeRate) || 1) * 100) / 100;
      };

      const todayRefunds =
        refundNotes
          .filter((r: any) => r.refundDate === todayStr)
          .reduce((acc, r: any) => acc + (Number(r.netRefundAmount ?? r.refundAmount) || 0), 0) +
        creditNotes
          .filter((cn: any) => (cn.refundDate || cn.issueDate) === todayStr)
          .reduce((acc, cn: any) => acc + cnRefundInBase(cn), 0);
      const monthRefunds =
        refundNotes
          .filter((r: any) => (r.refundDate || '') >= monthStartStr)
          .reduce((acc, r: any) => acc + (Number(r.netRefundAmount ?? r.refundAmount) || 0), 0) +
        creditNotes
          .filter((cn: any) => (cn.refundDate || cn.issueDate || '') >= monthStartStr)
          .reduce((acc, cn: any) => acc + cnRefundInBase(cn), 0);
      const totalRefunds =
        refundNotes.reduce(
          (acc, r: any) => acc + (Number(r.netRefundAmount ?? r.refundAmount) || 0),
          0
        ) +
        creditNotes.reduce((acc, cn: any) => acc + cnRefundInBase(cn), 0);

      const invInBase = (i: any, field: 'totalAmount' | 'outstandingAmount' | 'paidAmount') => {
        if (!i) return 0;
        if (i.currency === baseCurrency) return Number(i[field] || 0);
        const rate = Number(i.exchangeRate) || 1;
        if (rate !== 1) {
          return Math.round(Number(i[field] || 0) * rate * 100) / 100;
        }
        const baseField = field === 'totalAmount' ? 'baseTotalAmount' : field === 'outstandingAmount' ? 'baseOutstandingAmount' : 'basePaidAmount';
        if (Number(i[baseField]) > 0) return Number(i[baseField]);
        return Number(i[field] || 0);
      };
      const payInBase = (p: any) => {
        if (!p) return 0;
        if (p.currency === baseCurrency) return Number(p.amount || 0);
        if (Number(p.baseAmount) > 0 && (!p.baseCurrency || p.baseCurrency === baseCurrency)) return Number(p.baseAmount);
        return Math.round(Number(p.amount || 0) * (Number(p.exchangeRate) || 1) * 100) / 100;
      };

      const todaySales = Math.max(0, todayInvoices.reduce((acc, i) => acc + invInBase(i, 'totalAmount'), 0) - todayRefunds);
      const monthlySales = Math.max(0, monthInvoices.reduce((acc, i) => acc + invInBase(i, 'totalAmount'), 0) - monthRefunds);
      const yearlySales = Math.max(0, invoices.reduce((acc, i) => acc + invInBase(i, 'totalAmount'), 0) - totalRefunds);

      const totalRevenue = Math.max(0, invoices.reduce((acc, i) => acc + invInBase(i, 'totalAmount'), 0) - totalRefunds);
      const totalVendorCost = invoices.reduce((acc, i) => acc + i.vendorCostTotal, 0);
      const totalVendorBills = bills.reduce(
        (acc, b: any) => acc + (Number(b.totalAmount) || 0),
        0
      );
      const grossProfit = Math.max(0, totalRevenue - totalVendorBills);
      const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0) + totalVendorBills;
      const netProfit = Math.max(0, totalRevenue - totalExpenses);

      const unpaidInvoices = invoices.filter((i: any) => Number(i.outstandingAmount || 0) > 0);
      const unpaidCurrencies = Array.from(new Set(unpaidInvoices.map((i: any) => i.currency).filter(Boolean)));
      const singleUnconvertedCurrency =
        unpaidCurrencies.length === 1 &&
        unpaidCurrencies[0] !== baseCurrency &&
        unpaidInvoices.every((i: any) => !i.exchangeRate || Number(i.exchangeRate) === 1)
          ? unpaidCurrencies[0]
          : null;

      const customerOutstandingCurrency = singleUnconvertedCurrency || baseCurrency;
      const customerOutstanding = singleUnconvertedCurrency
        ? unpaidInvoices.reduce((acc, i) => acc + (Number(i.outstandingAmount) || 0), 0)
        : invoices.reduce((acc, i) => acc + invInBase(i, 'outstandingAmount'), 0);

      const ticketSalesCost = tickets.reduce((acc, t) => acc + t.vendorCost, 0);
      const vendorPayments = payments.filter(p => p.entityType === 'VENDOR').reduce((acc, p) => acc + p.amount, 0);
      const vendorOutstanding = Math.max(0, ticketSalesCost - vendorPayments);

      const pendingQuotations = quotations.filter(q => ['DRAFT', 'SENT'].includes(q.status)).length;
      const todayQuotationsCount = quotations.filter((q: any) => String(q.quotationDate || '').slice(0, 10) === todayStr).length;
      const recentInvoices = invoices.slice(-5).reverse();
      const recentQuotations = quotations.slice(-5).reverse();
      const recentPayments = payments.slice(-5).reverse();

      // Compute Top Selling Tickets across all invoices
      const ticketMap = new Map<string, { label: string; count: number; amount: number }>();
      const nonAirlineWords = new Set(['TO', 'IN', 'ON', 'AT', 'BY', 'OF', 'OR', 'NO', 'ID', 'KG', 'AD', 'CH']);
      invoices.forEach((inv: any) => {
        let lastAirline = '';
        const invItems = Array.isArray(inv.items) ? inv.items : [];
        invItems.forEach((it: any) => {
          const qty = Number(it.quantity) || 1;
          const lineAmt = Number(it.total ?? it.unitPrice ?? it.rate ?? 0) * (it.total !== undefined ? 1 : qty);
          const rawTitle = String(
            it.airlineName ||
              it.itemName ||
              it.title ||
              (it.passengerName && it.passengerName !== 'Passenger' ? it.passengerName : '') ||
              it.description ||
              ''
          ).trim();
          const explicitCode = String(it.airlineCode || '').trim().toUpperCase();
          const firstToken = rawTitle.split(/\s+/)[0]?.toUpperCase() || '';
          const hasCodeInTitle = /^[A-Z]{2}$/.test(firstToken) && !nonAirlineWords.has(firstToken);
          const detectedCode =
            explicitCode && /^[A-Z0-9]{2}$/.test(explicitCode)
              ? explicitCode
              : hasCodeInTitle
              ? firstToken
              : '';

          let key = '';
          if (detectedCode) {
            lastAirline = detectedCode;
            key = detectedCode;
          } else if (
            lastAirline &&
            /^(child|infant|infad|inf|chd|adult|adl|pax|passenger|baggage)/i.test(rawTitle)
          ) {
            key = lastAirline;
          } else if (lastAirline && !rawTitle) {
            key = lastAirline;
          } else {
            key = rawTitle ? rawTitle.split('\n')[0].slice(0, 24).toUpperCase() : 'ITEM';
          }

          const existing = ticketMap.get(key);
          if (existing) {
            existing.count += qty;
            existing.amount += lineAmt;
          } else {
            ticketMap.set(key, { label: key, count: qty, amount: lineAmt });
          }
        });
      });
      const topSellingTickets = Array.from(ticketMap.values()).sort((a, b) => b.count - a.count);

      // Build last-6-months revenue line chart data
      const monthlyChartData: { month: string; revenue: number; profit: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setDate(1);
        d.setMonth(d.getMonth() - i);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const prefix = `${yyyy}-${mm}`;
        const label = d.toLocaleString('default', { month: 'short', year: '2-digit' });
        const monthRefundsAmt =
          refundNotes
            .filter((r: any) => r.refundDate?.startsWith(prefix))
            .reduce((acc, r: any) => acc + (Number(r.netRefundAmount ?? r.refundAmount) || 0), 0) +
          creditNotes
            .filter((cn: any) => (cn.refundDate || cn.issueDate || '').startsWith(prefix))
            .reduce((acc, cn: any) => acc + cnRefundInBase(cn), 0);
        const monthRevenue = Math.max(
          0,
          invoices
            .filter(inv => inv.invoiceDate?.startsWith(prefix))
            .reduce((acc, inv) => acc + invInBase(inv, 'totalAmount'), 0) - monthRefundsAmt
        );
        const monthProfit = Math.max(
          0,
          invoices
            .filter(inv => inv.invoiceDate?.startsWith(prefix))
            .reduce((acc, inv) => acc + inv.profitTotal, 0) - monthRefundsAmt
        );
        monthlyChartData.push({ month: label, revenue: monthRevenue, profit: monthProfit });
      }

      const analytics = {
        accrualIncome: [
          ...invoices.map((inv: any) => ({ date: inv.invoiceDate || '', amount: invInBase(inv, 'totalAmount') })),
          ...refundNotes.map((r: any) => ({
            date: r.refundDate || '',
            amount: -(Number(r.netRefundAmount ?? r.refundAmount) || 0),
          })),
          ...creditNotes
            .filter((cn: any) => cnRefundInBase(cn) > 0)
            .map((cn: any) => ({
              date: cn.refundDate || cn.issueDate || '',
              amount: -cnRefundInBase(cn),
            })),
        ],
        cashIncome: [
          ...payments
            .filter((p: any) => p.entityType === 'CUSTOMER')
            .map((p: any) => ({ date: p.paymentDate || '', amount: payInBase(p) })),
          ...refundNotes.map((r: any) => ({
            date: r.refundDate || '',
            amount: -(Number(r.netRefundAmount ?? r.refundAmount) || 0),
          })),
          ...creditNotes
            .filter((cn: any) => cnRefundInBase(cn) > 0)
            .map((cn: any) => ({
              date: cn.refundDate || cn.issueDate || '',
              amount: -cnRefundInBase(cn),
            })),
        ],
        accrualExpenses: [
          ...expenses.map((e: any) => ({
            date: e.expenseDate || '',
            amount: Number(e.amount) || 0,
            category: e.category || 'General Expense',
          })),
          ...bills.map((b: any) => ({
            date: b.billDate || '',
            amount: Number(b.totalAmount) || 0,
            category: (b.vendorName || 'Vendor Bill').toUpperCase(),
          })),
        ],
        cashExpenses: [
          ...expenses.map((e: any) => ({
            date: e.expenseDate || '',
            amount: Number(e.amount) || 0,
            category: e.category || 'General Expense',
          })),
          ...bills
            .filter((b: any) => b.status === 'PAID' || Number(b.paidAmount) > 0)
            .map((b: any) => ({
              date: b.billDate || '',
              amount: b.status === 'PAID' ? Number(b.totalAmount) || 0 : Number(b.paidAmount) || 0,
              category: (b.vendorName || 'Vendor Bill').toUpperCase(),
            })),
        ],
      };

      return jsonSuccess({
        currency: baseCurrency,
        todaySales,
        monthlySales,
        yearlySales,
        totalRevenue,
        grossProfit,
        totalExpenses,
        netProfit,
        customerOutstanding,
        customerOutstandingCurrency,
        vendorOutstanding,
        ticketsSold: tickets.length,
        pendingQuotations,
        todayQuotationsCount,
        customersCount,
        vendorsCount,
        refundsCount: refundNotes.length,
        creditNotesCount: creditNotes.length,
        recentInvoices,
        recentQuotations,
        recentPayments,
        topSellingTickets,
        monthlyChartData,
        analytics,
      });
    }

    // 2. PROFIT & LOSS REPORT (Section 37)
    const inDateRange = (rawDate: any) => {
      if (!startDate && !endDate) return true;
      const d = String(rawDate || '').slice(0, 10);
      if (!d) return true;
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    };

    const invBaseAmt = (inv: any, field: 'totalAmount' | 'paidAmount' | 'outstandingAmount' | 'taxAmount' = 'totalAmount') => {
      if (field === 'totalAmount' && Number(inv.baseTotalAmount) > 0) return Number(inv.baseTotalAmount);
      if (field === 'paidAmount' && Number(inv.basePaidAmount) > 0) return Number(inv.basePaidAmount);
      if (field === 'outstandingAmount' && Number(inv.baseOutstandingAmount) > 0) return Number(inv.baseOutstandingAmount);
      const raw = Number(inv[field]) || 0;
      const rate = Number(inv.exchangeRate) || 1;
      return inv.currency && inv.currency !== baseCurrency ? raw * rate : raw;
    };

    if (reportType === 'pnl') {
      const [allInvoices, allRefundNotes, allCreditNotes, allExpenses, allBills] = await Promise.all([
        Invoice.find({ ...baseFilter, paymentStatus: { $ne: 'CANCELLED' } })
          .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
          .lean(),
        RefundNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }).lean(),
        CreditNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }).lean(),
        Expense.find({ ...baseFilter }).lean(),
        Bill.find({ companyId, status: { $ne: 'VOID' } })
          .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
          .lean(),
      ]);

      const invoices = allInvoices.filter((i: any) => inDateRange(i.invoiceDate || i.createdAt));
      const refundNotes = allRefundNotes.filter((r: any) => inDateRange(r.refundDate || r.createdAt));
      const creditNotes = allCreditNotes.filter((c: any) => inDateRange(c.refundDate || c.issueDate || c.createdAt));
      const expenses = allExpenses.filter((e: any) => inDateRange(e.expenseDate || e.date || e.createdAt));
      const bills = allBills.filter((b: any) => inDateRange(b.billDate || b.createdAt));

      // Categorize Income into AIR TICKETS, HOTELS, REFUND, VISA
      const airTicketEntries: any[] = [];
      const hotelEntries: any[] = [];
      const visaEntries: any[] = [];
      const refundIncomeEntries: any[] = [];

      let airTicketsTotal = 0;
      let hotelsTotal = 0;
      let visaTotal = 0;
      let refundIncomeTotal = 0;

      invoices.forEach((inv: any) => {
        const items = Array.isArray(inv.items) ? inv.items : [];
        const rateConv = inv.currency && inv.currency !== baseCurrency ? Number(inv.exchangeRate) || 1 : 1;
        let invAirAmt = 0;
        let hasSplitItems = false;

        items.forEach((it: any) => {
          const title = String(it.airlineName || it.itemName || it.title || it.description || '').trim();
          const lineAmt = (Number(it.total ?? (Number(it.unitPrice ?? it.rate ?? 0) * (Number(it.quantity) || 1))) || 0) * rateConv;

          if (/\bhotel\b/i.test(title)) {
            hasSplitItems = true;
            hotelsTotal += lineAmt;
            hotelEntries.push({
              _id: `${inv._id}-hotel-${hotelEntries.length}`,
              refNumber: String(inv.invoiceNumber || '').replace(/-/g, ''),
              date: inv.invoiceDate || '',
              customerName: inv.customerName || inv.customerId || 'Customer',
              bookingReference: inv.bookingReference || '-',
              description: title || 'Hotel',
              status: inv.paymentStatus || 'UNPAID',
              amount: lineAmt,
              totalAmount: Number(inv.totalAmount) || 0,
              paidAmount: Number(inv.paidAmount) || 0,
              outstandingAmount: Number(inv.outstandingAmount) || 0,
              currency: inv.currency || baseCurrency,
              rawAmount: Number(it.total) || 0,
              items: [it],
            });
          } else if (/\bvisa\b/i.test(title)) {
            hasSplitItems = true;
            visaTotal += lineAmt;
            visaEntries.push({
              _id: `${inv._id}-visa-${visaEntries.length}`,
              refNumber: String(inv.invoiceNumber || '').replace(/-/g, ''),
              date: inv.invoiceDate || '',
              customerName: inv.customerName || inv.customerId || 'Customer',
              bookingReference: inv.bookingReference || '-',
              description: title || 'Visa',
              status: inv.paymentStatus || 'UNPAID',
              amount: lineAmt,
              totalAmount: Number(inv.totalAmount) || 0,
              paidAmount: Number(inv.paidAmount) || 0,
              outstandingAmount: Number(inv.outstandingAmount) || 0,
              currency: inv.currency || baseCurrency,
              rawAmount: Number(it.total) || 0,
              items: [it],
            });
          } else if (/\brefund\b/i.test(title)) {
            hasSplitItems = true;
            refundIncomeTotal += lineAmt;
            refundIncomeEntries.push({
              _id: `${inv._id}-refund-${refundIncomeEntries.length}`,
              refNumber: String(inv.invoiceNumber || '').replace(/-/g, ''),
              date: inv.invoiceDate || '',
              customerName: inv.customerName || inv.customerId || 'Customer',
              bookingReference: inv.bookingReference || '-',
              description: title || 'Refund',
              status: inv.paymentStatus || 'UNPAID',
              amount: lineAmt,
              totalAmount: Number(inv.totalAmount) || 0,
              paidAmount: Number(inv.paidAmount) || 0,
              outstandingAmount: Number(inv.outstandingAmount) || 0,
              currency: inv.currency || baseCurrency,
              rawAmount: Number(it.total) || 0,
              items: [it],
            });
          } else {
            invAirAmt += lineAmt;
          }
        });

        const airAmountForInv = hasSplitItems ? invAirAmt : invBaseAmt(inv, 'totalAmount');
        if (!hasSplitItems || invAirAmt > 0) {
          airTicketsTotal += airAmountForInv;
          airTicketEntries.push({
            _id: String(inv._id),
            refNumber: String(inv.invoiceNumber || '').replace(/-/g, ''),
            date: inv.invoiceDate || '',
            customerName: inv.customerName || inv.customerId || 'Customer',
            bookingReference: inv.bookingReference || '-',
            description: items.map((x: any) => x.airlineName || x.itemName || 'Air Ticket').join(', ') || 'Air Ticket',
            status: inv.paymentStatus || 'UNPAID',
            amount: airAmountForInv,
            totalAmount: Number(inv.totalAmount) || 0,
            paidAmount: Number(inv.paidAmount) || 0,
            outstandingAmount: Number(inv.outstandingAmount) || 0,
            currency: inv.currency || baseCurrency,
            rawAmount: Number(inv.totalAmount) || 0,
            items,
          });
        }
      });

      refundNotes.forEach((rn: any) => {
        const fee = Number(rn.refundFee) || 0;
        if (fee > 0) {
          refundIncomeTotal += fee;
          refundIncomeEntries.push({
            _id: String(rn._id),
            refNumber: String(rn.refundNumber || '').replace(/-/g, ''),
            date: rn.refundDate || '',
            customerName: rn.customerName || rn.customerId || 'Customer',
            bookingReference: rn.bookingReference || '-',
            description: 'Refund Service Fee',
            status: rn.status || 'COMPLETED',
            amount: fee,
            currency: baseCurrency,
            rawAmount: fee,
          });
        }
      });

      const incomeCategories = [
        { key: 'AIR_TICKETS', label: 'AIR TICKETS', amount: airTicketsTotal, count: airTicketEntries.length, entries: airTicketEntries },
        { key: 'HOTELS', label: 'HOTELS', amount: hotelsTotal, count: hotelEntries.length, entries: hotelEntries },
        { key: 'REFUND', label: 'REFUND', amount: refundIncomeTotal, count: refundIncomeEntries.length, entries: refundIncomeEntries },
        { key: 'VISA', label: 'VISA', amount: visaTotal, count: visaEntries.length, entries: visaEntries },
      ];

      const ticketSalesRevenue = airTicketsTotal;
      const serviceFeesRevenue = hotelsTotal + refundIncomeTotal + visaTotal;
      const totalRevenue = ticketSalesRevenue + serviceFeesRevenue;

      const vendorTicketCost = 0;
      const refundCosts =
        refundNotes.reduce((acc, r: any) => acc + (Number(r.netRefundAmount ?? r.refundAmount) || 0), 0) +
        creditNotes.reduce((acc, cn: any) => {
          const refAmt =
            Number(cn.refundedAmount) ||
            (cn.status === 'REFUNDED' ? Math.max(0, (Number(cn.amount) || 0) - (Number(cn.usedAmount) || 0)) : 0);
          return acc + refAmt * (Number(cn.exchangeRate) || 1);
        }, 0);
      const totalDirectCosts = refundCosts;

      const grossProfit = totalRevenue - totalDirectCosts;

      const categoryExpenses: Record<string, number> = {};
      const vendorDetailsMap = new Map<
        string,
        {
          vendorName: string;
          vendorId: string;
          totalAmount: number;
          paidAmount: number;
          billCount: number;
          bills: any[];
        }
      >();
      let totalExpenses = 0;

      expenses.forEach((e: any) => {
        const cat = e.category || 'Operating Expense';
        const amt = Number(e.amount) || 0;
        categoryExpenses[cat] = (categoryExpenses[cat] || 0) + amt;
        totalExpenses += amt;
      });

      const invPnrMap = new Map<string, string>();
      allInvoices.forEach((inv: any) => {
        const num = String(inv.invoiceNumber || '').replace(/-/g, '').trim().toUpperCase();
        const ref = String(inv.bookingReference || inv.pnr || '').trim();
        if (num && ref && ref !== 'HOLD') invPnrMap.set(num, ref);
      });
      const pnlBillCountByBase = new Map<string, number>();
      bills.forEach((b: any) => {
        const rawOrder = String(b.orderNumber || '').trim().toUpperCase();
        const base = rawOrder.replace(/-\d+$/, '').replace(/-/g, '');
        if (base) pnlBillCountByBase.set(base, (pnlBillCountByBase.get(base) || 0) + 1);
      });
      const resolvePnlBillPnr = (b: any) => {
        const rawOrder = String(b.orderNumber || '').trim().toUpperCase();
        const rawBill = String(b.billNumber || '').trim().toUpperCase().replace(/^BILL-?/, '');
        const candidate = rawOrder || rawBill;
        const splitMatch = candidate.match(/^([A-Z]+-?\d+)-(\d+)$/);
        const baseOrder = (splitMatch ? splitMatch[1] : candidate).replace(/-/g, '');
        const invRef = invPnrMap.get(baseOrder) || invPnrMap.get(candidate.replace(/-/g, '')) || '';
        const direct = String(b.bookingReference || b.pnr || '').trim();
        const sourceRef = invRef || (direct && direct !== '-' ? direct : '');
        if (!sourceRef) return '';
        const parts = sourceRef.split('-').map((s) => s.trim()).filter(Boolean);
        const isSplitGroup = (pnlBillCountByBase.get(baseOrder) || 0) > 1 || Boolean(splitMatch);
        if (isSplitGroup && parts.length > 1) {
          const idx = splitMatch ? parseInt(splitMatch[2], 10) : 0;
          return parts[idx] || parts[parts.length - 1] || sourceRef;
        }
        return direct && direct !== '-' ? direct : sourceRef;
      };

      // All vendors considered as Expenses
      bills.forEach((b: any) => {
        const vName = (b.vendorName || 'Vendor').trim();
        const cat = `Vendor: ${vName}`;
        const amt = Number(b.totalAmount) || 0;
        const paid = b.status === 'PAID' ? amt : Number(b.paidAmount) || 0;
        categoryExpenses[cat] = (categoryExpenses[cat] || 0) + amt;
        totalExpenses += amt;

        const key = vName.toUpperCase();
        const existing = vendorDetailsMap.get(key) || {
          vendorName: vName,
          vendorId: String(b.vendorId || ''),
          totalAmount: 0,
          paidAmount: 0,
          billCount: 0,
          bills: [] as any[],
        };
        existing.totalAmount += amt;
        existing.paidAmount += paid;
        existing.billCount += 1;
        existing.bills.push({
          _id: String(b._id),
          billNumber: String(b.billNumber || '').replace(/-/g, ''),
          orderNumber: String(b.orderNumber || '').replace(/-/g, ''),
          bookingReference: resolvePnlBillPnr(b),
          billDate: b.billDate || '',
          dueDate: b.dueDate || b.billDate || '',
          status: b.status || 'OPEN',
          totalAmount: amt,
          paidAmount: paid,
          currency: b.currency || baseCurrency,
          notes: b.notes || '',
          items: Array.isArray(b.items) ? b.items : [],
        });
        vendorDetailsMap.set(key, existing);
      });

      const vendorDetails = Array.from(vendorDetailsMap.values()).sort((a, b) => b.totalAmount - a.totalAmount);
      const netProfit = grossProfit - totalExpenses;

      return jsonSuccess({
        currency: baseCurrency,
        revenue: {
          ticketSales: ticketSalesRevenue,
          serviceFees: serviceFeesRevenue,
          totalRevenue,
          incomeCategories,
        },
        directCosts: {
          vendorTicketCost,
          refundCosts,
          totalDirectCosts,
        },
        grossProfit,
        expenses: {
          byCategory: categoryExpenses,
          vendorDetails,
          totalExpenses,
        },
        netProfit,
      });
    }

    // 2B. PURCHASE BY VENDOR (ALL VENDORS + DATE-FILTERED BILLS & INVOICE VENDOR PAYMENTS)
    if (reportType === 'vendor-purchases') {
      const [allVendors, allBills, allVendorInvoices] = await Promise.all([
        Vendor.find({ companyId }).sort({ displayOrder: 1, vendorName: 1 }).lean(),
        Bill.find({ companyId, status: { $ne: 'VOID' } })
          .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
          .lean(),
        Invoice.find({ companyId }).select('invoiceNumber bookingReference pnr').lean(),
      ]);

      const invPnrMap = new Map<string, string>();
      allVendorInvoices.forEach((inv: any) => {
        const num = String(inv.invoiceNumber || '').replace(/-/g, '').trim().toUpperCase();
        const ref = String(inv.bookingReference || inv.pnr || '').trim();
        if (num && ref && ref !== 'HOLD') invPnrMap.set(num, ref);
      });
      const vendorBillCountByBase = new Map<string, number>();
      allBills.forEach((b: any) => {
        const rawOrder = String(b.orderNumber || '').trim().toUpperCase();
        const base = rawOrder.replace(/-\d+$/, '').replace(/-/g, '');
        if (base) vendorBillCountByBase.set(base, (vendorBillCountByBase.get(base) || 0) + 1);
      });
      const resolveVendorBillPnr = (b: any) => {
        const rawOrder = String(b.orderNumber || '').trim().toUpperCase();
        const rawBill = String(b.billNumber || '').trim().toUpperCase().replace(/^BILL-?/, '');
        const candidate = rawOrder || rawBill;
        const splitMatch = candidate.match(/^([A-Z]+-?\d+)-(\d+)$/);
        const baseOrder = (splitMatch ? splitMatch[1] : candidate).replace(/-/g, '');
        const invRef = invPnrMap.get(baseOrder) || invPnrMap.get(candidate.replace(/-/g, '')) || '';
        const direct = String(b.bookingReference || b.pnr || '').trim();
        const sourceRef = invRef || (direct && direct !== '-' ? direct : '');
        if (!sourceRef) return '';
        const parts = sourceRef.split('-').map((s) => s.trim()).filter(Boolean);
        const isSplitGroup = (vendorBillCountByBase.get(baseOrder) || 0) > 1 || Boolean(splitMatch);
        if (isSplitGroup && parts.length > 1) {
          const idx = splitMatch ? parseInt(splitMatch[2], 10) : 0;
          return parts[idx] || parts[parts.length - 1] || sourceRef;
        }
        return direct && direct !== '-' ? direct : sourceRef;
      };

      const bills = allBills.filter((b: any) => inDateRange(b.billDate || b.createdAt));

      const vendorMap = new Map<
        string,
        {
          vendorName: string;
          vendorId: string;
          totalAmount: number;
          paidAmount: number;
          billCount: number;
          bills: any[];
        }
      >();

      const byVendorId = new Map<string, string>();
      allVendors.forEach((v: any) => {
        const vName = String(v.vendorName || v.displayName || 'Vendor').trim();
        const key = vName.toUpperCase();
        const vIdStr = String(v._id);
        byVendorId.set(vIdStr, key);
        if (v.vendorId) byVendorId.set(String(v.vendorId), key);
        if (!vendorMap.has(key)) {
          vendorMap.set(key, {
            vendorName: vName,
            vendorId: String(v.vendorId || v._id || ''),
            totalAmount: 0,
            paidAmount: 0,
            billCount: 0,
            bills: [],
          });
        }
      });

      bills.forEach((b: any) => {
        const rawName = String(b.vendorName || 'Vendor').trim();
        const mappedKey = (b.vendorId && byVendorId.get(String(b.vendorId))) || rawName.toUpperCase();
        const amt = Number(b.totalAmount) || 0;
        const paid = b.status === 'PAID' ? amt : Number(b.paidAmount) || 0;

        const existing = vendorMap.get(mappedKey) || {
          vendorName: rawName,
          vendorId: String(b.vendorId || ''),
          totalAmount: 0,
          paidAmount: 0,
          billCount: 0,
          bills: [] as any[],
        };
        existing.totalAmount += amt;
        existing.paidAmount += paid;
        existing.billCount += 1;
        existing.bills.push({
          _id: String(b._id),
          billNumber: String(b.billNumber || '').replace(/-/g, ''),
          orderNumber: String(b.orderNumber || '').replace(/-/g, ''),
          bookingReference: resolveVendorBillPnr(b),
          billDate: b.billDate || '',
          dueDate: b.dueDate || b.billDate || '',
          status: b.status || 'OPEN',
          totalAmount: amt,
          paidAmount: paid,
          currency: b.currency || baseCurrency,
          paymentMethod: b.paymentMethod || '',
          notes: b.notes || '',
          items: Array.isArray(b.items) ? b.items : [],
        });
        vendorMap.set(mappedKey, existing);
      });

      const vendorExpenses = Array.from(vendorMap.values())
        .map((v) => ({
          ...v,
          bills: v.bills.sort((a, b) => String(b.billDate || '').localeCompare(String(a.billDate || ''))),
        }))
        .sort((a, b) => b.totalAmount - a.totalAmount || a.vendorName.localeCompare(b.vendorName));

      return jsonSuccess({
        currency: baseCurrency,
        vendorExpenses,
      });
    }

    // 3. SALES BY STAFF REPORT (Section 39)
    if (reportType === 'staff-sales') {
      const [allInvoices, users] = await Promise.all([
        Invoice.find({ ...baseFilter, paymentStatus: { $nin: ['CANCELLED', 'CREDIT'] } })
          .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
          .lean(),
        User.find({}).select('name email').lean(),
      ]);

      const invoices = allInvoices.filter((i: any) => inDateRange(i.invoiceDate || i.createdAt));
      const userMap = new Map(users.map((u: any) => [String(u._id), u.name || u.email || 'Staff Member']));
      const staffMap = new Map<
        string,
        {
          staffName: string;
          invoiceCount: number;
          ticketsCount: number;
          totalSales: number;
          totalProfit: number;
          invoices: any[];
        }
      >();

      invoices.forEach((inv: any) => {
        const staffName = String(inv.salesperson || userMap.get(String(inv.createdBy)) || 'Staff Member').trim() || 'Staff Member';
        const key = staffName.toUpperCase();
        const items = Array.isArray(inv.items) ? inv.items : [];
        const ticketsQty = items.reduce((s: number, it: any) => s + (Number(it.quantity) || 1), 0) || 1;
        const saleAmt = invBaseAmt(inv, 'totalAmount');
        const profitAmt = Number(inv.profitTotal) > 0 ? Number(inv.profitTotal) : saleAmt - (Number(inv.vendorCostTotal) || 0);

        const existing = staffMap.get(key) || {
          staffName,
          invoiceCount: 0,
          ticketsCount: 0,
          totalSales: 0,
          totalProfit: 0,
          invoices: [],
        };
        existing.invoiceCount += 1;
        existing.ticketsCount += ticketsQty;
        existing.totalSales += saleAmt;
        existing.totalProfit += profitAmt;
        existing.invoices.push({
          _id: String(inv._id),
          invoiceNumber: String(inv.invoiceNumber || '').replace(/-/g, ''),
          invoiceDate: inv.invoiceDate || '',
          customerName: inv.customerName || inv.customerId || 'Customer',
          bookingReference: inv.bookingReference || '-',
          totalAmount: Number(inv.totalAmount) || 0,
          paidAmount: Number(inv.paidAmount) || 0,
          outstandingAmount: Number(inv.outstandingAmount) || 0,
          currency: inv.currency || baseCurrency,
          paymentStatus: inv.paymentStatus || 'UNPAID',
          items,
        });
        staffMap.set(key, existing);
      });

      const staffSales = Array.from(staffMap.values()).sort((a, b) => b.totalSales - a.totalSales);

      return jsonSuccess({
        currency: baseCurrency,
        staffSales,
        staffReport: staffSales,
      });
    }

    // 4. SALES BY CUSTOMER SUMMARY REPORT
    if (reportType === 'customer-sales') {
      const [customers, allInvoices] = await Promise.all([
        Customer.find({ companyId }).select('customerId displayName fullName email mobile').lean(),
        Invoice.find({ ...baseFilter, paymentStatus: { $nin: ['CANCELLED', 'CREDIT'] } })
          .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
          .lean(),
      ]);

      const invoices = allInvoices.filter((i: any) => inDateRange(i.invoiceDate || i.createdAt));
      const custLookup = new Map<string, any>();
      customers.forEach((c: any) => {
        if (c.customerId) custLookup.set(String(c.customerId), c);
        if (c._id) custLookup.set(String(c._id), c);
      });

      const custMap = new Map<
        string,
        {
          customerId: string;
          customerName: string;
          email: string;
          mobile: string;
          invoiceCount: number;
          totalSales: number;
          totalPaid: number;
          balanceDue: number;
          invoices: any[];
        }
      >();

      invoices.forEach((inv: any) => {
        const custDoc = inv.customerId ? custLookup.get(String(inv.customerId)) : null;
        const cId = String(custDoc?.customerId || inv.customerId || inv.customerName || 'CUSTOMER');
        const cName = custDoc?.displayName || custDoc?.fullName || inv.customerName || cId;
        const saleAmt = invBaseAmt(inv, 'totalAmount');
        const paidAmt = invBaseAmt(inv, 'paidAmount');
        const dueAmt = invBaseAmt(inv, 'outstandingAmount');

        const existing = custMap.get(cId) || {
          customerId: cId,
          customerName: cName,
          email: custDoc?.email || inv.customerEmail || '',
          mobile: custDoc?.mobile || inv.customerMobile || '',
          invoiceCount: 0,
          totalSales: 0,
          totalPaid: 0,
          balanceDue: 0,
          invoices: [] as any[],
        };
        existing.invoiceCount += 1;
        existing.totalSales += saleAmt;
        existing.totalPaid += paidAmt;
        existing.balanceDue += dueAmt;
        existing.invoices.push({
          _id: String(inv._id),
          invoiceNumber: String(inv.invoiceNumber || '').replace(/-/g, ''),
          invoiceDate: inv.invoiceDate || '',
          bookingReference: inv.bookingReference || '-',
          totalAmount: Number(inv.totalAmount) || 0,
          paidAmount: Number(inv.paidAmount) || 0,
          outstandingAmount: Number(inv.outstandingAmount) || 0,
          currency: inv.currency || baseCurrency,
          paymentStatus: inv.paymentStatus || 'UNPAID',
          items: Array.isArray(inv.items) ? inv.items : [],
        });
        custMap.set(cId, existing);
      });

      const customerSales = Array.from(custMap.values()).sort((a, b) => b.totalSales - a.totalSales);

      return jsonSuccess({
        currency: baseCurrency,
        customerSales,
      });
    }

    // 5. SALES BY ITEM REPORT
    if (reportType === 'item-sales') {
      const allInvoices = await Invoice.find({
        ...baseFilter,
        paymentStatus: { $nin: ['CANCELLED', 'CREDIT'] },
      })
        .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
        .lean();

      const invoices = allInvoices.filter((i: any) => inDateRange(i.invoiceDate || i.createdAt));
      const itemMap = new Map<
        string,
        {
          itemName: string;
          airlineCode: string;
          quantitySold: number;
          invoiceCount: number;
          totalSales: number;
          entries: any[];
          _invIds: Set<string>;
        }
      >();

      invoices.forEach((inv: any) => {
        const items = Array.isArray(inv.items) ? inv.items : [];
        const rateConv = inv.currency && inv.currency !== baseCurrency ? Number(inv.exchangeRate) || 1 : 1;
        items.forEach((it: any) => {
          const itemName = String(it.airlineName || it.itemName || it.title || it.description || 'Item')
            .split('\n')[0]
            .trim() || 'Item';
          const key = itemName.toUpperCase();
          const qty = Number(it.quantity) || 1;
          const lineTotal = Number(it.total ?? (Number(it.unitPrice ?? it.rate ?? 0) * qty)) || 0;
          const unitRate = Number(it.unitPrice ?? it.rate ?? (qty > 0 ? lineTotal / qty : lineTotal)) || 0;

          const existing = itemMap.get(key) || {
            itemName,
            airlineCode: String(it.airlineCode || ''),
            quantitySold: 0,
            invoiceCount: 0,
            totalSales: 0,
            entries: [],
            _invIds: new Set<string>(),
          };
          existing.quantitySold += qty;
          existing.totalSales += lineTotal * rateConv;
          existing._invIds.add(String(inv._id));
          existing.invoiceCount = existing._invIds.size;
          existing.entries.push({
            invoiceId: String(inv._id),
            invoiceNumber: String(inv.invoiceNumber || '').replace(/-/g, ''),
            invoiceDate: inv.invoiceDate || '',
            customerName: inv.customerName || inv.customerId || 'Customer',
            bookingReference: inv.bookingReference || '-',
            quantity: qty,
            rate: unitRate,
            total: lineTotal,
            totalAmount: Number(inv.totalAmount) || 0,
            paidAmount: Number(inv.paidAmount) || 0,
            outstandingAmount: Number(inv.outstandingAmount) || 0,
            paymentStatus: inv.paymentStatus || 'UNPAID',
            currency: inv.currency || baseCurrency,
            items: [it],
          });
          itemMap.set(key, existing);
        });
      });

      const itemSales = Array.from(itemMap.values())
        .map(({ _invIds, ...rest }) => rest)
        .sort((a, b) => b.totalSales - a.totalSales);

      return jsonSuccess({
        currency: baseCurrency,
        itemSales,
      });
    }

    // 4. CUSTOMER OUTSTANDING REPORT (Section 40)
    if (reportType === 'customer-outstanding') {
      const [customers, invoices, payments, creditNotes, refundNotes] = await Promise.all([
        Customer.find({ companyId }).lean(),
        Invoice.find({ ...baseFilter, paymentStatus: { $nin: ['CANCELLED', 'CREDIT'] } })
          .select('-attachments.dataUrl -items.imageUrl -items.logoUrl')
          .lean(),
        Payment.find({ ...baseFilter, entityType: 'CUSTOMER' }).lean(),
        CreditNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }).lean(),
        RefundNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }).lean(),
      ]);

      const customerReport = customers.map(c => {
        const custInvoices = invoices.filter(i => i.customerId === c.customerId);
        const custPayments = payments.filter(p => p.entityId === c.customerId);
        const custCN = creditNotes.filter(cn => cn.customerId === c.customerId);
        const custRN = refundNotes.filter(rn => rn.customerId === c.customerId);

        const totalInvoiced = custInvoices.reduce((acc, i) => acc + i.totalAmount, 0);
        const totalPaid = custPayments.reduce((acc, p) => acc + p.amount, 0);
        const totalCreditNotes = custCN.reduce((acc, cn) => acc + cn.amount, 0);
        const totalRefunds = custRN.reduce((acc, rn) => acc + rn.netRefundAmount, 0);
        const outstanding = totalInvoiced - totalPaid - totalCreditNotes + totalRefunds;

        return {
          customerId: c.customerId,
          customerName: c.fullName,
          companyName: c.companyName || 'N/A',
          email: c.email,
          mobile: c.mobile,
          invoiceCount: custInvoices.length,
          totalInvoiced,
          totalPaid,
          creditNotes: totalCreditNotes,
          refunds: totalRefunds,
          outstanding: Math.max(0, outstanding),
        };
      });

      return jsonSuccess({
        currency: baseCurrency,
        customerReport,
      });
    }

    // 5. VENDOR OUTSTANDING REPORT (Section 41)
    if (reportType === 'vendor-outstanding') {
      const [vendors, tickets, payments, refundNotes] = await Promise.all([
        Vendor.find({ companyId }),
        Ticket.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }),
        Payment.find({ ...baseFilter, entityType: 'VENDOR' }),
        RefundNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }),
      ]);

      const vendorReport = vendors.map(v => {
        const vTickets = tickets.filter(t => t.vendorId === v.vendorId);
        const vPayments = payments.filter(p => p.entityId === v.vendorId);
        const vRefunds = refundNotes.filter(r => r.vendorId === v.vendorId);

        const totalVendorCost = vTickets.reduce((acc, t) => acc + t.vendorCost, 0);
        const totalPaid = vPayments.reduce((acc, p) => acc + p.amount, 0);
        const totalRefunds = vRefunds.reduce((acc, r) => acc + r.originalAmount, 0);
        const outstanding = totalVendorCost - totalPaid - totalRefunds;

        return {
          vendorId: v.vendorId,
          vendorName: v.vendorName,
          contactPerson: v.contactPerson,
          email: v.email,
          ticketCount: vTickets.length,
          totalVendorCost,
          totalPaid,
          refunds: totalRefunds,
          outstanding: Math.max(0, outstanding),
        };
      });

      return jsonSuccess({
        currency: baseCurrency,
        vendorReport,
      });
    }

    return jsonError('Invalid report type specified', 400);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
