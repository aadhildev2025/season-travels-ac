'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData, withBasePath } from '@/lib/client-api';
import { exportToExcel } from '@/lib/excel-export';
import { generatePnLStatementPDF, generateReportPDF } from '@/lib/pdf-generator';
import { BarChart3, Download, RefreshCw, FileSpreadsheet } from 'lucide-react';

export default function ReportsPage() {
  const { selectedCompany, selectedFY } = useApp();
  const [reportType, setReportType] = useState<'pnl' | 'staff-sales' | 'customer-outstanding' | 'vendor-outstanding'>('pnl');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const getReportUrl = (type: string) => {
    if (!selectedCompany?._id) return '';
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    return `/api/reports?companyId=${selectedCompany._id}&type=${type}${fyQuery}`;
  };

  const [reportData, setReportData] = useState<any>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return getCachedData(`/api/reports?companyId=${selectedCompany._id}&type=${reportType}${fyQuery}`);
    }
    return null;
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/reports?companyId=${selectedCompany._id}&type=${reportType}${fyQuery}`);
    }
    return false;
  });

  const loadReport = async () => {
    const url = getReportUrl(reportType);
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setReportData(res.data);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadReport();
  }, [selectedCompany, selectedFY, reportType]);

  const handleExportExcel = () => {
    if (!reportData) return;
    if (reportType === 'pnl') {
      const totalRevenue = reportData.revenue?.totalRevenue ?? reportData.totalRevenue ?? 0;
      const directCosts = typeof reportData.directCosts === 'number'
        ? reportData.directCosts
        : (reportData.directCosts?.totalDirectCosts ?? 0);
      const grossProfit = reportData.grossProfit ?? (totalRevenue - directCosts);
      const expensesByCategory = reportData.expenses?.byCategory || reportData.expensesByCategory || {};
      const totalOperatingExpenses = reportData.expenses?.totalExpenses ?? reportData.totalOperatingExpenses ?? 0;
      const netProfit = Math.max(0, reportData.netProfit ?? (grossProfit - totalOperatingExpenses));

      const data = [
        { Category: 'Revenue (Ticket Sales)', Amount: totalRevenue },
        { Category: 'Direct Cost (Airline/Vendor Ticket Cost)', Amount: directCosts },
        { Category: 'Gross Profit', Amount: grossProfit },
        ...Object.entries(expensesByCategory).map(([cat, amt]) => ({
          Category: `Operating Expense: ${cat}`,
          Amount: amt,
        })),
        { Category: 'Total Operating Expenses', Amount: totalOperatingExpenses },
        { Category: 'Net Profit / (Loss)', Amount: netProfit },
      ];
      exportToExcel(`PnL_Statement_${selectedCompany?.code}`, 'PnL', data);
    } else if (reportType === 'customer-outstanding') {
      exportToExcel(`Customer_Outstanding_${selectedCompany?.code}`, 'Outstanding', reportData.records || []);
    } else if (reportType === 'staff-sales') {
      exportToExcel(`Staff_Sales_${selectedCompany?.code}`, 'StaffSales', reportData.staffSales || []);
    }
  };

  const handleExportPDF = async () => {
    if (!reportData || !selectedCompany) return;
    setDownloadingPdf(true);
    try {
      if (reportType === 'pnl') {
        const doc = await generatePnLStatementPDF(reportData, selectedCompany, selectedFY);
        const fileName = `PnL_Statement_${selectedCompany.code || 'STA'}_${selectedFY ? selectedFY.yearLabel : 'ALL'}.pdf`;
        doc.save(fileName);
      } else {
        const doc = await generateReportPDF(reportType, reportData, selectedCompany, selectedFY);
        const fileName = `${reportType}_${selectedCompany.code || 'STA'}.pdf`;
        doc.save(fileName);
      }
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      alert('Error generating PDF report. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-8 space-y-6 flex-1 overflow-y-auto max-w-5xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <BarChart3 className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Financial & Operational Reports Hub</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Real-time Profit & Loss, Staff Sales, and Balances for {selectedCompany?.name}
              </p>
            </div>

            <div className="flex items-center space-x-2.5">
              <button
                onClick={handleExportPDF}
                disabled={downloadingPdf || !reportData}
                className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white text-xs font-semibold rounded-xl shadow-sm shadow-sky-500/20 flex items-center space-x-2 transition cursor-pointer disabled:opacity-50"
                title="Download statement or report as PDF"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingPdf ? 'Generating PDF...' : 'Download as PDF'}</span>
              </button>

              <button
                onClick={handleExportExcel}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 flex items-center space-x-1.5 transition shadow-sm cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Export Report to Excel</span>
              </button>
            </div>
          </div>

          <div className="flex space-x-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            {[
              { id: 'pnl', label: 'Profit & Loss Statement' },
              { id: 'staff-sales', label: 'Sales by Staff' },
              { id: 'customer-outstanding', label: 'Customer Outstanding' },
              { id: 'vendor-outstanding', label: 'Vendor Payables' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setReportType(tab.id as any)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                  reportType === tab.id
                    ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-400">Generating report...</div>
          ) : reportType === 'pnl' && reportData ? (
            (() => {
              const totalRevenue = reportData.revenue?.totalRevenue ?? reportData.totalRevenue ?? 0;
              const directCosts = typeof reportData.directCosts === 'number'
                ? reportData.directCosts
                : (reportData.directCosts?.totalDirectCosts ?? 0);
              const grossProfit = reportData.grossProfit ?? (totalRevenue - directCosts);
              const expensesByCategory = reportData.expenses?.byCategory || reportData.expensesByCategory || {};
              const totalOperatingExpenses = reportData.expenses?.totalExpenses ?? reportData.totalOperatingExpenses ?? 0;
              const netProfit = Math.max(0, reportData.netProfit ?? (grossProfit - totalOperatingExpenses));

              return (
                <div className="glass-card p-8 rounded-2xl space-y-6 relative">
                  {/* Quick Card Action: Download PDF */}
                  <div className="flex justify-end -mb-3">
                    <button
                      type="button"
                      onClick={handleExportPDF}
                      disabled={downloadingPdf}
                      className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800 text-xs font-bold flex items-center space-x-1.5 hover:bg-sky-100 dark:hover:bg-sky-900 transition shadow-2xs cursor-pointer disabled:opacity-50"
                      title="Download P&L Statement PDF"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{downloadingPdf ? 'Saving PDF...' : 'Download PDF'}</span>
                    </button>
                  </div>

                  {/* Statement Header with Company Logo */}
                  <div className="border-b border-slate-200 dark:border-slate-800 pb-5 text-center flex flex-col items-center">
                    <div className="mb-1 inline-flex items-center justify-center">
                      <img
                        src={withBasePath('/images/logo_red_white.png')}
                        alt="Season Travels"
                        className="w-full max-w-[280px] sm:max-w-[360px] md:max-w-[390px] h-auto object-contain dark:bg-white/95 dark:p-2 dark:rounded-xl"
                      />
                    </div>
                    <div className="text-base sm:text-lg font-extrabold text-sky-600 dark:text-sky-400 uppercase tracking-widest mt-0.5">
                      STATEMENT OF PROFIT & LOSS
                    </div>
                    <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">
                      <span>Currency: <strong className="text-slate-900 dark:text-white font-mono">{reportData.currency}</strong></span>
                      <span className="mx-2 text-slate-300 dark:text-slate-600">•</span>
                      <span>Financial Period: <strong className="text-slate-900 dark:text-white">{selectedFY ? `FY ${selectedFY.yearLabel}` : 'All Financial Years'}</strong></span>
                    </div>
                  </div>

                  <div className="space-y-4 text-xs">
                    <div>
                      <div className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">Operating Revenue</div>
                      <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800/60 font-semibold">
                        <span>Ticket Sales Revenue</span>
                        <span className="font-mono text-slate-900 dark:text-slate-100">{reportData.currency} {totalRevenue.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800/60 text-slate-500 dark:text-slate-400">
                        <span>Less: Airline & Vendor Ticket Costs</span>
                        <span className="font-mono">({reportData.currency} {directCosts.toLocaleString()})</span>
                      </div>
                      <div className="flex justify-between py-2.5 font-bold text-sm bg-slate-100 dark:bg-slate-800/60 px-3 rounded-lg mt-1">
                        <span className="text-slate-900 dark:text-white">Gross Profit</span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400">{reportData.currency} {grossProfit.toLocaleString()}</span>
                      </div>
                    </div>

                    <div>
                      <div className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">Operating Expenses</div>
                      {Object.entries(expensesByCategory).length === 0 ? (
                        <div className="py-2 text-slate-400 italic">No operating expenses recorded for this period.</div>
                      ) : (
                        Object.entries(expensesByCategory).map(([category, amount]: [string, any]) => (
                          <div key={category} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/40 text-slate-600 dark:text-slate-300">
                            <span>{category}</span>
                            <span className="font-mono">{reportData.currency} {Number(amount).toLocaleString()}</span>
                          </div>
                        ))
                      )}
                      <div className="flex justify-between py-2 border-b border-slate-200 dark:border-slate-800 font-semibold text-slate-700 dark:text-slate-300 mt-1">
                        <span>Total Operating Expenses</span>
                        <span className="font-mono text-red-500">({reportData.currency} {totalOperatingExpenses.toLocaleString()})</span>
                      </div>
                    </div>

                    <div className={`flex justify-between py-3.5 font-extrabold text-base px-4 rounded-xl ${
                      netProfit < 0
                        ? 'bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30'
                        : 'bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30'
                    }`}>
                      <span className="text-slate-900 dark:text-white">
                        {netProfit < 0 ? 'Net Loss' : 'Net Profit'}
                      </span>
                      <span className={`font-mono ${netProfit < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {netProfit < 0
                          ? `(${reportData.currency} ${Math.abs(netProfit).toLocaleString()})`
                          : `${reportData.currency} ${netProfit.toLocaleString()}`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : reportType === 'customer-outstanding' && reportData ? (
            <div className="glass-card rounded-2xl overflow-hidden">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-4">Customer ID</th>
                    <th className="p-4">Customer Name</th>
                    <th className="p-4">Mobile</th>
                    <th className="p-4 text-right">Outstanding Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                  {(reportData.records || []).map((r: any) => (
                    <tr key={r.customerId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-mono font-bold text-sky-600 dark:text-sky-400">{r.customerId}</td>
                      <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">{r.fullName}</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">{r.mobile}</td>
                      <td className="p-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                        {selectedCompany?.defaultCurrency} {r.outstandingAmount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : reportType === 'staff-sales' && reportData ? (
            <div className="glass-card rounded-2xl overflow-hidden">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-4">Staff Member</th>
                    <th className="p-4 text-center">Tickets Sold</th>
                    <th className="p-4 text-right">Total Revenue</th>
                    <th className="p-4 text-right">Total Profit Generated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                  {(reportData.staffSales || []).map((s: any) => (
                    <tr key={s.staffName} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">{s.staffName}</td>
                      <td className="p-4 text-center font-mono font-bold text-slate-700 dark:text-slate-300">{s.ticketsCount}</td>
                      <td className="p-4 text-right font-mono text-slate-900 dark:text-slate-100">{selectedCompany?.defaultCurrency} {s.totalSales.toLocaleString()}</td>
                      <td className="p-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {selectedCompany?.defaultCurrency} {s.totalProfit.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-slate-400 italic">No report data found.</div>
          )}
        </main>
      </div>
    </div>
  );
}
