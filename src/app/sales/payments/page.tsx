'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { exportToExcel } from '@/lib/excel-export';
import { DollarSign, Download } from 'lucide-react';

export default function PaymentsPage() {
  const { selectedCompany, selectedFY } = useApp();

  const getPaymentsUrl = () => {
    if (!selectedCompany?._id) return '';
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    return `/api/payments?companyId=${selectedCompany._id}${fyQuery}`;
  };

  const [payments, setPayments] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return getCachedData(`/api/payments?companyId=${selectedCompany._id}${fyQuery}`) || [];
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/payments?companyId=${selectedCompany._id}${fyQuery}`);
    }
    return true;
  });

  const loadPayments = async () => {
    const url = getPaymentsUrl();
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setPayments(res.data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadPayments();
  }, [selectedCompany, selectedFY]);

  const handleExportExcel = () => {
    const data = payments.map(p => ({
      'Payment Number': p.paymentNumber,
      'Date': p.paymentDate,
      'Entity Type': p.entityType,
      'Entity ID': p.entityId,
      'Amount': p.amount,
      'Currency': p.currency,
      'Method': p.paymentMethod,
      'Reference': p.referenceNumber || 'N/A',
    }));
    exportToExcel(`Payments_${selectedCompany?.code}`, 'Payments', data);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-8 space-y-6 flex-1 overflow-y-auto">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <DollarSign className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span>Payment Transactions Register</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Customer & Vendor payments audit history for {selectedCompany?.name}
              </p>
            </div>

            <button
              onClick={handleExportExcel}
              className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 flex items-center space-x-2 transition shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Payment #</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Entity Type</th>
                  <th className="p-4">Entity ID</th>
                  <th className="p-4">Method</th>
                  <th className="p-4">Reference</th>
                  <th className="p-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">Loading payments...</td>
                  </tr>
                ) : payments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 italic">No payments recorded yet.</td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">{p.paymentNumber}</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">{p.paymentDate}</td>
                      <td className="p-4 font-bold text-slate-700 dark:text-slate-300">{p.entityType}</td>
                      <td className="p-4 font-mono text-slate-600 dark:text-slate-300">{p.entityId}</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">{p.paymentMethod}</td>
                      <td className="p-4 font-mono text-slate-500 dark:text-slate-400">{p.referenceNumber || 'N/A'}</td>
                      <td className="p-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">{p.currency} {p.amount.toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </main>
      </div>
    </div>
  );
}
