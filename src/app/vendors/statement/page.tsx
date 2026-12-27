'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, withBasePath } from '@/lib/client-api';
import { generateStatementPDF } from '@/lib/pdf-generator';
import { exportToExcel } from '@/lib/excel-export';
import { Building, Download, Filter } from 'lucide-react';

function VendorStatementContent() {
  const searchParams = useSearchParams();
  const initialVendorId = searchParams.get('vendorId') || '';

  const { selectedCompany, selectedFY } = useApp();
  const [vendors, setVendors] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached = getCachedData(`/api/vendors?companyId=${selectedCompany._id}`);
      return cached?.vendors || (Array.isArray(cached) ? cached : []);
    }
    return [];
  });
  const [selectedVendorId, setSelectedVendorId] = useState(initialVendorId);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [statementData, setStatementData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedCompany?._id) return;
    fetchApi(`/api/vendors?companyId=${selectedCompany._id}`).then((res) => {
      if (res.success) {
        setVendors(res.data?.vendors || []);
        if (!selectedVendorId && res.data?.vendors?.length > 0) {
          setSelectedVendorId(res.data.vendors[0].vendorId);
        }
      }
    });
  }, [selectedCompany]);

  const loadStatement = async () => {
    if (!selectedCompany?._id || !selectedVendorId) return;
    setLoading(true);

    let query = `?companyId=${selectedCompany._id}`;
    if (selectedFY?._id) query += `&financialYearId=${selectedFY._id}`;
    if (startDate) query += `&startDate=${startDate}`;
    if (endDate) query += `&endDate=${endDate}`;

    const res = await fetchApi(`/api/vendors/${selectedVendorId}/statement${query}`);
    if (res.success) {
      setStatementData(res.data);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (selectedVendorId) {
      loadStatement();
    }
  }, [selectedVendorId, selectedFY]);

  const handleDownloadPDF = () => {
    if (!statementData || !selectedCompany) return;
    const doc = generateStatementPDF(
      'VENDOR / SUPPLIER STATEMENT',
      { fullName: statementData.vendor?.name, customerId: statementData.vendor?.vendorId, email: statementData.vendor?.email, address: '' },
      selectedCompany,
      statementData.entries,
      statementData.closingBalance
    );
    doc.save(`VendorStatement_${selectedVendorId}.pdf`);
  };

  const handleExportExcel = () => {
    if (!statementData?.entries) return;
    const data = statementData.entries.map((e: any) => ({
      'Date': e.date,
      'Reference': e.reference,
      'Description': e.description,
      'Debit': e.debit,
      'Credit': e.credit,
      'Balance': e.balance,
    }));
    exportToExcel(`VendorStatement_${selectedVendorId}`, 'VendorLedger', data);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Building className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <span>Vendor Payable Ledger & Statement</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Air ticket supplier costs, expenses, vendor payments, and payable running balance
              </p>
            </div>

            {statementData && (
              <div className="flex items-center space-x-3">
                <button
                  onClick={handleExportExcel}
                  className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 flex items-center space-x-2 transition shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                </button>

                <button
                  onClick={handleDownloadPDF}
                  className="px-3.5 py-1.5 bg-sky-500 hover:bg-sky-600 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              </div>
            )}
          </div>

          <div className="glass-card p-5 rounded-2xl grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Vendor</label>
              <select
                value={selectedVendorId}
                onChange={(e) => setSelectedVendorId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-800 dark:text-slate-100"
              >
                {vendors.map((v) => (
                  <option key={v.vendorId} value={v.vendorId} className="bg-white dark:bg-slate-900">
                    {v.displayName || v.vendorName || v.name} ({v.vendorId})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">From Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">To Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>

            <button
              onClick={loadStatement}
              className="py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs rounded-xl flex items-center justify-center space-x-2 border border-slate-200 dark:border-slate-700 shadow-sm"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Apply Filters</span>
            </button>
          </div>

          {statementData && (
            <div className="space-y-6">
              <div className="glass-card p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center space-x-4">
                  <div className="p-2.5 bg-white dark:bg-white/95 rounded-xl shadow-sm inline-flex items-center justify-center">
                    <img
                      src={withBasePath('/images/logo_red_white.png')}
                      alt="Season Travels"
                      className="h-12 sm:h-14 w-auto object-contain"
                    />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white uppercase">{selectedCompany?.name}</h2>
                    <div className="text-xs text-purple-600 dark:text-purple-400 font-semibold tracking-wide">VENDOR ACCOUNT STATEMENT</div>
                  </div>
                </div>
                <div className="text-right text-xs text-slate-500 dark:text-slate-400">
                  <div>Statement Date: <span className="font-semibold text-slate-900 dark:text-white">{new Date().toISOString().split('T')[0]}</span></div>
                  <div>Base Currency: <span className="font-mono font-bold text-purple-600 dark:text-purple-400">{selectedCompany?.defaultCurrency}</span></div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="glass-card p-4 rounded-2xl">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Vendor</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">{statementData.vendor?.name}</div>
                  <div className="text-[10px] text-purple-600 dark:text-purple-400 font-mono font-semibold">{statementData.vendor?.vendorId}</div>
                </div>

                <div className="glass-card p-4 rounded-2xl">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Total Tickets/Cost</div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-slate-100 mt-1">
                    {selectedCompany?.defaultCurrency} {statementData.totalDebits?.toLocaleString()}
                  </div>
                </div>

                <div className="glass-card p-4 rounded-2xl">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Paid to Vendor</div>
                  <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                    {selectedCompany?.defaultCurrency} {statementData.totalCredits?.toLocaleString()}
                  </div>
                </div>

                <div className="glass-card p-4 rounded-2xl">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Net Payable Balance</div>
                  <div className="text-base font-extrabold text-purple-600 dark:text-purple-400 mt-1">
                    {selectedCompany?.defaultCurrency} {statementData.closingBalance?.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="glass-card rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-4">Date</th>
                      <th className="p-4">Reference</th>
                      <th className="p-4">Description</th>
                      <th className="p-4 text-right">Cost (Debit +)</th>
                      <th className="p-4 text-right">Payment (Credit -)</th>
                      <th className="p-4 text-right">Payable Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                    {statementData.entries.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-400 italic">No vendor ledger records.</td>
                      </tr>
                    ) : (
                      statementData.entries.map((entry: any, index: number) => (
                        <tr key={index} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                          <td className="p-4 text-slate-500 dark:text-slate-400">{entry.date}</td>
                          <td className="p-4 font-mono font-bold text-purple-600 dark:text-purple-400">{entry.reference}</td>
                          <td className="p-4 text-slate-800 dark:text-slate-200">{entry.description}</td>
                          <td className="p-4 text-right font-mono text-slate-900 dark:text-slate-100">
                            {entry.debit > 0 ? entry.debit.toLocaleString() : '-'}
                          </td>
                          <td className="p-4 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                            {entry.credit > 0 ? entry.credit.toLocaleString() : '-'}
                          </td>
                          <td className="p-4 text-right font-mono font-bold text-purple-600 dark:text-purple-400">
                            {entry.balance.toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function VendorStatementPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading Vendor Statement...</div>}>
      <VendorStatementContent />
    </Suspense>
  );
}
