'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { AllCountryInvoicesSection } from '@/components/invoices/AllCountryInvoicesSection';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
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
  RefreshCw
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Dot
} from 'recharts';

export default function DashboardPage() {
  const router = useRouter();
  const { user, selectedCompany, selectedFY, theme, isLoading: authLoading } = useApp();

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
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyId = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/reports?companyId=${selectedCompany._id}&type=dashboard${fyId}`);
    }
    return true;
  });

  const loadDashboardData = async () => {
    const url = getDashboardUrl();
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }

    const res = await fetchApi(url);

    if (res.success) {
      setMetrics(res.data);
    }
    setLoading(false);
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
          <main className="p-8 space-y-8 flex-1 overflow-y-auto flex items-center justify-center">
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

        <main className="p-8 space-y-8 flex-1 overflow-y-auto">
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
                Air Ticketing, Sales, Quotation & Accounting Dashboard | FY: {selectedFY ? `FY ${selectedFY.yearLabel} (${selectedFY.status})` : 'All Years'}
              </p>
            </div>

            <button
              onClick={loadDashboardData}
              className="flex items-center space-x-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl border border-white/20 transition self-start md:self-auto shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Metrics</span>
            </button>
          </div>

          {/* Metric Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="glass-card p-5 rounded-2xl space-y-2">
              <div className="flex justify-between items-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <span>Today's Sales</span>
                <DollarSign className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {currency} {(metrics?.todaySales || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold flex items-center">
                <ArrowUpRight className="w-3.5 h-3.5 mr-1" /> Verified DB Sales
              </div>
            </div>

            <div className="glass-card p-5 rounded-2xl space-y-2">
              <div className="flex justify-between items-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <span>Monthly Revenue</span>
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {currency} {(metrics?.monthlySales || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                Total Revenue: {currency} {(metrics?.totalRevenue || 0).toLocaleString()}
              </div>
            </div>

            <div className="glass-card p-5 rounded-2xl space-y-2">
              <div className="flex justify-between items-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <span>{(metrics?.netProfit || 0) < 0 ? 'Net Loss' : 'Net Profit'}</span>
                {(metrics?.netProfit || 0) < 0 ? (
                  <TrendingDown className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                ) : (
                  <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                )}
              </div>
              <div className={`text-2xl font-extrabold ${(metrics?.netProfit || 0) < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {(metrics?.netProfit || 0) < 0
                  ? `(${currency} ${Math.abs(metrics?.netProfit || 0).toLocaleString()})`
                  : `${currency} ${(metrics?.netProfit || 0).toLocaleString()}`}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Gross Profit: {currency} {(metrics?.grossProfit || 0).toLocaleString()}
              </div>
            </div>

            <div className="glass-card p-5 rounded-2xl space-y-2">
              <div className="flex justify-between items-center text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <span>Customer Outstanding</span>
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                {currency} {(metrics?.customerOutstanding || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Vendor Payable: {currency} {(metrics?.vendorOutstanding || 0).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Secondary KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center space-x-3 shadow-sm">
              <Ticket className="w-8 h-8 text-sky-600 dark:text-sky-400 p-1.5 bg-sky-50 dark:bg-sky-500/10 rounded-xl" />
              <div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100">{metrics?.ticketsSold || 0}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Tickets Sold</div>
              </div>
            </div>

            <div className="p-4 bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-center space-x-3 shadow-sm">
              <FileText className="w-8 h-8 text-indigo-600 dark:text-indigo-400 p-1.5 bg-indigo-50 dark:bg-indigo-500/10 rounded-xl" />
              <div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100">{metrics?.pendingQuotations || 0}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Pending Quotations</div>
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
              <Building className="w-8 h-8 text-purple-600 dark:text-purple-400 p-1.5 bg-purple-50 dark:bg-purple-500/10 rounded-xl" />
              <div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100">{metrics?.vendorsCount || 0}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Registered Vendors</div>
              </div>
            </div>
          </div>

          {/* Dedicated All-Country Invoices Section (Visible to Logged-in User) */}
          <AllCountryInvoicesSection />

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

            {/* Recent Invoices */}
            <div className="glass-card p-6 rounded-2xl space-y-4">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                Recent Invoices
              </h2>
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {(metrics?.recentInvoices || []).length === 0 ? (
                  <div className="text-xs text-slate-400 italic py-4">No recent invoices for this company.</div>
                ) : (
                  (metrics.recentInvoices || []).map((inv: any) => (
                    <div key={inv._id} className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs">
                      <div>
                        <div className="font-bold text-sky-600 dark:text-sky-400">{inv.invoiceNumber}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">{inv.invoiceDate}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{inv.currency} {inv.totalAmount.toLocaleString()}</div>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                          inv.paymentStatus === 'PAID' ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400' : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400'
                        }`}>
                          {inv.paymentStatus}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
