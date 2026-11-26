'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Plus, RotateCcw, X } from 'lucide-react';

export default function RefundNotesPage() {
  const { selectedCompany, selectedFY } = useApp();

  const getRefundNotesUrl = () => {
    if (!selectedCompany?._id) return '';
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    return `/api/refund-notes?companyId=${selectedCompany._id}${fyQuery}`;
  };

  const [refundNotes, setRefundNotes] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return getCachedData(`/api/refund-notes?companyId=${selectedCompany._id}${fyQuery}`) || [];
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/refund-notes?companyId=${selectedCompany._id}${fyQuery}`);
    }
    return true;
  });
  const [modalOpen, setModalOpen] = useState(false);

  const [customerId, setCustomerId] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [originalAmount, setOriginalAmount] = useState<number>(0);
  const [refundAmount, setRefundAmount] = useState<number>(0);
  const [refundFee, setRefundFee] = useState<number>(0);
  const [refundReason, setRefundReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadRefundNotes = async () => {
    const url = getRefundNotesUrl();
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setRefundNotes(res.data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadRefundNotes();
  }, [selectedCompany, selectedFY]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCompany?._id || !selectedFY?._id) return;

    setSaving(true);
    const res = await fetchApi('/api/refund-notes', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        financialYearId: selectedFY._id,
        customerId,
        vendorId,
        currency: selectedCompany.defaultCurrency,
        originalAmount: Number(originalAmount),
        refundAmount: Number(refundAmount),
        refundFee: Number(refundFee),
        refundReason,
      }),
    });

    if (res.success) {
      setModalOpen(false);
      setCustomerId('');
      setVendorId('');
      setOriginalAmount(0);
      setRefundAmount(0);
      setRefundFee(0);
      setRefundReason('');
      loadRefundNotes();
    } else {
      setError(res.error || 'Failed to process refund note.');
    }
    setSaving(false);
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
                <RotateCcw className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <span>Refund Notes & Processing</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Air ticket refund notes, cancellation fees, customer & vendor balance adjustments
              </p>
            </div>

            <button
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Process New Refund</span>
            </button>
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Refund #</th>
                  <th className="p-4">Customer ID</th>
                  <th className="p-4">Refund Date</th>
                  <th className="p-4 text-right">Original Amount</th>
                  <th className="p-4 text-right">Refund Amount</th>
                  <th className="p-4 text-right">Refund Fee</th>
                  <th className="p-4 text-right">Net Refund</th>
                  <th className="p-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400">Loading refund notes...</td>
                  </tr>
                ) : refundNotes.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 italic">No refund notes recorded.</td>
                  </tr>
                ) : (
                  refundNotes.map((rn) => (
                    <tr key={rn._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-mono font-bold text-amber-600 dark:text-amber-400">{rn.refundNumber}</td>
                      <td className="p-4 font-mono text-slate-600 dark:text-slate-300">{rn.customerId}</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">{rn.refundDate}</td>
                      <td className="p-4 text-right font-mono text-slate-500 dark:text-slate-400">{rn.currency} {rn.originalAmount.toLocaleString()}</td>
                      <td className="p-4 text-right font-mono text-slate-900 dark:text-slate-100">{rn.currency} {rn.refundAmount.toLocaleString()}</td>
                      <td className="p-4 text-right font-mono text-red-500">{rn.currency} {rn.refundFee.toLocaleString()}</td>
                      <td className="p-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">{rn.currency} {rn.netRefundAmount.toLocaleString()}</td>
                      <td className="p-4 text-center">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400">
                          {rn.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {modalOpen && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Process Ticket Refund</h3>
                  <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleCreate} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Customer ID *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. CUST-SE-0001"
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Original Ticket Price *</label>
                      <input
                        type="number"
                        required
                        step="any"
                        value={originalAmount}
                        onChange={(e) => setOriginalAmount(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Gross Refund *</label>
                      <input
                        type="number"
                        required
                        step="any"
                        value={refundAmount}
                        onChange={(e) => setRefundAmount(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-amber-600 dark:text-amber-400 font-mono font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Cancellation / Refund Fee</label>
                    <input
                      type="number"
                      step="any"
                      value={refundFee}
                      onChange={(e) => setRefundFee(parseFloat(e.target.value) || 0)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-red-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Refund Reason *</label>
                    <textarea
                      required
                      rows={2}
                      placeholder="e.g. Passenger requested cancellation due to medical reasons"
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Processing...' : 'Process Refund'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
