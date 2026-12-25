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
  Company,
  User,
  Bill
} from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';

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
          .select('invoiceNumber invoiceDate totalAmount baseTotalAmount vendorCostTotal profitTotal outstandingAmount baseOutstandingAmount paidAmount basePaidAmount currency exchangeRate paymentStatus')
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
        Quotation.find({ ...baseFilter }).select('status').lean(),
        Customer.countDocuments({ companyId }),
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
      const paidBills = bills.filter((b: any) => b.status === 'PAID' || Number(b.paidAmount) > 0);
      const totalVendorBills = paidBills.reduce(
        (acc, b: any) => acc + (b.status === 'PAID' ? (Number(b.totalAmount) || 0) : (Number(b.paidAmount) || 0)),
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
          ...paidBills.map((b: any) => ({
            date: b.billDate || '',
            amount: b.status === 'PAID' ? Number(b.totalAmount) || 0 : Number(b.paidAmount) || 0,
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
    if (reportType === 'pnl') {
      const [invoices, refundNotes, creditNotes, expenses, bills] = await Promise.all([
        Invoice.find({ ...baseFilter, paymentStatus: { $ne: 'CANCELLED' } }),
        RefundNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }),
        CreditNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }),
        Expense.find({ ...baseFilter }),
        Bill.find({ companyId, status: { $ne: 'VOID' } }).select('totalAmount paidAmount vendorName status').lean(),
      ]);

      const ticketSalesRevenue = invoices.reduce((acc, i) => acc + i.totalAmount, 0);
      const serviceFeesRevenue = invoices.reduce((acc, i) => acc + i.taxAmount, 0);
      const totalRevenue = ticketSalesRevenue + serviceFeesRevenue;

      const vendorTicketCost = 0;
      const refundCosts =
        refundNotes.reduce((acc, r) => acc + (Number(r.netRefundAmount ?? r.refundAmount) || 0), 0) +
        creditNotes.reduce((acc, cn: any) => {
          const refAmt =
            Number(cn.refundedAmount) ||
            (cn.status === 'REFUNDED' ? Math.max(0, (Number(cn.amount) || 0) - (Number(cn.usedAmount) || 0)) : 0);
          return acc + refAmt * (Number(cn.exchangeRate) || 1);
        }, 0);
      const totalDirectCosts = refundCosts;

      const grossProfit = totalRevenue - totalDirectCosts;

      const categoryExpenses: Record<string, number> = {};
      let totalExpenses = 0;

      expenses.forEach(e => {
        categoryExpenses[e.category] = (categoryExpenses[e.category] || 0) + e.amount;
        totalExpenses += e.amount;
      });

      bills
        .filter((b: any) => b.status === 'PAID' || Number(b.paidAmount) > 0)
        .forEach((b: any) => {
          const cat = `Vendor Bill: ${(b.vendorName || 'Vendor').toUpperCase()}`;
          const amt = b.status === 'PAID' ? (Number(b.totalAmount) || 0) : (Number(b.paidAmount) || 0);
          categoryExpenses[cat] = (categoryExpenses[cat] || 0) + amt;
          totalExpenses += amt;
        });

      const netProfit = Math.max(0, grossProfit - totalExpenses);

      return jsonSuccess({
        currency: baseCurrency,
        revenue: {
          ticketSales: ticketSalesRevenue,
          serviceFees: serviceFeesRevenue,
          totalRevenue,
        },
        directCosts: {
          vendorTicketCost,
          refundCosts,
          totalDirectCosts,
        },
        grossProfit,
        expenses: {
          byCategory: categoryExpenses,
          totalExpenses,
        },
        netProfit,
      });
    }

    // 3. SALES BY STAFF REPORT (Section 39)
    if (reportType === 'staff-sales') {
      const [tickets, invoices, users] = await Promise.all([
        Ticket.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }),
        Invoice.find({ ...baseFilter, paymentStatus: { $nin: ['CANCELLED', 'CREDIT'] } }),
        User.find({}),
      ]);

      const userMap = new Map(users.map(u => [u._id.toString(), u.name]));
      const staffStats: Record<string, { staffName: string; ticketsSold: number; sales: number; vendorCost: number; profit: number }> = {};

      tickets.forEach(tk => {
        const staffName = userMap.get(tk.createdBy) || 'Staff Member';
        if (!staffStats[staffName]) {
          staffStats[staffName] = { staffName, ticketsSold: 0, sales: 0, vendorCost: 0, profit: 0 };
        }
        staffStats[staffName].ticketsSold += 1;
        staffStats[staffName].sales += tk.sellingPrice;
        staffStats[staffName].vendorCost += tk.vendorCost;
        staffStats[staffName].profit += tk.profit;
      });

      return jsonSuccess({
        currency: baseCurrency,
        staffReport: Object.values(staffStats),
      });
    }

    // 4. CUSTOMER OUTSTANDING REPORT (Section 40)
    if (reportType === 'customer-outstanding') {
      const [customers, invoices, payments, creditNotes, refundNotes] = await Promise.all([
        Customer.find({ companyId }),
        Invoice.find({ ...baseFilter, paymentStatus: { $nin: ['CANCELLED', 'CREDIT'] } }),
        Payment.find({ ...baseFilter, entityType: 'CUSTOMER' }),
        CreditNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }),
        RefundNote.find({ ...baseFilter, status: { $ne: 'CANCELLED' } }),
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
