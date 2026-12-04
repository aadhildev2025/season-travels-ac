'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';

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
  const [invoices, setInvoices] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/refund-notes?companyId=${selectedCompany._id}${fyQuery}`);
    }
    return true;
  });

  const [tableSearch, setTableSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [lookupQuery, setLookupQuery] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerLabel, setCustomerLabel] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [originalAmount, setOriginalAmount] = useState<number>(0);
  const [refundAmount, setRefundAmount] = useState<number>(0);
  const [refundFee, setRefundFee] = useState<number>(0);
  const [refundReason, setRefundReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadRefundNotes = async () => {
    const url = getRefundNotesUrl();
    if (!url || !selectedCompany?._id) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const [rnRes, invRes, custRes] = await Promise.all([
      fetchApi(url),
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}`),
      fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=200`),
    ]);
    if (rnRes.success) {
      setRefundNotes(rnRes.data || []);
    }
    if (invRes.success) {
      setInvoices(invRes.data || []);
    }
    if (custRes.success) {
      setCustomers(custRes.data?.customers || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadRefundNotes();
  }, [selectedCompany, selectedFY]);

  const openModal = () => {
    setLookupQuery('');
    setCustomerId('');
    setCustomerLabel('');
    setInvoiceId('');
    setVendorId('');
    setOriginalAmount(0);
    setRefundAmount(0);
    setRefundFee(0);
    setRefundReason('');
    setError('');
    setModalOpen(true);
  };

  const getCustomerName = (cid: string) => {
    const cust = customers.find((c) => c.customerId === cid || c._id === cid);
    return cust?.displayName || cust?.fullName || cid;
  };

  const matchingInvoices = lookupQuery.trim()
    ? invoices
        .filter((inv) => {
          const q = lookupQuery.trim().toLowerCase();
          const cName = String(inv.customerName || getCustomerName(inv.customerId) || '').toLowerCase();
          return (
            String(inv.invoiceNumber || '').toLowerCase().includes(q) ||
            String(inv.bookingReference || '').toLowerCase().includes(q) ||
            String(inv.customerId || '').toLowerCase().includes(q) ||
            cName.includes(q)
          );
        })
        .slice(0, 8)
    : [];

  const handleSelectInvoice = (inv: any) => {
    const cName = inv.customerName || getCustomerName(inv.customerId);
    setCustomerId(inv.customerId || '');
    setCustomerLabel(`${cName} (${inv.invoiceNumber})`);
    setInvoiceId(inv._id || '');
    setOriginalAmount(Number(inv.totalAmount) || 0);
    setRefundAmount(Number(inv.totalAmount) || 0);
    setLookupQuery('');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCompany?._id || !selectedFY?._id) return;
    if (!customerId.trim()) {
      setError('Please search and select a customer/invoice or enter a Customer ID.');
      return;
    }

    setSaving(true);
    const res = await fetchApi('/api/refund-notes', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        financialYearId: selectedFY._id,
        customerId: customerId.trim(),
        vendorId,
        invoiceId: invoiceId || undefined,
        currency: selectedCompany.defaultCurrency,
        originalAmount: Number(originalAmount),
        refundAmount: Number(refundAmount),
        refundFee: Number(refundFee),
        refundReason,
      }),
    });

    if (res.success) {
      setModalOpen(false);
      loadRefundNotes();
    } else {
      setError(res.error || 'Failed to process refund note.');
    }
    setSaving(false);
  };

  const handleDeleteRefund = async (rn: any) => {
    if (!confirm(`Remove refund note ${rn.refundNumber}?`)) return;
    const res = await fetchApi(`/api/refund-notes?id=${rn._id}`, { method: 'DELETE' });
    if (res.success) {
      setRefundNotes((prev) => prev.filter((item) => item._id !== rn._id));
    } else {
      alert(res.error || 'Failed to remove refund note');
    }
  };

  const filteredRefundNotes = refundNotes.filter((rn) => {
    if (!tableSearch.trim()) return true;
    const q = tableSearch.trim().toLowerCase();
    const cName = String(getCustomerName(rn.customerId) || '').toLowerCase();
    return (
      String(rn.refundNumber || '').toLowerCase().includes(q) ||
      String(rn.customerId || '').toLowerCase().includes(q) ||
      String(rn.refundReason || '').toLowerCase().includes(q) ||
      cName.includes(q)
    );
  });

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
              onClick={openModal}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Process New Refund</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="relative max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search refund notes by customer name, ID, refund #, or reason..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Refund #</th>
                  <th className="p-4">Customer</th>
                  <th className="p-4">Refund Date</th>
                  <th className="p-4 text-right">Original Amount</th>
                  <th className="p-4 text-right">Refund Amount</th>
                  <th className="p-4 text-right">Refund Fee</th>
                  <th className="p-4 text-right">Net Refund</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-400">Loading refund notes...</td>
                  </tr>
                ) : filteredRefundNotes.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-400 italic">No refund notes recorded.</td>
                  </tr>
                ) : (
                  filteredRefundNotes.map((rn) => (
                    <tr key={rn._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-mono font-bold text-amber-600 dark:text-amber-400">{rn.refundNumber}</td>
                      <td className="p-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{getCustomerName(rn.customerId)}</div>
                        <div className="text-[10px] font-mono text-slate-400">{rn.customerId}</div>
                      </td>
                      <td className="p-4 font-bold text-slate-900 dark:text-slate-100">{rn.refundDate}</td>
                      <td className="p-4 text-right font-mono text-slate-500 dark:text-slate-400">{rn.currency} {Number(rn.originalAmount).toLocaleString()}</td>
                      <td className="p-4 text-right font-mono text-slate-900 dark:text-slate-100">{rn.currency} {Number(rn.refundAmount).toLocaleString()}</td>
                      <td className="p-4 text-right font-mono text-red-500">{rn.currency} {Number(rn.refundFee).toLocaleString()}</td>
                      <td className="p-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">{rn.currency} {Number(rn.netRefundAmount).toLocaleString()}</td>
                      <td className="p-4 text-center">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400">
                          {rn.status}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteRefund(rn)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                          title="Remove Refund Note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
                  <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleCreate} className="space-y-3">
                  <div className="relative">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Search Invoice, Customer Name, or PNR
                    </label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Type customer name, invoice # (e.g. SVE-1023), or PNR..."
                        value={lookupQuery}
                        onChange={(e) => setLookupQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    {matchingInvoices.length > 0 && (
                      <div className="absolute left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-20 divide-y divide-slate-100 dark:divide-slate-800">
                        {matchingInvoices.map((inv) => (
                          <button
                            key={inv._id}
                            type="button"
                            onClick={() => handleSelectInvoice(inv)}
                            className="w-full text-left px-3 py-2 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs cursor-pointer transition flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white truncate">
                                {inv.customerName || getCustomerName(inv.customerId)}
                              </div>
                              <div className="text-[10px] font-mono text-sky-600 dark:text-sky-400">
                                {inv.invoiceNumber} {inv.bookingReference ? `• ${inv.bookingReference}` : ''}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-300 shrink-0">
                              {inv.currency} {Number(inv.totalAmount).toLocaleString()}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {customerLabel && (
                      <div className="mt-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Selected: {customerLabel}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Customer ID *</label>
                    <input
                      type="text"
                      required
                      placeholder="Auto-filled from search or enter Customer ID"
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
