'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, withBasePath } from '@/lib/client-api';
import { getAirlineLogoUrl } from '@/lib/countries';
import { exportToExcel } from '@/lib/excel-export';
import { generatePnLStatementPDF, generateReportPDF, generateStatementPDF } from '@/lib/pdf-generator';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  ArrowLeft,
  ChevronRight,
  Calendar,
  FileText,
  FolderOpen,
} from 'lucide-react';

type ReportTab = 'pnl' | 'vendor-purchases' | 'staff-sales' | 'customer-sales' | 'item-sales';
type DatePreset =
  | 'THIS_WEEK'
  | 'PREVIOUS_MONTH'
  | 'LAST_6_MONTHS'
  | 'THIS_YEAR'
  | 'PREVIOUS_YEAR'
  | 'CUSTOM';

function computeDateRange(preset: DatePreset, customStart: string, customEnd: string) {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = now.getMonth();
  const fmt = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  if (preset === 'THIS_WEEK') {
    const dayOfWeek = now.getDay();
    const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const start = new Date(now);
    start.setDate(now.getDate() - diffToMon);
    return { startDate: fmt(start), endDate: fmt(now), label: 'This Week' };
  }
  if (preset === 'PREVIOUS_MONTH') {
    const start = new Date(yyyy, mm - 1, 1);
    const end = new Date(yyyy, mm, 0);
    return { startDate: fmt(start), endDate: fmt(end), label: 'Previous Month' };
  }
  if (preset === 'LAST_6_MONTHS') {
    const start = new Date(yyyy, mm - 5, 1);
    return { startDate: fmt(start), endDate: fmt(now), label: 'Last 6 Months' };
  }
  if (preset === 'PREVIOUS_YEAR') {
    return {
      startDate: `${yyyy - 1}-01-01`,
      endDate: `${yyyy - 1}-12-31`,
      label: `Previous Year (${yyyy - 1})`,
    };
  }
  if (preset === 'CUSTOM') {
    return {
      startDate: customStart || '',
      endDate: customEnd || '',
      label:
        customStart || customEnd
          ? `${customStart || '...'} to ${customEnd || '...'}`
          : 'Custom Range',
    };
  }
  return {
    startDate: `${yyyy}-01-01`,
    endDate: `${yyyy}-12-31`,
    label: `This Year (${yyyy})`,
  };
}

