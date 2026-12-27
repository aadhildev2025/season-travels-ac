'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { exportToExcel } from '@/lib/excel-export';
import { DollarSign, Download, Edit2, Trash2, X } from 'lucide-react';

export default function PaymentsPage() {
  const { selectedCompany, selectedFY } = useApp();
  const branchCurrency = selectedCompany?.defaultCurrency || 'SEK';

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

  const [editPayment, setEditPayment] = useState<any | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editAmount, setEditAmount] = useState<number>(0);
  const [editMethod, setEditMethod] = useState('BANK_TRANSFER');
  const [editRef, setEditRef] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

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

  const openEditModal = (p: any) => {
    setEditPayment(p);
    setEditDate(p.paymentDate || new Date().toISOString().split('T')[0]);
    setEditAmount(Number(p.amount) || 0);
    setEditMethod(p.paymentMethod || 'BANK_TRANSFER');
    setEditRef(p.referenceNumber || '');
    setEditNotes(p.notes || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPayment?._id) return;
    setSaving(true);
    const res = await fetchApi('/api/payments', {
      method: 'PUT',
      body: JSON.stringify({
        _id: editPayment._id,
        paymentDate: editDate,
        amount: Number(editAmount),
        paymentMethod: editMethod,
        referenceNumber: editRef,
        notes: editNotes,
      }),
    });
    setSaving(false);
    if (res.success) {
      setEditPayment(null);
      loadPayments();
    } else {
      alert(res.error || 'Failed to update payment');
    }
  };

  const handleDeletePayment = async (p: any) => {
    if (!confirm(`Delete payment ${p.paymentNumber}? This will also update the linked invoice or bill balance.`)) {
      return;
    }
    const res = await fetchApi(`/api/payments?id=${p._id}`, { method: 'DELETE' });
    if (res.success) {
      setPayments((prev) => prev.filter((item) => item._id !== p._id));
    } else {
      alert(res.error || 'Failed to delete payment');
    }
  };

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

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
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
              className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 flex items-center space-x-2 transition shadow-sm cursor-pointer"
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
                  <th className="p-4">Entity / Name</th>
                  <th className="p-4">Method</th>
                  <th className="p-4">Reference</th>
                  <th className="p-4 text-right">Amount</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400">Loading payments...</td>
                  </tr>
                ) : payments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 italic">No payments recorded yet.</td>
                  </tr>
                ) : (
                  payments.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">{p.paymentNumber}</td>
                      <td className="p-4 font-bold text-slate-900 dark:text-slate-100">{p.paymentDate}</td>
                      <td className="p-4 font-bold text-slate-700 dark:text-slate-300">{p.entityType}</td>
                      <td className="p-4 font-mono text-slate-600 dark:text-slate-300">{p.entityName || p.entityId}</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">{p.paymentMethod}</td>
                      <td className="p-4 font-mono text-slate-500 dark:text-slate-400">{p.referenceNumber || 'N/A'}</td>
                      <td className="p-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {p.currency && p.currency !== (p.baseCurrency || branchCurrency) && Number(p.baseAmount) > 0 ? (
                          <div>
                            <div>{p.baseCurrency || branchCurrency} {Number(p.baseAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                            <div className="text-[10px] text-slate-400 font-normal">({p.currency} {Number(p.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })})</div>
                          </div>
                        ) : (
                          <span>{p.currency || branchCurrency} {Number(p.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                        )}
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center space-x-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="p-1.5 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition cursor-pointer"
                            title="Edit Payment"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePayment(p)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                            title="Remove Payment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {editPayment && (
            <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Edit Payment {editPayment.paymentNumber}
                  </h3>
                  <button onClick={() => setEditPayment(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveEdit} className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Payment Date *</label>
                      <input
                        type="date"
                        required
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Amount ({editPayment.currency}) *</label>
                      <input
                        type="number"
                        required
                        step="any"
                        min="0.01"
                        value={editAmount}
                        onChange={(e) => setEditAmount(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Method</label>
                      <select
                        value={editMethod}
                        onChange={(e) => setEditMethod(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      >
                        <option value="BANK_TRANSFER">Bank Transfer</option>
                        <option value="SWISH">Swish</option>
                        <option value="TRUSTLY_PAYMENT">Trustly Payment</option>
                        <option value="CARD">Card</option>
                        <option value="CASH">Cash</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Reference #</label>
                      <input
                        type="text"
                        value={editRef}
                        onChange={(e) => setEditRef(e.target.value)}
                        placeholder="Optional reference"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Notes</label>
                    <textarea
                      rows={2}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditPayment(null)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
