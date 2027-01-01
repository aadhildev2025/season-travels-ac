'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi, clearApiCache, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { getAirlineLogoUrl, findAirlineByIata } from '@/lib/countries';
import { exportToExcel } from '@/lib/excel-export';
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Ticket,
  FileText,
  Clock,
  AlertCircle,
  Users,
  Building,
  ArrowUpRight,
  ArrowLeft,
  RefreshCw,
  Search,
  Download,
  Maximize2,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Dot
} from 'recharts';

export default function DashboardPage() {
  const router = useRouter();
  const { user, selectedCompany, selectedFY, theme, isLoading: authLoading, itemLogosMap } = useApp();

  const getDashboardUrl = () => {
    if (!selectedCompany?._id) return '';
    const fyId = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    return `/api/reports?companyId=${selectedCompany._id}&type=dashboard${fyId}`;
  };

  const [metrics, setMetrics] = useState<any>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyId = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return getCachedData(`/api/reports?companyId=${selectedCompany._id}&type=dashboard${fyId}`);
    }
    return null;
  });
  const [companyInvoices, setCompanyInvoices] = useState<any[]>([]);
  const [ticketsExpanded, setTicketsExpanded] = useState(false);
  const [ticketPeriod, setTicketPeriod] = useState<'WEEK' | 'MONTH' | 'YEAR' | 'PREV_YEAR'>('WEEK');

  useEffect(() => {
    if (!ticketsExpanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [ticketsExpanded]);
  const [iePeriod, setIePeriod] = useState<'THIS_FY' | 'PREV_FY' | 'LAST_12' | 'LAST_6'>('THIS_FY');
  const [ieBasis, setIeBasis] = useState<'ACCRUAL' | 'CASH'>('ACCRUAL');
  const [expPeriod, setExpPeriod] = useState<'THIS_FY' | 'THIS_Q' | 'THIS_M' | 'PREV_FY' | 'PREV_Q' | 'PREV_M' | 'LAST_6' | 'LAST_12'>('THIS_FY');
  const [companyBills, setCompanyBills] = useState<any[]>([]);
  const [selectedExpenseVendor, setSelectedExpenseVendor] = useState<string | null>(null);

  useEffect(() => {
    setSelectedExpenseVendor(null);
    setTxModalOpen(false);
  }, [selectedCompany?._id, expPeriod]);

  // Transaction History Modal State
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txLoading, setTxLoading] = useState(false);
  const [allTxRows, setAllTxRows] = useState<any[]>([]);
  const [txTypeFilter, setTxTypeFilter] = useState<'ALL' | 'INCOME' | 'EXPENSE' | 'PAYMENT' | 'REFUND'>('ALL');
  const [txCategoryFilter, setTxCategoryFilter] = useState<string>('ALL');
  const [txSearch, setTxSearch] = useState('');
  const [txFromDate, setTxFromDate] = useState('');
  const [txToDate, setTxToDate] = useState('');

  const openTransactionHistory = async (presetType: 'ALL' | 'INCOME' | 'EXPENSE' | 'PAYMENT' | 'REFUND' = 'ALL', presetCategory = 'ALL') => {
    if (!selectedCompany?._id) return;
    setTxTypeFilter(presetType);
    setTxCategoryFilter(presetCategory);
    setTxSearch('');
    setTxFromDate('');
    setTxToDate('');
    setTxModalOpen(true);
    setTxLoading(true);
    const fyParam = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    const [invRes, payRes, expRes, billRes, rnRes] = await Promise.all([
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}${fyParam}`),
      fetchApi(`/api/payments?companyId=${selectedCompany._id}${fyParam}`),
      fetchApi(`/api/expenses?companyId=${selectedCompany._id}${fyParam}`),
      fetchApi(`/api/bills?companyId=${selectedCompany._id}`),
      fetchApi(`/api/refund-notes?companyId=${selectedCompany._id}${fyParam}`),
    ]);
    const rows: any[] = [];
    const invById = new Map<string, any>();
    const invByNum = new Map<string, any>();
    if (invRes.success && Array.isArray(invRes.data)) {
      invRes.data.forEach((inv: any) => {
        if (inv._id) invById.set(String(inv._id), inv);
        if (inv.invoiceNumber) invByNum.set(String(inv.invoiceNumber).toUpperCase(), inv);
        rows.push({
          id: `inv-${inv._id}`,
          date: inv.invoiceDate || '',
          ref: inv.invoiceNumber || '-',
          invoiceRef: inv.invoiceNumber || '-',
          bookingRef: inv.bookingReference || '-',
          type: 'INCOME',
          category: inv.customerName || inv.customerId || 'Customer Invoice',
          description: inv.subject || inv.bookingReference || 'Sales Invoice',
          amount:
            inv.currency === selectedCompany.defaultCurrency
              ? Number(inv.totalAmount) || 0
              : Number(inv.baseTotalAmount) > 0
              ? Number(inv.baseTotalAmount)
              : Math.round((Number(inv.totalAmount) || 0) * (Number(inv.exchangeRate) || 1) * 100) / 100,
          currency: selectedCompany.defaultCurrency,
          status: inv.paymentStatus || 'ISSUED',
        });
      });
    }
    if (payRes.success && Array.isArray(payRes.data)) {
      payRes.data.forEach((p: any) => {
        const linkedInv =
          (p.referenceId && invById.get(String(p.referenceId))) ||
          (p.referenceNumber && invByNum.get(String(p.referenceNumber).toUpperCase()));
        rows.push({
          id: `pay-${p._id}`,
          date: p.paymentDate || '',
          ref: p.paymentNumber || '-',
          invoiceRef: linkedInv?.invoiceNumber || p.referenceNumber || p.paymentNumber || '-',
          bookingRef: linkedInv?.bookingReference || '-',
          type: 'PAYMENT',
          category: p.entityName || p.entityId || p.entityType,
          description: `${p.entityType} Payment (${p.paymentMethod || 'BANK'})`,
          amount:
            p.currency === selectedCompany.defaultCurrency
              ? Number(p.amount) || 0
              : Number(p.baseAmount) > 0
              ? Number(p.baseAmount)
              : Math.round((Number(p.amount) || 0) * (Number(p.exchangeRate) || 1) * 100) / 100,
          currency: selectedCompany.defaultCurrency,
          status: p.entityType || 'PAYMENT',
        });
      });
    }
    if (expRes.success && Array.isArray(expRes.data)) {
      expRes.data.forEach((e: any) => {
        rows.push({
          id: `exp-${e._id}`,
          date: e.expenseDate || '',
          ref: e.expenseNumber || '-',
          invoiceRef: e.expenseNumber || '-',
          bookingRef: e.reference || '-',
          type: 'EXPENSE',
          category: e.category || 'General Expense',
          description: e.description || 'Operating Expense',
          amount: Number(e.amount) || 0,
          currency: e.currency || selectedCompany.defaultCurrency,
          status: e.paymentMethod || 'PAID',
        });
      });
    }
    if (billRes.success && Array.isArray(billRes.data)) {
      billRes.data
        .filter((b: any) => b.status === 'PAID' || Number(b.paidAmount) > 0)
        .forEach((b: any) => {
          const linkedInv =
            (b.invoiceId && invById.get(String(b.invoiceId))) ||
            (b.orderNumber && invByNum.get(String(b.orderNumber).toUpperCase()));
          rows.push({
            id: `bill-${b._id}`,
            date: b.billDate || '',
            ref: b.orderNumber || b.billNumber || '-',
            invoiceRef: b.orderNumber || b.billNumber || '-',
            bookingRef: b.bookingReference || linkedInv?.bookingReference || '-',
            type: 'EXPENSE',
            category: (b.vendorName || 'Vendor Bill').toUpperCase(),
            description: b.orderNumber ? `Vendor Bill (Order ${b.orderNumber})` : (b.notes || 'Vendor Bill'),
            amount: b.status === 'PAID' ? Number(b.totalAmount || 0) : Number(b.paidAmount || 0),
            currency: b.currency || selectedCompany.defaultCurrency,
            status: b.status || 'PAID',
          });
        });
    }
    if (rnRes.success && Array.isArray(rnRes.data)) {
      rnRes.data.forEach((r: any) => {
        const linkedInv = r.invoiceId ? invById.get(String(r.invoiceId)) : null;
        rows.push({
          id: `rn-${r._id}`,
          date: r.refundDate || '',
          ref: r.refundNumber || '-',
          invoiceRef: linkedInv?.invoiceNumber || r.refundNumber || '-',
          bookingRef: linkedInv?.bookingReference || '-',
          type: 'REFUND',
          category: r.customerId || 'Customer Refund',
          description: r.refundReason || 'Refund Note',
          amount: Number(r.netRefundAmount ?? r.refundAmount) || 0,
          currency: r.currency || selectedCompany.defaultCurrency,
          status: r.status || 'REFUNDED',
        });
      });
    }
    rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    setAllTxRows(rows);
    setTxLoading(false);
  };
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyId = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/reports?companyId=${selectedCompany._id}&type=dashboard${fyId}`);
    }
    return true;
  });

  const loadDashboardData = async () => {
    const url = getDashboardUrl();
    if (!url || !selectedCompany?._id) return;

    const invUrl = `/api/invoices?companyId=${selectedCompany._id}`;
    const billUrl = `/api/bills?companyId=${selectedCompany._id}`;

    // Hydrate immediately from cache on refresh/branch switch so UI never hangs
    const cachedDash = getCachedData<any>(url);
    const cachedInv = getCachedData<any[]>(invUrl);
    const cachedBills = getCachedData<any[]>(billUrl);
    if (cachedDash) {
      setMetrics(cachedDash);
      setLoading(false);
    } else {
      setLoading(true);
    }
    if (Array.isArray(cachedInv)) setCompanyInvoices(cachedInv);
    if (Array.isArray(cachedBills)) setCompanyBills(cachedBills);

    try {
      const [res, invRes, billRes] = await Promise.all([
        fetchApi(url, { cache: 'no-store' }),
        fetchApi(invUrl, { cache: 'no-store' }),
        fetchApi(billUrl, { cache: 'no-store' }),
      ]);

      if (res.success && res.data) {
        setMetrics(res.data);
      }
      if (invRes.success && Array.isArray(invRes.data)) {
        setCompanyInvoices(invRes.data);
      }
      if (billRes.success && Array.isArray(billRes.data)) {
        setCompanyBills(billRes.data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    } else if (selectedCompany?._id) {
      loadDashboardData();
    }
  }, [user, selectedCompany, selectedFY, authLoading]);

  if (authLoading && !user) {
    return (
      <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <Header />
          <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto flex items-center justify-center">
            <div className="flex items-center space-x-2 text-slate-400 text-xs">
              <RefreshCw className="w-4 h-4 animate-spin text-sky-500" />
              <span>Loading Season Travels...</span>
            </div>
          </main>
        </div>
      </div>
    );
  }

  const currency = metrics?.currency || selectedCompany?.defaultCurrency || 'SEK';

  const chartData = metrics?.monthlyChartData || [
    { month: 'Jan', revenue: 0, profit: 0 },
    { month: 'Feb', revenue: 0, profit: 0 },
    { month: 'Mar', revenue: 0, profit: 0 },
    { month: 'Apr', revenue: 0, profit: 0 },
    { month: 'May', revenue: 0, profit: 0 },
    { month: 'Jun', revenue: 0, profit: 0 },
  ];

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
          {/* Top Banner */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-xl">
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white flex items-center space-x-2.5">
                <CountryFlag country={selectedCompany?.country} code={selectedCompany?.code} size="lg" className="shadow-md" />
                <span>{selectedCompany?.name}</span>
                <span className="text-xs bg-sky-500/20 text-sky-300 px-2.5 py-1 rounded-full font-mono font-bold border border-sky-400/30">
                  {currency}
                </span>
              </h1>
              <p className="text-xs text-slate-300 mt-1">
                Air Ticketing, Sales, Quotes & Accounting Dashboard | FY: {selectedFY ? `FY ${selectedFY.yearLabel} (${selectedFY.status})` : 'All Years'}
              </p>
            </div>

            <button
              onClick={() => {
                clearApiCache();
                window.location.reload();
              }}
              className="flex items-center space-x-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/20 transition self-start md:self-auto shadow-sm cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Metrics</span>
            </button>
          </div>

          {/* Metric Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            <div className="glass-card h-full min-w-0 flex flex-col justify-between p-5 rounded-2xl space-y-2">
              <div className="flex justify-between items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-0">
                <span className="truncate">Today's Sales</span>
                <DollarSign className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white whitespace-nowrap truncate">
                {currency} {(metrics?.todaySales || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold flex items-center truncate">
                <ArrowUpRight className="w-3.5 h-3.5 mr-1 shrink-0" /> Verified DB Sales
              </div>
            </div>

            <div className="glass-card h-full min-w-0 flex flex-col justify-between p-5 rounded-2xl space-y-2">
              <div className="flex justify-between items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-0">
                <span className="truncate">Monthly Revenue</span>
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white whitespace-nowrap truncate">
                {currency} {(metrics?.monthlySales || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                Total Revenue: {currency} {(metrics?.totalRevenue || 0).toLocaleString()}
              </div>
            </div>

            <div className="glass-card h-full min-w-0 flex flex-col justify-between p-5 rounded-2xl space-y-2">
              <div className="flex justify-between items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-0">
                <span className="truncate">Net Profit</span>
                <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              </div>
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 whitespace-nowrap truncate">
                {currency} {Math.max(0, metrics?.netProfit || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Gross Profit: {currency} {(metrics?.grossProfit || 0).toLocaleString()}
              </div>
            </div>

            <div className="glass-card h-full min-w-0 flex flex-col justify-between p-5 rounded-2xl space-y-2">
              <div className="flex justify-between items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-0">
                <span className="truncate">Customer Outstanding</span>
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              </div>
              <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 whitespace-nowrap truncate">
                {metrics?.customerOutstandingCurrency || currency} {(metrics?.customerOutstanding || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Vendor Payable: {currency} {(metrics?.vendorOutstanding || 0).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Secondary KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center space-x-3 shadow-sm">
              <Ticket className="w-8 h-8 text-indigo-600 dark:text-indigo-400 p-1.5 bg-indigo-50 dark:bg-indigo-500/10 rounded-xl" />
              <div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {(() => {
                    const allInv =
                      companyInvoices.length > 0
                        ? companyInvoices
                        : Array.isArray(metrics?.recentInvoices)
                        ? metrics.recentInvoices
                        : [];
                    const excluded = /\b(visa|hotel|refund|insurance|service|fee|fees|transfer|baggage|penalty|charge|seat|lounge|meal|wheelchair|markup)\b/i;
                    const childOrInfant = /^(child|infant|infad|inf|chd)\b/i;
                    const getItemTitle = (it: any) =>
                      String(
                        it?.airlineName ||
                          it?.itemName ||
                          it?.title ||
                          (it?.passengerName && it.passengerName !== 'Passenger' ? it.passengerName : '') ||
                          it?.description ||
                          ''
                      ).trim();
                    return allInv.reduce((total: number, inv: any) => {
                      const items = Array.isArray(inv.items) ? inv.items : [];
                      if (items.length === 0) return total;
                      const firstTitle = getItemTitle(items[0]);
                      const firstIsTicket = Boolean(firstTitle && !excluded.test(firstTitle) && !childOrInfant.test(firstTitle));
                      return (
                        total +
                        items.reduce((sum: number, it: any) => {
                          const rawTitle = getItemTitle(it);
                          if (!rawTitle || excluded.test(rawTitle)) return sum;
                          if (childOrInfant.test(rawTitle)) {
                            return firstIsTicket ? sum + (Number(it.quantity) || 1) : sum;
                          }
                          return sum + (Number(it.quantity) || 1);
                        }, 0)
                      );
                    }, 0);
                  })()}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Total Tickets</div>
              </div>
            </div>

            <div className="p-4 bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center space-x-3 shadow-sm">
              <Users className="w-8 h-8 text-emerald-600 dark:text-emerald-400 p-1.5 bg-emerald-50 dark:bg-emerald-500/10 rounded-xl" />
              <div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100">{metrics?.customersCount || 0}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Active Customers</div>
              </div>
            </div>

            <div className="p-4 bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center space-x-3 shadow-sm">
              <FileText className="w-8 h-8 text-purple-600 dark:text-purple-400 p-1.5 bg-purple-50 dark:bg-purple-500/10 rounded-xl" />
              <div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100">{metrics?.todayQuotationsCount || 0}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Today Quotes</div>
              </div>
            </div>
          </div>

          {/* Financial Performance Chart & Recent Invoices */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Chart */}
            <div className="lg:col-span-2 glass-card p-6 rounded-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  Revenue & Profit — Last 6 Months ({currency})
                </h2>
                <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-3 h-0.5 bg-sky-500 rounded-full" />
                    Revenue
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-3 h-0.5 bg-emerald-500 rounded-full" />
                    Profit
                  </span>
                </div>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#1e293b' : '#e2e8f0'} vertical={false} />
                    <XAxis
                      dataKey="month"
                      stroke={theme === 'dark' ? '#475569' : '#94a3b8'}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke={theme === 'dark' ? '#475569' : '#94a3b8'}
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      width={55}
                      tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                        borderColor: theme === 'dark' ? '#334155' : '#e2e8f0',
                        color: theme === 'dark' ? '#ffffff' : '#0f172a',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(value: number, name: string) => [
                        `${currency} ${value.toLocaleString()}`,
                        name === 'revenue' ? 'Revenue' : 'Profit',
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="revenue"
                      stroke="#0284c7"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#0284c7', strokeWidth: 0 }}
                      activeDot={{ r: 6, fill: '#0284c7', strokeWidth: 0 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="profit"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#10b981', strokeWidth: 0 }}
                      activeDot={{ r: 6, fill: '#10b981', strokeWidth: 0 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top Selling Tickets */}
            <div className="glass-card p-5 rounded-2xl space-y-3">
              {(() => {
                const now = new Date();
                const todayStr = now.toISOString().split('T')[0];
                const weekAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
                const monthPrefix = todayStr.slice(0, 7);
                const yearPrefix = todayStr.slice(0, 4);
                const prevYearPrefix = String(now.getFullYear() - 1);

                const allInv =
                  companyInvoices.length > 0
                    ? companyInvoices
                    : Array.isArray(metrics?.recentInvoices)
                    ? metrics.recentInvoices
                    : [];

                const sourceInvoices = allInv.filter((inv: any) => {
                  const d = String(inv.invoiceDate || '');
                  if (!d) return true;
                  if (ticketPeriod === 'WEEK') return d >= weekAgo && d <= todayStr;
                  if (ticketPeriod === 'MONTH') return d.startsWith(monthPrefix);
                  if (ticketPeriod === 'PREV_YEAR') return d.startsWith(prevYearPrefix);
                  return d.startsWith(yearPrefix);
                });

                const ticketMap = new Map<string, { label: string; count: number; logoUrl: string }>();
                const nonAirlineWords = new Set(['TO', 'IN', 'ON', 'AT', 'BY', 'OF', 'OR', 'NO', 'ID', 'KG', 'AD', 'CH']);
                const excludedNonTickets = /^(visa|hotel|refund|insurance|service|fee|transfer|baggage)/i;

                sourceInvoices.forEach((inv: any) => {
                  let lastAirline = '';
                  const invItems = Array.isArray(inv.items) ? inv.items : [];
                  invItems.forEach((it: any) => {
                    const qty = Number(it.quantity) || 1;
                    const rawTitle = String(
                      it.airlineName ||
                        it.itemName ||
                        it.title ||
                        (it.passengerName && it.passengerName !== 'Passenger' ? it.passengerName : '') ||
                        it.description ||
                        ''
                    ).trim();

                    if (excludedNonTickets.test(rawTitle)) return;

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
                      /^(child|infant|infad|inf|chd|adult|adl|pax|passenger)/i.test(rawTitle)
                    ) {
                      key = lastAirline;
                    } else if (lastAirline && !rawTitle) {
                      key = lastAirline;
                    } else {
                      return;
                    }

                    const itemLogo =
                      itemLogosMap[key] ||
                      itemLogosMap[rawTitle.toUpperCase()] ||
                      String(it.imageUrl || it.logoUrl || '').trim() ||
                      getAirlineLogoUrl(key);

                    const existing = ticketMap.get(key);
                    if (existing) {
                      existing.count += qty;
                      if (!existing.logoUrl && itemLogo) existing.logoUrl = itemLogo;
                    } else {
                      ticketMap.set(key, { label: key, count: qty, logoUrl: itemLogo });
                    }
                  });
                });

                const displayTickets = Array.from(ticketMap.values()).sort((a, b) => b.count - a.count);
                const totalTicketSelling = displayTickets.reduce((s, t) => s + t.count, 0);

                return (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider whitespace-nowrap">
                          Top Selling Tickets
                        </h2>
                        <button
                          type="button"
                          onClick={() => setTicketsExpanded(true)}
                          title="Expand Top Selling Tickets"
                          className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-sky-600 transition cursor-pointer shrink-0"
                        >
                          <Maximize2 className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                          Total: <span className="font-mono font-bold">{totalTicketSelling}</span>
                        </span>
                        <select
                          value={ticketPeriod}
                          onChange={(e) => setTicketPeriod(e.target.value as 'WEEK' | 'MONTH' | 'YEAR' | 'PREV_YEAR')}
                          className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-sky-500 cursor-pointer"
                        >
                          <option value="WEEK">This Week</option>
                          <option value="MONTH">This Month</option>
                          <option value="YEAR">This Year</option>
                          <option value="PREV_YEAR">Previous Year</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto">
                      {displayTickets.length === 0 ? (
                        <div className="text-xs text-slate-400 italic py-4">No ticket sales recorded for this period.</div>
                      ) : (
                        displayTickets.map((t: any) => {
                          const logoSrc = t.logoUrl || '';
                          return (
                            <div
                              key={t.label}
                              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950/60 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {logoSrc && (
                                  <img
                                    src={logoSrc}
                                    alt={t.label}
                                    title={t.label}
                                    className="w-8 h-8 rounded-md object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                                    onError={(e) => {
                                      const fallback = getAirlineLogoUrl(t.label);
                                      if (fallback && e.currentTarget.src !== fallback && !e.currentTarget.dataset.retried) {
                                        e.currentTarget.dataset.retried = '1';
                                        e.currentTarget.src = fallback;
                                        return;
                                      }
                                      e.currentTarget.style.display = 'none';
                                    }}
                                  />
                                )}
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                  {t.label}
                                </span>
                              </div>
                              <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-xs shrink-0 ml-2">
                                {t.count}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {ticketsExpanded && (
                      <div
                        onClick={() => setTicketsExpanded(false)}
                        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 z-50"
                      >
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xs max-h-[75vh] flex flex-col shadow-2xl overflow-hidden"
                        >
                          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                            <div>
                              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                                Top Selling Tickets ({ticketPeriod === 'WEEK' ? 'This Week' : ticketPeriod === 'MONTH' ? 'This Month' : ticketPeriod === 'YEAR' ? 'This Year' : 'Previous Year'})
                              </h3>
                              <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                                Total: <span className="font-mono font-bold">{totalTicketSelling}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setTicketsExpanded(false)}
                              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="p-3 flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-1.5">
                            {displayTickets.map((t: any) => {
                              const logoSrc = t.logoUrl || '';
                              return (
                                <div
                                  key={t.label}
                                  className="px-2.5 py-2 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {logoSrc && (
                                      <img
                                        src={logoSrc}
                                        alt={t.label}
                                        title={t.label}
                                        className="w-9 h-9 rounded-md object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                      />
                                    )}
                                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                      {t.label}
                                    </span>
                                  </div>
                                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-xs shrink-0 ml-2">
                                    {t.count}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Zoho-Style Scroll-Down Analytics: Income & Expense + Top Expenses */}
          {(() => {
            const analytics = metrics?.analytics || {
              accrualIncome: [],
              cashIncome: [],
              accrualExpenses: [],
              cashExpenses: [],
            };

            const now = new Date();
            const curYear = now.getFullYear();
            const curMonth = now.getMonth();

            const getDateBounds = (period: string): { start: string; end: string; months: { key: string; label: string }[] } => {
              const pad = (n: number) => String(n).padStart(2, '0');
              const buildYearMonths = (yr: number) =>
                Array.from({ length: 12 }, (_, m) => ({
                  key: `${yr}-${pad(m + 1)}`,
                  label: `${new Date(yr, m, 1).toLocaleString('default', { month: 'short' })} ${yr}`,
                }));

              if (period === 'THIS_FY') {
                const yr = selectedFY?.startDate ? Number(String(selectedFY.startDate).slice(0, 4)) || curYear : curYear;
                return { start: `${yr}-01-01`, end: `${yr}-12-31`, months: buildYearMonths(yr) };
              }
              if (period === 'PREV_FY') {
                const yr = (selectedFY?.startDate ? Number(String(selectedFY.startDate).slice(0, 4)) || curYear : curYear) - 1;
                return { start: `${yr}-01-01`, end: `${yr}-12-31`, months: buildYearMonths(yr) };
              }
              if (period === 'LAST_12' || period === 'LAST_6') {
                const count = period === 'LAST_6' ? 6 : 12;
                const months: { key: string; label: string }[] = [];
                for (let i = count - 1; i >= 0; i--) {
                  const d = new Date(curYear, curMonth - i, 1);
                  months.push({
                    key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`,
                    label: `${d.toLocaleString('default', { month: 'short' })} ${d.getFullYear()}`,
                  });
                }
                return {
                  start: `${months[0].key}-01`,
                  end: `${months[months.length - 1].key}-31`,
                  months,
                };
              }
              if (period === 'THIS_M') {
                const ym = `${curYear}-${pad(curMonth + 1)}`;
                return { start: `${ym}-01`, end: `${ym}-31`, months: [] };
              }
              if (period === 'PREV_M') {
                const d = new Date(curYear, curMonth - 1, 1);
                const ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
                return { start: `${ym}-01`, end: `${ym}-31`, months: [] };
              }
              if (period === 'THIS_Q') {
                const qStart = Math.floor(curMonth / 3) * 3;
                return {
                  start: `${curYear}-${pad(qStart + 1)}-01`,
                  end: `${curYear}-${pad(qStart + 3)}-31`,
                  months: [],
                };
              }
              // PREV_Q
              const prevQDate = new Date(curYear, Math.floor(curMonth / 3) * 3 - 3, 1);
              const pqYear = prevQDate.getFullYear();
              const pqStart = prevQDate.getMonth();
              return {
                start: `${pqYear}-${pad(pqStart + 1)}-01`,
                end: `${pqYear}-${pad(pqStart + 3)}-31`,
                months: [],
              };
            };

            // 1. Income & Expense data
            const ieBounds = getDateBounds(iePeriod);
            const rawIncome = ieBasis === 'ACCRUAL' ? analytics.accrualIncome : analytics.cashIncome;
            const rawExp = ieBasis === 'ACCRUAL' ? analytics.accrualExpenses : analytics.cashExpenses;

            const ieMonthly = ieBounds.months.map((m) => {
              const inc = (rawIncome || [])
                .filter((x: any) => String(x.date || '').startsWith(m.key))
                .reduce((s: number, x: any) => s + (Number(x.amount) || 0), 0);
              const exp = (rawExp || [])
                .filter((x: any) => String(x.date || '').startsWith(m.key))
                .reduce((s: number, x: any) => s + (Number(x.amount) || 0), 0);
              return { month: m.label, income: inc, expense: exp };
            });

            const ieTotalIncome = ieMonthly.reduce((s, r) => s + r.income, 0);
            const ieTotalExpense = ieMonthly.reduce((s, r) => s + r.expense, 0);

            // 2. Top Expenses data
            const expBounds = getDateBounds(expPeriod);
            const filteredExpenses = (analytics.accrualExpenses || []).filter(
              (x: any) => (!x.date || (x.date >= expBounds.start && x.date <= expBounds.end)) && Number(x.amount) > 0
            );
            const catTotals = new Map<string, number>();
            filteredExpenses.forEach((x: any) => {
              const cat = (x.category || 'Others').trim();
              catTotals.set(cat, (catTotals.get(cat) || 0) + (Number(x.amount) || 0));
            });
            const sortedCats = Array.from(catTotals.entries())
              .map(([name, value]) => ({ name, value }))
              .sort((a, b) => b.value - a.value);

            const topFive = sortedCats.slice(0, 5);
            const othersSum = sortedCats.slice(5).reduce((s, c) => s + c.value, 0);
            const donutData = othersSum > 0 ? [...topFive, { name: 'Others', value: othersSum }] : topFive;
            const allExpensesTotal = donutData.reduce((s, c) => s + c.value, 0);
            const DONUT_COLORS = ['#10b981', '#f97316', '#0284c7', '#eab308', '#8b5cf6', '#06b6d4'];

            return txModalOpen ? (
              <div className="glass-card rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden w-full">
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setTxModalOpen(false)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Dashboard</span>
                    </button>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Transaction History</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Filter across Income, Expenses, Vendor Bills, Payments, and Refunds
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const filtered = allTxRows.filter((r) => {
                        if (txTypeFilter !== 'ALL' && r.type !== txTypeFilter) return false;
                        if (txCategoryFilter !== 'ALL' && r.category !== txCategoryFilter) return false;
                        if (txFromDate && r.date < txFromDate) return false;
                        if (txToDate && r.date > txToDate) return false;
                        if (txSearch.trim()) {
                          const q = txSearch.trim().toLowerCase();
                          return (
                            String(r.ref).toLowerCase().includes(q) ||
                            String(r.category).toLowerCase().includes(q) ||
                            String(r.description).toLowerCase().includes(q)
                          );
                        }
                        return true;
                      });
                      exportToExcel(`Transactions_${selectedCompany?.code || 'ALL'}`, 'Transactions', filtered);
                    }}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Excel</span>
                  </button>
                </div>

                {/* Filters Bar */}
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search ref #, customer, vendor, description..."
                      value={txSearch}
                      onChange={(e) => setTxSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                    />
                  </div>
                  <select
                    value={txTypeFilter}
                    onChange={(e) => setTxTypeFilter(e.target.value as any)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <option value="ALL">All Types</option>
                    <option value="INCOME">Income (Invoices)</option>
                    <option value="EXPENSE">Expenses &amp; Vendor Bills</option>
                    <option value="PAYMENT">Payments</option>
                    <option value="REFUND">Refunds</option>
                  </select>
                  <select
                    value={txCategoryFilter}
                    onChange={(e) => setTxCategoryFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg max-w-[190px]"
                  >
                    <option value="ALL">All Categories / Entities</option>
                    {Array.from(new Set(allTxRows.map((r) => r.category))).map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={txFromDate}
                    onChange={(e) => setTxFromDate(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                    title="From Date"
                  />
                  <input
                    type="date"
                    value={txToDate}
                    onChange={(e) => setTxToDate(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                    title="To Date"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setTxTypeFilter('ALL');
                      setTxCategoryFilter('ALL');
                      setTxSearch('');
                      setTxFromDate('');
                      setTxToDate('');
                    }}
                    className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Reset
                  </button>
                </div>

                {/* Transactions Table */}
                <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                  {(() => {
                    const filteredTx = allTxRows.filter((r) => {
                      if (txTypeFilter !== 'ALL' && r.type !== txTypeFilter) return false;
                      if (txCategoryFilter !== 'ALL' && r.category !== txCategoryFilter) return false;
                      if (txFromDate && r.date < txFromDate) return false;
                      if (txToDate && r.date > txToDate) return false;
                      if (txSearch.trim()) {
                        const q = txSearch.trim().toLowerCase();
                        return (
                          String(r.invoiceRef || r.ref).toLowerCase().includes(q) ||
                          String(r.bookingRef || '').toLowerCase().includes(q) ||
                          String(r.category).toLowerCase().includes(q) ||
                          String(r.description).toLowerCase().includes(q)
                        );
                      }
                      return true;
                    });
                    return (
                      <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                        <thead className="bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider sticky top-0 border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="p-3.5">Date</th>
                            <th className="p-3.5">Invoice</th>
                            <th className="p-3.5">Booking Ref</th>
                            <th className="p-3.5">Category / Entity</th>
                            <th className="p-3.5">Description</th>
                            <th className="p-3.5">Status</th>
                            <th className="p-3.5 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                          {txLoading ? (
                            <tr>
                              <td colSpan={7} className="p-8 text-center text-slate-400">Loading transaction history...</td>
                            </tr>
                          ) : filteredTx.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="p-8 text-center text-slate-400 italic">No transactions match the selected filters.</td>
                            </tr>
                          ) : (
                            filteredTx.map((r) => (
                              <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                                <td className="p-3.5 font-bold font-mono text-slate-900 dark:text-slate-100 whitespace-nowrap">{r.date}</td>
                                <td className="p-3.5 font-mono font-bold text-sky-600 dark:text-sky-400 whitespace-nowrap">{r.invoiceRef || r.ref}</td>
                                <td className="p-3.5 font-mono font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  {r.bookingRef || '-'}
                                </td>
                                <td className="p-3.5 font-semibold text-slate-900 dark:text-slate-100">{r.category}</td>
                                <td className="p-3.5 text-slate-600 dark:text-slate-300 max-w-[240px] truncate">{r.description}</td>
                                <td className="p-3.5 text-[11px] font-mono text-slate-500">{r.status}</td>
                                <td className="p-3.5 text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                  {r.currency} {Number(r.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    );
                  })()}
                </div>
              </div>
            ) : selectedExpenseVendor ? (() => {
              const vendorBills = companyBills.filter((b: any) => {
                const vName = String(b.vendorName || 'Vendor Bill').trim().toUpperCase();
                const d = String(b.billDate || '').slice(0, 10);
                const inRange = !d || (d >= expBounds.start && d <= expBounds.end);
                return vName === selectedExpenseVendor.toUpperCase() && inRange && (b.status === 'PAID' || Number(b.paidAmount) > 0);
              });
              const vendorTotal = vendorBills.reduce(
                (sum: number, b: any) => sum + (b.status === 'PAID' ? Number(b.totalAmount || 0) : Number(b.paidAmount || 0)),
                0
              );
              return (
                <div className="glass-card p-6 rounded-2xl space-y-4 w-full">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setSelectedExpenseVendor(null)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Top Expenses</span>
                    </button>
                    <div className="text-right">
                      <div className="text-sm font-bold text-slate-900 dark:text-white uppercase">
                        {selectedExpenseVendor}
                      </div>
                      <div className="text-xs text-slate-500">
                        {vendorBills.length} Bill(s) • Total:{' '}
                        <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                          {currency} {vendorTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                      <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="p-3">Date</th>
                          <th className="p-3">Vendor Bill #</th>
                          <th className="p-3">Order / Invoice #</th>
                          <th className="p-3">Items / Description</th>
                          <th className="p-3 text-center">Status</th>
                          <th className="p-3 text-right">Amount</th>
                          <th className="p-3 text-right">Paid</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                        {vendorBills.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="p-6 text-center text-slate-400 italic">
                              No bills found for {selectedExpenseVendor}.
                            </td>
                          </tr>
                        ) : (
                          vendorBills.map((b: any) => (
                            <tr key={b._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="p-3 whitespace-nowrap font-mono">{b.billDate || '-'}</td>
                              <td className="p-3 whitespace-nowrap font-mono font-bold text-sky-600 dark:text-sky-400">
                                {b.billNumber || '-'}
                              </td>
                              <td className="p-3 whitespace-nowrap font-mono font-semibold text-slate-800 dark:text-slate-200">
                                {b.orderNumber || '-'}
                              </td>
                              <td className="p-3 text-slate-600 dark:text-slate-300">
                                {Array.isArray(b.items) && b.items.length > 0
                                  ? b.items.map((it: any) => it.itemName || it.description || 'Item').join(', ')
                                  : b.notes || '-'}
                              </td>
                              <td className="p-3 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    b.status === 'PAID'
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                                  }`}
                                >
                                  {b.status || 'PAID'}
                                </span>
                              </td>
                              <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {b.currency || currency} {Number(b.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-3 text-right font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                {b.currency || currency} {Number(b.status === 'PAID' ? b.totalAmount : (b.paidAmount || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })() : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Left Card: Income and Expense */}
                <div className="glass-card p-6 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Income and Expense
                    </h2>
                    <select
                      value={iePeriod}
                      onChange={(e) => setIePeriod(e.target.value as any)}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 focus:outline-none cursor-pointer"
                    >
                      <option value="THIS_FY">This Fiscal Year</option>
                      <option value="PREV_FY">Previous Fiscal Year</option>
                      <option value="LAST_12">Last 12 Months</option>
                      <option value="LAST_6">Last 6 Months</option>
                    </select>
                  </div>

                  {/* Summary Totals + Accrual/Cash Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-6">
                      <div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                          <span>Total Income</span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white font-mono mt-0.5">
                          {currency}{ieTotalIncome.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                          <span>Total Expenses</span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white font-mono mt-0.5">
                          {currency}{ieTotalExpense.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </div>
                    </div>

                    <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setIeBasis('ACCRUAL')}
                        className={`px-3 py-1 transition cursor-pointer ${
                          ieBasis === 'ACCRUAL'
                            ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                            : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        Accrual
                      </button>
                      <button
                        type="button"
                        onClick={() => setIeBasis('CASH')}
                        className={`px-3 py-1 transition cursor-pointer ${
                          ieBasis === 'CASH'
                            ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                            : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        Cash
                      </button>
                    </div>
                  </div>

                  {/* Grouped Bar Chart */}
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={ieMonthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={3}>
                        <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#1e293b' : '#f1f5f9'} vertical={false} />
                        <XAxis
                          dataKey="month"
                          stroke={theme === 'dark' ? '#64748b' : '#94a3b8'}
                          fontSize={10}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          stroke={theme === 'dark' ? '#64748b' : '#94a3b8'}
                          fontSize={10}
                          tickLine={false}
                          axisLine={false}
                          width={48}
                          tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)} K` : `${v}`)}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                            borderColor: theme === 'dark' ? '#334155' : '#e2e8f0',
                            color: theme === 'dark' ? '#ffffff' : '#0f172a',
                            borderRadius: '10px',
                            fontSize: '12px',
                            boxShadow: '0 8px 20px rgba(0,0,0,0.08)',
                          }}
                          formatter={(value: number, name: string) => [
                            `${currency}${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                            name === 'income' ? 'Income' : 'Expenses',
                          ]}
                        />
                        <Bar dataKey="income" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={14} />
                        <Bar dataKey="expense" fill="#ef4444" radius={[3, 3, 0, 0]} maxBarSize={14} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <p className="text-[11px] text-slate-400">
                    * Income and expense values displayed are exclusive of taxes.
                  </p>
                </div>

                {/* Right Card: Top Expenses */}
                <div className="glass-card p-6 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Top Expenses
                    </h2>
                    <select
                      value={expPeriod}
                      onChange={(e) => setExpPeriod(e.target.value as any)}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 bg-transparent border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 focus:outline-none cursor-pointer"
                    >
                      <option value="THIS_FY">This Fiscal Year</option>
                      <option value="THIS_Q">This Quarter</option>
                      <option value="THIS_M">This Month</option>
                      <option value="PREV_FY">Previous Fiscal Year</option>
                      <option value="PREV_Q">Previous Quarter</option>
                      <option value="PREV_M">Previous Month</option>
                      <option value="LAST_6">Last 6 Months</option>
                      <option value="LAST_12">Last 12 Months</option>
                    </select>
                  </div>

                  {donutData.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-xs text-slate-400 italic">
                      No expenses recorded for this period.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center py-2">
                      {/* Donut Chart with Centered Total */}
                      <div className="relative h-56 flex items-center justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={donutData}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              innerRadius={58}
                              outerRadius={84}
                              paddingAngle={2}
                            >
                              {donutData.map((_, idx) => (
                                <Cell key={idx} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip
                              formatter={(value: number) =>
                                `${currency}${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                              }
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-4">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                            All Expenses
                          </span>
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white font-mono mt-0.5">
                            {currency}{allExpensesTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>

                      {/* Right Legend List */}
                      <div className="space-y-2">
                        {donutData.map((item, idx) => (
                          <button
                            key={item.name}
                            type="button"
                            onClick={() => setSelectedExpenseVendor(item.name)}
                            className="w-full flex items-center justify-between gap-2 text-xs p-1.5 -mx-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/60 transition cursor-pointer text-left"
                            title={`Click to view ${item.name} bills`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                              />
                              <span className="truncate text-slate-700 dark:text-slate-300 font-medium">
                                {item.name}
                              </span>
                            </div>
                            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                              {currency}{item.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => openTransactionHistory('ALL', 'ALL')}
                          className="w-full mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline text-left cursor-pointer"
                        >
                          View All Transaction History →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

        </main>
      </div>
    </div>
  );
}