export default function ReportsPage() {
  const { selectedCompany, selectedFY } = useApp();
  const [reportType, setReportType] = useState<ReportTab | null>(null);
  const [datePreset, setDatePreset] = useState<DatePreset>('THIS_YEAR');
  const [customStart, setCustomStart] = useState(() => `${new Date().getFullYear()}-01-01`);
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().split('T')[0]);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);

  // Inline drill-down states (open within the same report panel, never a separate modal)
  const [selectedIncomeCat, setSelectedIncomeCat] = useState<any | null>(null);
  const [selectedVendor, setSelectedVendor] = useState<any | null>(null);
  const [selectedStaff, setSelectedStaff] = useState<any | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [selectedItem, setSelectedItem] = useState<any | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<any | null>(null);

  const dateRange = useMemo(
    () => computeDateRange(datePreset, customStart, customEnd),
    [datePreset, customStart, customEnd]
  );

  const clearDrillDown = () => {
    setSelectedIncomeCat(null);
    setSelectedVendor(null);
    setSelectedStaff(null);
    setSelectedCustomer(null);
    setSelectedItem(null);
    setSelectedEntry(null);
  };

  useEffect(() => {
    clearDrillDown();
  }, [reportType, selectedCompany?._id]);

  const loadReport = async () => {
    if (!selectedCompany?._id || !reportType) return;
    if (datePreset === 'CUSTOM' && (!dateRange.startDate || !dateRange.endDate)) return;

    setLoading(true);
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    const dateQuery =
      (dateRange.startDate ? `&startDate=${encodeURIComponent(dateRange.startDate)}` : '') +
      (dateRange.endDate ? `&endDate=${encodeURIComponent(dateRange.endDate)}` : '');

    const res = await fetchApi(
      `/api/reports?companyId=${selectedCompany._id}&type=${reportType}${fyQuery}${dateQuery}`
    );
    if (res.success) {
      setReportData(res.data);
      if (selectedVendor) {
        const list: any[] =
          res.data?.vendorExpenses || res.data?.expenses?.vendorDetails || [];
        const matched = list.find(
          (v: any) =>
            (v.vendorName || '').toUpperCase() ===
            (selectedVendor.vendorName || '').toUpperCase()
        );
        setSelectedVendor(matched || null);
      }
      if (selectedStaff) {
        const matched = (res.data?.staffSales || []).find(
          (s: any) => s.staffName === selectedStaff.staffName
        );
        setSelectedStaff(matched || null);
      }
      if (selectedCustomer) {
        const matched = (res.data?.customerSales || []).find(
          (c: any) => c.customerName === selectedCustomer.customerName
        );
        setSelectedCustomer(matched || null);
      }
      if (selectedItem) {
        const matched = (res.data?.itemSales || []).find(
          (i: any) => i.itemName === selectedItem.itemName
        );
        setSelectedItem(matched || null);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    loadReport();
  }, [selectedCompany?._id, selectedFY?._id, reportType, dateRange.startDate, dateRange.endDate]);

  const currency = reportData?.currency || selectedCompany?.defaultCurrency || 'SEK';

  const handleExportExcel = () => {
    if (!reportData) return;
    if (reportType === 'pnl') {
      const totalRevenue = reportData.revenue?.totalRevenue ?? 0;
      const directCosts = reportData.directCosts?.totalDirectCosts ?? 0;
      const grossProfit = reportData.grossProfit ?? totalRevenue - directCosts;
      const expensesByCategory = reportData.expenses?.byCategory || {};
      const totalOperatingExpenses = reportData.expenses?.totalExpenses ?? 0;
      const netProfit = reportData.netProfit ?? grossProfit - totalOperatingExpenses;

      const data = [
        { Category: 'Revenue (Ticket Sales)', Amount: totalRevenue },
        { Category: 'Direct Cost (Refunds)', Amount: directCosts },
        { Category: 'Gross Profit', Amount: grossProfit },
        ...Object.entries(expensesByCategory).map(([cat, amt]) => ({
          Category: `Expense: ${cat}`,
          Amount: amt,
        })),
        { Category: 'Total Operating Expenses', Amount: totalOperatingExpenses },
        { Category: 'Net Profit / (Loss)', Amount: netProfit },
      ];
      exportToExcel(`PnL_Statement_${selectedCompany?.code}`, 'PnL', data);
    } else if (reportType === 'staff-sales') {
      const rows = (reportData.staffSales || []).map((s: any) => ({
        Staff: s.staffName,
        Invoices: s.invoiceCount,
        Tickets: s.ticketsCount,
        TotalSales: s.totalSales,
        Profit: s.totalProfit,
      }));
      exportToExcel(`Sales_By_Staff_${selectedCompany?.code}`, 'StaffSales', rows);
    } else if (reportType === 'customer-sales') {
      const rows = (reportData.customerSales || []).map((c: any) => ({
        CustomerID: c.customerId,
        CustomerName: c.customerName,
        Invoices: c.invoiceCount,
        TotalSales: c.totalSales,
        TotalPaid: c.totalPaid,
        BalanceDue: c.balanceDue,
      }));
      exportToExcel(`Sales_By_Customer_${selectedCompany?.code}`, 'CustomerSales', rows);
    } else if (reportType === 'vendor-purchases') {
      const rows = (reportData?.vendorExpenses || []).map((v: any) => ({
        Vendor: v.vendorName,
        Bills: v.billCount,
        TotalPurchases: v.totalAmount,
        PaidAmount: v.paidAmount,
        BalanceDue: Math.max(0, Number(v.totalAmount || 0) - Number(v.paidAmount || 0)),
      }));
      exportToExcel(`Purchase_By_Vendor_${selectedCompany?.code}`, 'PurchaseByVendor', rows);
    } else if (reportType === 'item-sales') {
      const rows = (reportData.itemSales || []).map((it: any) => ({
        Item: it.itemName,
        QuantitySold: it.quantitySold,
        Invoices: it.invoiceCount,
        TotalSales: it.totalSales,
      }));
      exportToExcel(`Sales_By_Item_${selectedCompany?.code}`, 'ItemSales', rows);
    }
  };

  const handleExportPDF = async () => {
    if (!reportData || !selectedCompany || !reportType) return;
    setDownloadingPdf(true);
    try {
      if (reportType === 'pnl') {
        if (selectedVendor) {
          const bills: any[] = Array.isArray(selectedVendor.bills) ? selectedVendor.bills : [];
          let runningBal = 0;
          const statementLines: any[] = [];
          bills
            .slice()
            .sort((a, b) => String(a.billDate || '').localeCompare(String(b.billDate || '')))
            .forEach((b) => {
              const amt = Number(b.totalAmount || 0);
              const paid = Number(b.paidAmount || 0);
              runningBal += amt;
              const itemsDesc = Array.isArray(b.items) ? b.items.map((x: any) => x.itemName).filter(Boolean).join(', ') : '';
              statementLines.push({
                date: b.billDate || '-',
                transactionType: 'Bill',
                details: [b.billNumber || b.orderNumber, itemsDesc, b.dueDate ? `due on ${b.dueDate}` : ''].filter(Boolean).join(' - '),
                amount: amt,
                payments: 0,
                balance: runningBal,
              });
              if (paid > 0) {
                runningBal = Math.max(0, runningBal - paid);
                statementLines.push({
                  date: b.billDate || '-',
                  transactionType: 'Payment Made',
                  details: `${b.billNumber || ''}\n${b.currency || currency} ${paid.toLocaleString('en-US', { minimumFractionDigits: 2 })} for payment of ${b.orderNumber || b.billNumber || '-'}`.trim(),
                  amount: 0,
                  payments: paid,
                  balance: runningBal,
                });
              }
            });
          const doc = generateStatementPDF(
            'STATEMENT OF ACCOUNTS',
            {
              vendorName: selectedVendor.vendorName,
              vendorId: selectedVendor.vendorId || '-',
              periodLabel: `${dateRange.startDate} To ${dateRange.endDate}`,
              openingBalance: 0,
              billedAmount: Number(selectedVendor.totalAmount || 0),
              paidAmount: Number(selectedVendor.paidAmount || 0),
              balanceDue: Math.max(0, Number(selectedVendor.totalAmount || 0) - Number(selectedVendor.paidAmount || 0)),
            },
            selectedCompany,
            statementLines,
            currency
          );
          doc.save(`Vendor_Statement_${(selectedVendor.vendorName || 'Vendor').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
        } else if (selectedIncomeCat) {
          const doc = await generateReportPDF(
            'income-category-detail',
            { ...selectedIncomeCat, currency, periodLabel: dateRange.label },
            selectedCompany,
            selectedFY
          );
          doc.save(`${selectedIncomeCat.label || 'Income'}_${dateRange.label}.pdf`);
        } else {
          const doc = await generatePnLStatementPDF(reportData, selectedCompany, selectedFY);
          doc.save('Profit & Loss Statement.pdf');
        }
      } else if (reportType === 'vendor-purchases') {
        if (selectedVendor) {
          const bills: any[] = Array.isArray(selectedVendor.bills) ? selectedVendor.bills : [];
          let runningBal = 0;
          const statementLines: any[] = [];
          bills
            .slice()
            .sort((a, b) => String(a.billDate || '').localeCompare(String(b.billDate || '')))
            .forEach((b) => {
              const amt = Number(b.totalAmount || 0);
              const paid = Number(b.paidAmount || 0);
              runningBal += amt;
              const itemsDesc = Array.isArray(b.items) ? b.items.map((x: any) => x.itemName).filter(Boolean).join(', ') : '';
              statementLines.push({
                date: b.billDate || '-',
                transactionType: 'Bill',
                details: [b.billNumber || b.orderNumber, itemsDesc, b.dueDate ? `due on ${b.dueDate}` : ''].filter(Boolean).join(' - '),
                amount: amt,
                payments: 0,
                balance: runningBal,
              });
              if (paid > 0) {
                runningBal = Math.max(0, runningBal - paid);
                statementLines.push({
                  date: b.billDate || '-',
                  transactionType: 'Payment Made',
                  details: `${b.billNumber || ''}\n${b.currency || currency} ${paid.toLocaleString('en-US', { minimumFractionDigits: 2 })} for payment of ${b.orderNumber || b.billNumber || '-'}`.trim(),
                  amount: 0,
                  payments: paid,
                  balance: runningBal,
                });
              }
            });
          const doc = generateStatementPDF(
            'STATEMENT OF ACCOUNTS',
            {
              vendorName: selectedVendor.vendorName,
              vendorId: selectedVendor.vendorId || '-',
              periodLabel: `${dateRange.startDate} To ${dateRange.endDate}`,
              openingBalance: 0,
              billedAmount: Number(selectedVendor.totalAmount || 0),
              paidAmount: Number(selectedVendor.paidAmount || 0),
              balanceDue: Math.max(0, Number(selectedVendor.totalAmount || 0) - Number(selectedVendor.paidAmount || 0)),
            },
            selectedCompany,
            statementLines,
            currency
          );
          doc.save(`Vendor_Statement_${(selectedVendor.vendorName || 'Vendor').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
        } else {
          const doc = await generateReportPDF('vendor-purchases', { ...reportData, periodLabel: dateRange.label }, selectedCompany, selectedFY);
          doc.save(`Purchase_By_Vendor_${selectedCompany.code || 'STA'}_${datePreset}.pdf`);
        }
      } else if (reportType === 'staff-sales' && selectedStaff) {
        const doc = await generateReportPDF(
          'staff-detail',
          { ...selectedStaff, currency, periodLabel: dateRange.label },
          selectedCompany,
          selectedFY
        );
        doc.save(`Sales_By_Staff_${(selectedStaff.staffName || 'Staff').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
      } else if (reportType === 'customer-sales' && selectedCustomer) {
        const doc = await generateReportPDF(
          'customer-detail',
          { ...selectedCustomer, currency, periodLabel: dateRange.label },
          selectedCompany,
          selectedFY
        );
        doc.save(`Sales_By_Customer_${(selectedCustomer.customerName || 'Customer').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
      } else if (reportType === 'item-sales' && selectedItem) {
        const doc = await generateReportPDF(
          'item-detail',
          { ...selectedItem, currency, periodLabel: dateRange.label },
          selectedCompany,
          selectedFY
        );
        doc.save(`Sales_By_Item_${(selectedItem.itemName || 'Item').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
      } else {
        const doc = await generateReportPDF(reportType, { ...reportData, periodLabel: dateRange.label }, selectedCompany, selectedFY);
        const fileName = `${reportType}_${selectedCompany.code || 'STA'}_${datePreset}.pdf`;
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

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto max-w-6xl w-full">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <BarChart3 className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Financial & Operational Reports Hub</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Real-time Profit & Loss, Purchase by Vendor, Staff Sales, Customer Sales Summary, and Item Sales for {selectedCompany?.name}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleExportPDF}
                disabled={downloadingPdf || !reportData}
                className="px-3.5 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white text-xs font-semibold rounded-xl shadow-sm shadow-sky-500/20 flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
              </button>

              <button
                onClick={handleExportExcel}
                disabled={!reportData}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 flex items-center space-x-1.5 transition shadow-sm cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Export Excel</span>
              </button>
            </div>
          </div>

          {/* When no report is opened yet: show ONLY the File-Explorer vertical list */}
          {!reportType ? (
            <div className="max-w-md glass-card rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="px-4 py-3 bg-slate-100/80 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 flex items-center space-x-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <FolderOpen className="w-4 h-4 text-sky-500" />
                <span>Reports</span>
              </div>
              <div className="p-2 flex flex-col space-y-1">
                {[
                  { id: 'pnl', label: 'Profit & Loss' },
                  { id: 'vendor-purchases', label: 'Purchase by Vendor' },
                  { id: 'staff-sales', label: 'Sales by Staff' },
                  { id: 'customer-sales', label: 'Sales by Customer' },
                  { id: 'item-sales', label: 'Sales by Item' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setReportData(null);
                      setReportType(tab.id as ReportTab);
                    }}
                    className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-800/70 transition cursor-pointer text-left group"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <FileText className="w-4 h-4 shrink-0 text-sky-500" />
                      <span className="truncate group-hover:text-sky-600 dark:group-hover:text-sky-400">{tab.label}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-sky-500" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* Top Back + Date Filter Bar when a report is open */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center space-x-3">
                  <button
                    type="button"
                    onClick={() => {
                      clearDrillDown();
                      setReportType(null);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Reports</span>
                  </button>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Period: <span className="text-slate-800 dark:text-slate-200 font-bold">{dateRange.label}</span>
                  </div>
                </div>

                {/* Date Filter Dropdown + Custom Pickers */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center space-x-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5">
                    <Calendar className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <select
                      value={datePreset}
                      onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                      className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                    >
                      <option value="THIS_WEEK">This Week</option>
                      <option value="PREVIOUS_MONTH">Previous Month</option>
                      <option value="LAST_6_MONTHS">Last 6 Months</option>
                      <option value="THIS_YEAR">This Year</option>
                      <option value="PREVIOUS_YEAR">Previous Year</option>
                      <option value="CUSTOM">Custom</option>
                    </select>
                  </div>

                  {datePreset === 'CUSTOM' && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                        className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                      <span className="text-xs text-slate-400">to</span>
                      <input
                        type="date"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                        className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="w-full">

          {loading || !reportData ? (
            <div className="p-12 text-center text-slate-400 text-xs">Generating report...</div>
          ) : selectedEntry ? (
            /* Inline Document Paper Summary (matching Quotation/Invoice Summary UI) */
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedEntry(null)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{selectedEntry.backLabel || 'Back'}</span>
                </button>
              </div>

              <div className="relative bg-white text-slate-900 rounded-2xl shadow-lg border border-slate-200 p-8 sm:p-12 max-w-4xl mx-auto overflow-hidden font-sans">
                {selectedEntry.status && (
                  <div className="absolute top-0 left-0 w-36 h-36 overflow-hidden pointer-events-none z-10">
                    <div
                      className={`text-white font-bold text-[10px] uppercase tracking-widest py-1.5 text-center transform -rotate-45 -translate-x-10 translate-y-7 shadow-md w-48 ${
                        selectedEntry.status === 'PAID'
                          ? 'bg-emerald-500'
                          : selectedEntry.status === 'REFUNDED'
                          ? 'bg-rose-500'
                          : 'bg-sky-500'
                      }`}
                    >
                      {selectedEntry.status}
                    </div>
                  </div>
                )}

                {/* Document Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b border-slate-200 pb-8">
                  <div className="text-xs text-slate-600 space-y-1 max-w-md pl-4 sm:pl-6">
                    <div className="font-bold text-slate-900 text-sm">Season Travels</div>
                    <div>Sweden, Denmark, Italy, UAE and Sri Lanka</div>
                    <div>Njalsgade 21F, 2 Copenhagen S 2300</div>
                    <div className="font-mono">eu@seasontravels.com</div>
                    <div className="font-mono">+46 737887845 &nbsp; +39 0599127871</div>
                  </div>

                  <div className="text-right space-y-2 shrink-0">
                    <div className="font-mono font-black text-slate-900 text-sm">
                      {selectedEntry.kind === 'BILL' ? 'VENDOR BILL' : 'ORDER NO'} : {selectedEntry.refNumber || '-'}
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block uppercase font-bold tracking-wider">
                        {selectedEntry.kind === 'BILL' ? 'Total Bill' : 'Total Amount'}
                      </span>
                      <span className="text-lg font-black font-mono text-sky-600">
                        {selectedEntry.currency || currency}{' '}
                        {Number(selectedEntry.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bill To / Bill From & Meta Section */}
                <div className="py-6 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                      {selectedEntry.kind === 'BILL' ? 'Bill From' : 'Bill To'}
                    </span>
                    <div className="font-bold text-sky-600 text-sm uppercase">
                      {selectedEntry.partyName || '-'}
                    </div>
                  </div>

                  <div className="grid grid-cols-[auto_auto] gap-x-4 gap-y-2 text-xs font-mono justify-start sm:justify-end">
                    <span className="text-slate-500 text-right">DATE :</span>
                    <span className="font-bold text-slate-900 text-left">{selectedEntry.date || '-'}</span>
                    {selectedEntry.kind === 'BILL' ? (
                      <>
                        <span className="text-slate-500 text-right">ORDER NO :</span>
                        <span className="font-bold text-slate-900 text-left">{selectedEntry.orderNumber || '-'}</span>
                      </>
                    ) : (
                      <>
                        <span className="text-slate-500 text-right">BOOKING RF. :</span>
                        <span className="font-bold text-slate-900 text-left">{selectedEntry.bookingReference || '-'}</span>
                      </>
                    )}
                    <span className="text-slate-500 text-right">STATUS :</span>
                    <span className="font-bold text-slate-900 text-left">{selectedEntry.status || '-'}</span>
                  </div>
                </div>

                {/* Items Table */}
                {Array.isArray(selectedEntry.items) && selectedEntry.items.length > 0 && (
                  <div className="py-6 border-b border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-900 text-white uppercase text-[10px] tracking-wider">
                          <th className="py-3 px-4 rounded-l-lg">Flight / Service Details</th>
                          <th className="py-3 px-4 text-center">Quantity</th>
                          <th className="py-3 px-4 text-right">Rate</th>
                          <th className="py-3 px-4 text-right rounded-r-lg">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedEntry.items.map((it: any, idx: number) => {
                          const qty = Number(it.quantity) || 1;
                          const total = Number(it.total ?? (Number(it.unitPrice ?? it.rate ?? 0) * qty)) || 0;
                          const rate = Number(it.unitPrice ?? it.rate ?? (qty > 0 ? total / qty : total)) || 0;
                          const title = it.airlineName || it.itemName || it.title || 'Item';
                          const desc = it.description && it.description !== title ? it.description : '';
                          const firstTok = String(title).trim().split(/\s+/)[0]?.toUpperCase() || '';
                          const logoUrl =
                            it.imageUrl ||
                            it.logoUrl ||
                            getAirlineLogoUrl(it.airlineCode || (/^[A-Z]{2}$/.test(firstTok) ? firstTok : ''));

                          return (
                            <tr key={idx}>
                              <td className="py-4 px-4">
                                <div className="flex items-start space-x-3">
                                  {logoUrl && (
                                    <img
                                      src={logoUrl}
                                      alt={title}
                                      className="w-9 h-9 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                                    />
                                  )}
                                  <div>
                                    <div className="font-bold text-slate-900">{title}</div>
                                    {desc && (
                                      <div className="text-[11px] text-slate-500 whitespace-pre-line mt-0.5">{desc}</div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-4 px-4 text-center font-mono text-slate-700">{qty}</td>
                              <td className="py-4 px-4 text-right font-mono text-slate-700">
                                {rate.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="py-4 px-4 text-right font-mono font-bold text-slate-900">
                                {total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Notes & Totals Footer */}
                <div className="pt-6 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                  <div className="text-slate-600">
                    {selectedEntry.notes ? (
                      <>
                        <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider mb-1">Notes</div>
                        <div className="whitespace-pre-line">{selectedEntry.notes}</div>
                      </>
                    ) : null}
                  </div>
                  <div className="space-y-2 sm:ml-auto sm:w-64 font-mono">
                    <div className="flex justify-between text-slate-600">
                      <span>Sub Total</span>
                      <span>
                        {selectedEntry.currency || currency}{' '}
                        {Number(selectedEntry.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between text-emerald-600 font-semibold">
                      <span>Paid</span>
                      <span>
                        {selectedEntry.currency || currency}{' '}
                        {Number(selectedEntry.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between font-black text-slate-900 text-sm pt-2 border-t border-slate-200 bg-slate-50 px-2.5 py-2 rounded-lg">
                      <span>Balance Due</span>
                      <span>
                        {selectedEntry.currency || currency}{' '}
                        {Number(selectedEntry.outstandingAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : reportType === 'pnl' && reportData ? (
            selectedIncomeCat ? (
              /* Inline Income Category Details (AIR TICKETS / HOTELS / REFUND / VISA) */
              <div className="glass-card p-6 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedIncomeCat(null)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Profit & Loss</span>
                  </button>
                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-900 dark:text-white uppercase">
                      Income: {selectedIncomeCat.label}
                    </div>
                    <div className="text-xs text-slate-500">
                      {selectedIncomeCat.count} Record(s) • Total:{' '}
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {currency} {Number(selectedIncomeCat.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                    <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-3">Date</th>
                        <th className="p-3">Invoice / Ref #</th>
                        <th className="p-3">Booking Ref</th>
                        <th className="p-3">Customer</th>
                        <th className="p-3">Description</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                      {(selectedIncomeCat.entries || []).length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-slate-400 italic">
                            No entries recorded for {selectedIncomeCat.label} in this period.
                          </td>
                        </tr>
                      ) : (
                        (selectedIncomeCat.entries || []).map((en: any) => (
                          <tr
                            key={en._id}
                            onClick={() =>
                              setSelectedEntry({
                                kind: 'INVOICE',
                                title: selectedIncomeCat.label,
                                refNumber: en.refNumber,
                                date: en.date,
                                partyLabel: 'Customer',
                                partyName: en.customerName,
                                bookingReference: en.bookingReference,
                                status: en.status,
                                currency: en.currency || currency,
                                totalAmount: en.totalAmount ?? en.amount,
                                paidAmount: en.paidAmount ?? 0,
                                outstandingAmount: en.outstandingAmount ?? 0,
                                items: en.items || [{ itemName: en.description, quantity: 1, total: en.amount }],
                                backLabel: `Back to ${selectedIncomeCat.label}`,
                              })
                            }
                            className="hover:bg-sky-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition"
                          >
                            <td className="p-3 whitespace-nowrap font-mono">{en.date || '-'}</td>
                            <td className="p-3 whitespace-nowrap font-mono font-bold text-sky-600 dark:text-sky-400">
                              {en.refNumber || '-'}
                            </td>
                            <td className="p-3 whitespace-nowrap font-mono">{en.bookingReference || '-'}</td>
                            <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">{en.customerName}</td>
                            <td className="p-3 text-slate-600 dark:text-slate-300">{en.description}</td>
                            <td className="p-3 text-center">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                {en.status}
                              </span>
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                              {currency} {Number(en.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : selectedVendor ? (
              /* Inline Vendor Expense Details */
              <div className="glass-card p-6 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedVendor(null)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Profit & Loss</span>
                  </button>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-sm font-bold text-slate-900 dark:text-white uppercase">
                        {selectedVendor.vendorName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {selectedVendor.billCount} Bill(s) • Total:{' '}
                        <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                          {currency} {Number(selectedVendor.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportPDF}
                      disabled={downloadingPdf}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <span>{downloadingPdf ? 'Generating...' : 'Statement PDF'}</span>
                    </button>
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
                      {(selectedVendor.bills || []).map((b: any) => (
                        <tr
                          key={b._id}
                          onClick={() =>
                            setSelectedEntry({
                              kind: 'BILL',
                              title: 'Vendor Bill',
                              refNumber: b.billNumber,
                              orderNumber: b.orderNumber,
                              date: b.billDate,
                              dueDate: b.dueDate,
                              partyLabel: 'Vendor',
                              partyName: selectedVendor.vendorName,
                              status: b.status,
                              currency: b.currency || currency,
                              totalAmount: b.totalAmount,
                              paidAmount: b.paidAmount,
                              outstandingAmount: Math.max(0, (Number(b.totalAmount) || 0) - (Number(b.paidAmount) || 0)),
                              notes: b.notes,
                              items: b.items,
                              backLabel: `Back to ${selectedVendor.vendorName}`,
                            })
                          }
                          className="hover:bg-sky-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition"
                        >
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
                              {b.status}
                            </span>
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {b.currency || currency} {Number(b.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3 text-right font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {b.currency || currency} {Number(b.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              (() => {
                const totalRevenue = reportData.revenue?.totalRevenue ?? 0;
                const directCosts = reportData.directCosts?.totalDirectCosts ?? 0;
                const grossProfit = reportData.grossProfit ?? totalRevenue - directCosts;
                const expensesByCategory = reportData.expenses?.byCategory || {};
                const vendorDetails: any[] = reportData.expenses?.vendorDetails || [];
                const totalOperatingExpenses = reportData.expenses?.totalExpenses ?? 0;
                const netProfit = reportData.netProfit ?? grossProfit - totalOperatingExpenses;

                // Non-vendor expenses
                const otherExpenses = Object.entries(expensesByCategory).filter(
                  ([cat]) => !cat.startsWith('Vendor:')
                );

                return (
                  <div className="glass-card p-6 sm:p-8 rounded-2xl space-y-6">
                    <div className="border-b border-slate-200 dark:border-slate-800 pb-5 text-center flex flex-col items-center">
                      <div className="mb-1 inline-flex items-center justify-center">
                        <img
                          src={withBasePath('/images/logo_red_white.png')}
                          alt="Season Travels"
                          className="w-full max-w-[260px] sm:max-w-[340px] h-auto object-contain dark:bg-white/95 dark:p-2 dark:rounded-xl"
                        />
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-sky-600 dark:text-sky-400 uppercase tracking-widest mt-0.5">
                        STATEMENT OF PROFIT & LOSS
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                        <span>Currency: <strong className="text-slate-900 dark:text-white font-mono">{currency}</strong></span>
                        <span className="mx-2 text-slate-300 dark:text-slate-600">•</span>
                        <span>Period: <strong className="text-slate-900 dark:text-white">{dateRange.label}</strong></span>
                      </div>
                    </div>

                    <div className="space-y-4 text-xs">
                      <div>
                        <div className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                          Income (Operating Revenue)
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/40">
                          {(reportData.revenue?.incomeCategories || [
                            { key: 'AIR_TICKETS', label: 'AIR TICKETS', amount: totalRevenue, count: 0, entries: [] },
                            { key: 'HOTELS', label: 'HOTELS', amount: 0, count: 0, entries: [] },
                            { key: 'REFUND', label: 'REFUND', amount: 0, count: 0, entries: [] },
                            { key: 'VISA', label: 'VISA', amount: 0, count: 0, entries: [] },
                          ]).map((cat: any) => (
                            <button
                              key={cat.key}
                              type="button"
                              onClick={() => setSelectedIncomeCat(cat)}
                              className="w-full flex items-center justify-between py-2 px-2 -mx-2 rounded-lg hover:bg-sky-50/70 dark:hover:bg-slate-800/50 text-left transition cursor-pointer group"
                            >
                              <div className="flex items-center space-x-2">
                                <span className="font-semibold text-sky-600 dark:text-sky-400 group-hover:underline">
                                  {cat.label}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  ({cat.count} {cat.count === 1 ? 'entry' : 'entries'})
                                </span>
                                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-500" />
                              </div>
                              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {currency} {Number(cat.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </button>
                          ))}
                        </div>
                        <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800/60 font-semibold mt-1">
                          <span>Total Income</span>
                          <span className="font-mono text-slate-900 dark:text-slate-100">
                            {currency} {totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800/60 text-slate-500 dark:text-slate-400">
                          <span>Less: Refunds & Credit Deductions</span>
                          <span className="font-mono">
                            ({currency} {directCosts.toLocaleString(undefined, { minimumFractionDigits: 2 })})
                          </span>
                        </div>
                        <div className="flex justify-between py-2.5 font-bold text-sm bg-slate-100 dark:bg-slate-800/60 px-3 rounded-lg mt-1">
                          <span className="text-slate-900 dark:text-white">Gross Profit</span>
                          <span className="font-mono text-emerald-600 dark:text-emerald-400">
                            {currency} {grossProfit.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>

                      <div>
                        <div className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                          Expenses (Vendors & Operating)
                        </div>
                        {vendorDetails.length === 0 && otherExpenses.length === 0 ? (
                          <div className="py-2 text-slate-400 italic">No expenses recorded for this period.</div>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800/40">
                            {vendorDetails.map((v: any) => (
                              <button
                                key={v.vendorName}
                                type="button"
                                onClick={() => setSelectedVendor(v)}
                                className="w-full flex items-center justify-between py-2 px-2 -mx-2 rounded-lg hover:bg-sky-50/70 dark:hover:bg-slate-800/50 text-left transition cursor-pointer group"
                              >
                                <div className="flex items-center space-x-2">
                                  <span className="font-semibold text-sky-600 dark:text-sky-400 group-hover:underline">
                                    Vendor: {v.vendorName}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    ({v.billCount} bill{v.billCount === 1 ? '' : 's'})
                                  </span>
                                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-500" />
                                </div>
                                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                  {currency} {Number(v.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </span>
                              </button>
                            ))}

                            {otherExpenses.map(([category, amount]: [string, any]) => (
                              <div
                                key={category}
                                className="flex justify-between py-2 text-slate-600 dark:text-slate-300"
                              >
                                <span>{category}</span>
                                <span className="font-mono">
                                  {currency} {Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="flex justify-between py-2 border-b border-slate-200 dark:border-slate-800 font-semibold text-slate-700 dark:text-slate-300 mt-1">
                          <span>Total Expenses</span>
                          <span className="font-mono text-red-500">
                            ({currency} {totalOperatingExpenses.toLocaleString(undefined, { minimumFractionDigits: 2 })})
                          </span>
                        </div>
                      </div>

                      <div
                        className={`flex justify-between py-3.5 font-extrabold text-base px-4 rounded-xl ${
                          netProfit < 0
                            ? 'bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30'
                            : 'bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30'
                        }`}
                      >
                        <span className="text-slate-900 dark:text-white">
                          {netProfit < 0 ? 'Net Loss' : 'Net Profit'}
                        </span>
                        <span className={`font-mono ${netProfit < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                          {netProfit < 0
                            ? `(${currency} ${Math.abs(netProfit).toLocaleString(undefined, { minimumFractionDigits: 2 })})`
                            : `${currency} ${netProfit.toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()
            )
          ) : reportType === 'staff-sales' && reportData ? (
            selectedStaff ? (
              /* Inline Staff Sales Drill-down */
              <div className="glass-card p-6 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedStaff(null)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sales by Staff</span>
                  </button>
                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {selectedStaff.staffName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {selectedStaff.invoiceCount} Invoice(s) • Total:{' '}
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                        {currency} {Number(selectedStaff.totalSales || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                    <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-3">Date</th>
                        <th className="p-3">Invoice #</th>
                        <th className="p-3">Booking Ref</th>
                        <th className="p-3">Customer</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-right">Amount</th>
                        <th className="p-3 text-right">Paid</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                      {(selectedStaff.invoices || []).map((inv: any) => (
                        <tr
                          key={inv._id}
                          onClick={() =>
                            setSelectedEntry({
                              kind: 'INVOICE',
                              title: 'Invoice',
                              refNumber: inv.invoiceNumber,
                              date: inv.invoiceDate,
                              partyLabel: 'Customer',
                              partyName: inv.customerName,
                              bookingReference: inv.bookingReference,
                              status: inv.paymentStatus,
                              currency: inv.currency || currency,
                              totalAmount: inv.totalAmount,
                              paidAmount: inv.paidAmount,
                              outstandingAmount: inv.outstandingAmount,
                              items: inv.items,
                              backLabel: `Back to ${selectedStaff.staffName}`,
                            })
                          }
                          className="hover:bg-sky-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition"
                        >
                          <td className="p-3 font-mono whitespace-nowrap">{inv.invoiceDate || '-'}</td>
                          <td className="p-3 font-mono font-bold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                            {inv.invoiceNumber}
                          </td>
                          <td className="p-3 font-mono whitespace-nowrap">{inv.bookingReference || '-'}</td>
                          <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">{inv.customerName}</td>
                          <td className="p-3 text-center">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {inv.paymentStatus}
                            </span>
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {inv.currency} {Number(inv.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3 text-right font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {inv.currency} {Number(inv.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="glass-card rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-4">Staff Member</th>
                      <th className="p-4 text-center">Invoices</th>
                      <th className="p-4 text-center">Tickets Sold</th>
                      <th className="p-4 text-right">Total Sales</th>
                      <th className="p-4 text-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                    {(reportData.staffSales || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-slate-400 italic">
                          No staff sales recorded for {dateRange.label}.
                        </td>
                      </tr>
                    ) : (
                      (reportData.staffSales || []).map((s: any) => (
                        <tr
                          key={s.staffName}
                          onClick={() => setSelectedStaff(s)}
                          className="hover:bg-sky-50/70 dark:hover:bg-slate-800/50 transition cursor-pointer group"
                        >
                          <td className="p-4 font-semibold text-sky-600 dark:text-sky-400 group-hover:underline flex items-center space-x-1.5">
                            <span>{s.staffName}</span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                          </td>
                          <td className="p-4 text-center font-mono">{s.invoiceCount}</td>
                          <td className="p-4 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                            {s.ticketsCount}
                          </td>
                          <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                            {currency} {Number(s.totalSales || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {currency} {Number(s.totalProfit || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )
          ) : reportType === 'customer-sales' && reportData ? (
            selectedCustomer ? (
              /* Inline Customer Sales Drill-down */
              <div className="glass-card p-6 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sales by Customer</span>
                  </button>
                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {selectedCustomer.customerName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {selectedCustomer.invoiceCount} Invoice(s) • Total Sales:{' '}
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                        {currency} {Number(selectedCustomer.totalSales || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                    <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-3">Date</th>
                        <th className="p-3">Invoice #</th>
                        <th className="p-3">Booking Ref</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-right">Total</th>
                        <th className="p-3 text-right">Paid</th>
                        <th className="p-3 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                      {(selectedCustomer.invoices || []).map((inv: any) => (
                        <tr
                          key={inv._id}
                          onClick={() =>
                            setSelectedEntry({
                              kind: 'INVOICE',
                              title: 'Invoice',
                              refNumber: inv.invoiceNumber,
                              date: inv.invoiceDate,
                              partyLabel: 'Customer',
                              partyName: selectedCustomer.customerName,
                              bookingReference: inv.bookingReference,
                              status: inv.paymentStatus,
                              currency: inv.currency || currency,
                              totalAmount: inv.totalAmount,
                              paidAmount: inv.paidAmount,
                              outstandingAmount: inv.outstandingAmount,
                              items: inv.items,
                              backLabel: `Back to ${selectedCustomer.customerName}`,
                            })
                          }
                          className="hover:bg-sky-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition"
                        >
                          <td className="p-3 font-mono whitespace-nowrap">{inv.invoiceDate || '-'}</td>
                          <td className="p-3 font-mono font-bold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                            {inv.invoiceNumber}
                          </td>
                          <td className="p-3 font-mono whitespace-nowrap">{inv.bookingReference || '-'}</td>
                          <td className="p-3 text-center">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {inv.paymentStatus}
                            </span>
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {inv.currency} {Number(inv.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3 text-right font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {inv.currency} {Number(inv.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3 text-right font-mono text-amber-600 dark:text-amber-400 whitespace-nowrap">
                            {inv.currency} {Number(inv.outstandingAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="glass-card rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-4">Customer Name</th>
                      <th className="p-4 text-center">Invoices</th>
                      <th className="p-4 text-right">Total Sales</th>
                      <th className="p-4 text-right">Paid</th>
                      <th className="p-4 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                    {(reportData.customerSales || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-slate-400 italic">
                          No customer sales recorded for {dateRange.label}.
                        </td>
                      </tr>
                    ) : (
                      (reportData.customerSales || []).map((c: any) => (
                        <tr
                          key={c.customerId}
                          onClick={() => setSelectedCustomer(c)}
                          className="hover:bg-sky-50/70 dark:hover:bg-slate-800/50 transition cursor-pointer group"
                        >
                          <td className="p-4">
                            <div className="font-semibold text-sky-600 dark:text-sky-400 group-hover:underline flex items-center space-x-1.5">
                              <span>{c.customerName}</span>
                              <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                            </div>
                            <div className="font-mono text-[10px] text-slate-400">{c.customerId}</div>
                          </td>
                          <td className="p-4 text-center font-mono font-bold">{c.invoiceCount}</td>
                          <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                            {currency} {Number(c.totalSales || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-4 text-right font-mono text-emerald-600 dark:text-emerald-400">
                            {currency} {Number(c.totalPaid || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                            {currency} {Number(c.balanceDue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )
          ) : reportType === 'item-sales' && reportData ? (
            selectedItem ? (
              /* Inline Item Sales Drill-down */
              <div className="glass-card p-6 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sales by Item</span>
                  </button>
                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {selectedItem.itemName}
                    </div>
                    <div className="text-xs text-slate-500">
                      Qty Sold: {selectedItem.quantitySold} • Total Sales:{' '}
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                        {currency} {Number(selectedItem.totalSales || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                    <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-3">Date</th>
                        <th className="p-3">Invoice #</th>
                        <th className="p-3">Booking Ref</th>
                        <th className="p-3">Customer</th>
                        <th className="p-3 text-right">Qty</th>
                        <th className="p-3 text-right">Rate</th>
                        <th className="p-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                      {(selectedItem.entries || []).map((en: any, idx: number) => (
                        <tr
                          key={`${en.invoiceId}-${idx}`}
                          onClick={() =>
                            setSelectedEntry({
                              kind: 'INVOICE',
                              title: 'Invoice',
                              refNumber: en.invoiceNumber,
                              date: en.invoiceDate,
                              partyLabel: 'Customer',
                              partyName: en.customerName,
                              bookingReference: en.bookingReference,
                              status: en.paymentStatus || 'PAID',
                              currency: en.currency || currency,
                              totalAmount: en.totalAmount ?? en.total,
                              paidAmount: en.paidAmount ?? en.total,
                              outstandingAmount: en.outstandingAmount ?? 0,
                              items: en.items || [{ itemName: selectedItem.itemName, quantity: en.quantity, unitPrice: en.rate, total: en.total }],
                              backLabel: `Back to ${selectedItem.itemName}`,
                            })
                          }
                          className="hover:bg-sky-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition"
                        >
                          <td className="p-3 font-mono whitespace-nowrap">{en.invoiceDate || '-'}</td>
                          <td className="p-3 font-mono font-bold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                            {en.invoiceNumber}
                          </td>
                          <td className="p-3 font-mono whitespace-nowrap">{en.bookingReference || '-'}</td>
                          <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">{en.customerName}</td>
                          <td className="p-3 text-right font-mono">{en.quantity}</td>
                          <td className="p-3 text-right font-mono whitespace-nowrap">
                            {en.currency} {Number(en.rate || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {en.currency} {Number(en.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="glass-card rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-4">Item Name</th>
                      <th className="p-4 text-center">Qty Sold</th>
                      <th className="p-4 text-center">Invoices</th>
                      <th className="p-4 text-right">Total Sales</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                    {(reportData.itemSales || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-slate-400 italic">
                          No item sales recorded for {dateRange.label}.
                        </td>
                      </tr>
                    ) : (
                      (reportData.itemSales || []).map((it: any) => (
                        <tr
                          key={it.itemName}
                          onClick={() => setSelectedItem(it)}
                          className="hover:bg-sky-50/70 dark:hover:bg-slate-800/50 transition cursor-pointer group"
                        >
                          <td className="p-4 font-semibold text-sky-600 dark:text-sky-400 group-hover:underline flex items-center space-x-1.5">
                            <span>{it.itemName}</span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                          </td>
                          <td className="p-4 text-center font-mono font-bold">{it.quantitySold}</td>
                          <td className="p-4 text-center font-mono">{it.invoiceCount}</td>
                          <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                            {currency} {Number(it.totalSales || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )
            ) : reportType === 'vendor-purchases' ? (
              selectedVendor ? (
                <div className="glass-card p-6 rounded-2xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setSelectedVendor(null)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to Purchase by Vendor</span>
                    </button>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-sm font-bold text-slate-900 dark:text-white uppercase">
                          {selectedVendor.vendorName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {selectedVendor.billCount} Bill(s) • Total:{' '}
                          <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                            {currency} {Number(selectedVendor.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleExportPDF}
                        disabled={downloadingPdf}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <span>{downloadingPdf ? 'Generating...' : 'Statement PDF'}</span>
                      </button>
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
                        {(selectedVendor.bills || []).map((b: any) => (
                          <tr
                            key={b._id}
                            onClick={() =>
                              setSelectedEntry({
                                kind: 'BILL',
                                title: 'Vendor Bill',
                                refNumber: b.billNumber,
                                orderNumber: b.orderNumber,
                                date: b.billDate,
                                dueDate: b.dueDate,
                                partyLabel: 'Vendor',
                                partyName: selectedVendor.vendorName,
                                status: b.status,
                                currency: b.currency || currency,
                                totalAmount: b.totalAmount,
                                paidAmount: b.paidAmount,
                                outstandingAmount: Math.max(0, (Number(b.totalAmount) || 0) - (Number(b.paidAmount) || 0)),
                                notes: b.notes,
                                items: b.items,
                                backLabel: `Back to ${selectedVendor.vendorName}`,
                              })
                            }
                            className="hover:bg-sky-50/70 dark:hover:bg-slate-800/40 cursor-pointer transition"
                          >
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
                                {b.status}
                              </span>
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              {b.currency || currency} {Number(b.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-3 text-right font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                              {b.currency || currency} {Number(b.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="glass-card rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/60 dark:bg-slate-950/60">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Purchase by Vendor (Expenses)
                    </span>
                    <span className="text-xs font-mono font-bold text-rose-600 dark:text-rose-400">
                      Total: {currency}{' '}
                      {(reportData?.vendorExpenses || [])
                        .reduce((acc: number, v: any) => acc + Number(v.totalAmount || 0), 0)
                        .toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                    <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-4">Vendor Name (Click for Statement &amp; Bills)</th>
                        <th className="p-4 text-center">Bills</th>
                        <th className="p-4 text-right">Total Purchases</th>
                        <th className="p-4 text-right">Paid Amount</th>
                        <th className="p-4 text-right">Balance Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                      {(reportData?.vendorExpenses || []).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-8 text-center text-slate-400 italic">
                            No vendor purchases found for this period.
                          </td>
                        </tr>
                      ) : (
                        (reportData?.vendorExpenses || []).map((v: any) => {
                          const total = Number(v.totalAmount || 0);
                          const paid = Number(v.paidAmount || 0);
                          const due = Math.max(0, total - paid);
                          return (
                            <tr
                              key={v.vendorName}
                              onClick={() => setSelectedVendor(v)}
                              className="hover:bg-sky-50/70 dark:hover:bg-slate-800/50 transition cursor-pointer group"
                            >
                              <td className="p-4 font-semibold text-sky-600 dark:text-sky-400 group-hover:underline flex items-center space-x-1.5">
                                <span>{v.vendorName}</span>
                                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                              </td>
                              <td className="p-4 text-center font-mono">{v.billCount || 0}</td>
                              <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                                {currency} {total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-4 text-right font-mono text-emerald-600 dark:text-emerald-400">
                                {currency} {paid.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="p-4 text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                                {currency} {due.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )
          ) : (
            <div className="p-8 text-center text-slate-400 italic text-xs">No report data found.</div>
          )}
            </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
