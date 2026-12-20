'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Download, FileMinus, Mail, Plus, Search, Trash2, X } from 'lucide-react';
import { SEASON_TRAVELS_LOGO_BASE64 } from '@/lib/pdf-assets';

export default function CreditNotesPage() {
  const { selectedCompany, selectedFY } = useApp();

  const getCreditNotesUrl = () => {
    if (!selectedCompany?._id) return '';
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    return `/api/credit-notes?companyId=${selectedCompany._id}${fyQuery}`;
  };

  const [creditNotes, setCreditNotes] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return getCachedData(`/api/credit-notes?companyId=${selectedCompany._id}${fyQuery}`) || [];
    }
    return [];
  });
  const [invoices, setInvoices] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/credit-notes?companyId=${selectedCompany._id}${fyQuery}`);
    }
    return true;
  });

  const [tableSearch, setTableSearch] = useState('');
  const [selectedNote, setSelectedNote] = useState<any | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [lookupQuery, setLookupQuery] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerLabel, setCustomerLabel] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [error, setError] = useState('');

  const handleDownloadPDF = async (cn: any) => {
    const details = getCustomerDetails(cn.customerId, cn.invoiceId);
    const { generateCreditNotePDF } = await import('@/lib/pdf-generator');
    await generateCreditNotePDF(cn, selectedCompany, {
      displayName: details.name,
      fullName: details.name,
      email: details.email,
      mobile: details.mobile,
      address: details.address,
    });
  };

  const handleSendEmail = async (cn: any) => {
    const cust = customers.find((c) => c.customerId === cn.customerId || c._id === cn.customerId);
    const defaultEmail = cust?.email || '';
    const recipient = prompt('Send Credit Note PDF to customer email:', defaultEmail);
    if (!recipient || !recipient.includes('@')) return;
    setSendingEmail(true);
    const res = await fetchApi('/api/credit-notes/send-email', {
      method: 'POST',
      body: JSON.stringify({ creditNoteId: cn._id, email: recipient.trim() }),
    });
    setSendingEmail(false);
    if (res.success) {
      alert(`✓ Credit Note sent to ${recipient.trim()}`);
    } else {
      alert(res.error || 'Failed to send email');
    }
  };

  const loadCreditNotes = async () => {
    const url = getCreditNotesUrl();
    if (!url || !selectedCompany?._id) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const [cnRes, invRes, custRes] = await Promise.all([
      fetchApi(url),
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}`),
      fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=500`),
    ]);
    if (cnRes.success) {
      setCreditNotes(cnRes.data || []);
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
    loadCreditNotes();
  }, [selectedCompany, selectedFY]);

  const getCustomerDetails = (cid: string, invId?: string) => {
    const norm = String(cid || '').trim().toUpperCase();
    const cust = customers.find(
      (c) =>
        c.customerId === cid ||
        c._id === cid ||
        String(c.customerId || '').trim().toUpperCase() === norm
    );
    const inv = invoices.find(
      (i) => (invId && i._id === invId) || i.customerId === cid
    );
    return {
      name: cust?.displayName || cust?.fullName || inv?.customerName || cid,
      id: cid,
      email: cust?.email || inv?.customerEmail || '',
      mobile: cust?.mobile || cust?.phone || inv?.customerMobile || '',
      address: cust?.address || '',
      country: cust?.country || '',
    };
  };

  const getCustomerName = (cid: string, invId?: string) => getCustomerDetails(cid, invId).name;

  const openModal = () => {
    setLookupQuery('');
    setCustomerId('');
    setCustomerLabel('');
    setInvoiceId('');
    setAmount(0);
    setReason('');
    setError('');
    setModalOpen(true);
    if (selectedCompany?._id) {
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}`).then((res) => {
        if (res.success && Array.isArray(res.data)) setInvoices(res.data);
      });
    }
  };

  const matchingInvoices = lookupQuery.trim()
    ? invoices
        .filter((inv) => {
          const q = lookupQuery.trim().toLowerCase();
          const cName = String(inv.customerName || getCustomerName(inv.customerId) || '').toLowerCase();
          return (
            String(inv.invoiceNumber || '').toLowerCase().includes(q) ||
            String(inv.bookingReference || '').toLowerCase().includes(q) ||
            String(inv.pnr || '').toLowerCase().includes(q) ||
            String(inv.customerId || '').toLowerCase().includes(q) ||
            String(inv.subject || '').toLowerCase().includes(q) ||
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
    setAmount(Number(inv.totalAmount) || 0);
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
    const res = await fetchApi('/api/credit-notes', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        financialYearId: selectedFY._id,
        customerId: customerId.trim(),
        invoiceId: invoiceId || undefined,
        amount: Number(amount),
        currency: selectedCompany.defaultCurrency,
        reason,
      }),
    });

    if (res.success) {
      setModalOpen(false);
      loadCreditNotes();
    } else {
      setError(res.error || 'Failed to issue credit note.');
    }
    setSaving(false);
  };

  const handleDeleteCreditNote = async (cn: any) => {
    if (!confirm(`Remove credit note ${cn.creditNoteNumber}?`)) return;
    const res = await fetchApi(`/api/credit-notes?id=${cn._id}`, { method: 'DELETE' });
    if (res.success) {
      setCreditNotes((prev) => prev.filter((item) => item._id !== cn._id));
      if (selectedNote?._id === cn._id) setSelectedNote(null);
    } else {
      alert(res.error || 'Failed to remove credit note');
    }
  };

  const filteredCreditNotes = creditNotes.filter((cn) => {
    if (!tableSearch.trim()) return true;
    const q = tableSearch.trim().toLowerCase();
    const cName = String(getCustomerName(cn.customerId) || '').toLowerCase();
    return (
      String(cn.creditNoteNumber || '').toLowerCase().includes(q) ||
      String(cn.customerId || '').toLowerCase().includes(q) ||
      String(cn.reason || '').toLowerCase().includes(q) ||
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
                <FileMinus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <span>Credit Note Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Issue credit notes against invoices and manage customer balance adjustments
              </p>
            </div>

            <button
              onClick={openModal}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Issue Credit Note</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="relative max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search credit notes by customer name, ID, credit #, or reason..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>
          </div>

          {selectedNote ? (
            <div className="flex flex-col lg:flex-row gap-5 items-stretch lg:h-[calc(100vh-210px)]">
              {/* Left Column: All Credit Notes List */}
              <div className="w-full lg:w-64 glass-card rounded-2xl overflow-hidden shrink-0 flex flex-col max-h-[380px] lg:max-h-none lg:h-full shadow-sm border border-slate-200 dark:border-slate-800">
                <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950/70 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">All Credit Notes</span>
                    <span className="text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-full">
                      {filteredCreditNotes.length}
                    </span>
                  </div>
                  <button
                    onClick={() => setSelectedNote(null)}
                    className="text-xs text-slate-500 hover:text-sky-600 font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    <span>Table View</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 flex-1">
                  {filteredCreditNotes.map((cn) => {
                    const isActive = selectedNote._id === cn._id;
                    return (
                      <div
                        key={cn._id}
                        onClick={() => setSelectedNote(cn)}
                        className={`p-3.5 transition cursor-pointer border-l-4 ${
                          isActive
                            ? 'bg-sky-50/80 dark:bg-sky-950/40 border-l-sky-500'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 border-l-transparent'
                        }`}
                      >
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-bold text-xs text-slate-900 dark:text-white truncate max-w-[140px]">
                            {getCustomerName(cn.customerId)}
                          </span>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-white shrink-0 ml-2">
                            {cn.currency} {Number(cn.amount).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 font-mono">
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">{cn.creditNoteNumber}</span>
                          <span>•</span>
                          <span>{cn.issueDate}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Detail View */}
              <div className="flex-1 min-w-0 flex flex-col gap-4">
                <div className="bg-white dark:bg-slate-950 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-base font-black font-mono text-slate-900 dark:text-white">
                      {selectedNote.creditNoteNumber}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400">
                      {selectedNote.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSendEmail(selectedNote)}
                      disabled={sendingEmail}
                      className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition disabled:opacity-50"
                    >
                      <Mail className="w-3.5 h-3.5 text-sky-500" />
                      <span>{sendingEmail ? 'Sending...' : 'Send Email'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadPDF(selectedNote)}
                      className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition"
                    >
                      <Download className="w-3.5 h-3.5 text-sky-500" />
                      <span>PDF / Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCreditNote(selectedNote)}
                      className="p-1.5 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 rounded-xl transition cursor-pointer"
                      title="Remove Credit Note"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedNote(null)}
                      className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-lg p-8 space-y-6">
                  <div className="flex justify-between items-start border-b border-slate-200 pb-6">
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <img
                        src={selectedCompany?.pdfSettings?.customLogoUrl || SEASON_TRAVELS_LOGO_BASE64}
                        alt={selectedCompany?.name || 'Season Travels'}
                        className="h-7 w-auto object-contain mb-2"
                      />
                      <div className="font-bold text-sm text-slate-900 uppercase">
                        {selectedCompany?.name || 'Season Travels'}
                      </div>
                      {selectedCompany?.address && <div>{selectedCompany.address}</div>}
                      {selectedCompany?.email && <div>{selectedCompany.email}</div>}
                      {selectedCompany?.phone && <div>{selectedCompany.phone}</div>}
                    </div>
                    <div className="text-right text-xs font-mono space-y-1">
                      <div className="text-2xl font-light text-slate-900 font-sans">Credit Note</div>
                      <div className="text-xs font-mono font-bold text-indigo-600">{selectedNote.creditNoteNumber}</div>
                      <div><span className="text-slate-500">Issue Date: </span><span className="font-bold">{selectedNote.issueDate}</span></div>
                      <div><span className="text-slate-500">Status: </span><span className="font-bold">{selectedNote.status}</span></div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                    <div>
                      <div className="text-slate-500 uppercase text-[10px] font-bold">Customer</div>
                      {(() => {
                        const c = getCustomerDetails(selectedNote.customerId, selectedNote.invoiceId);
                        return (
                          <div className="mt-1 space-y-0.5">
                            <div className="font-bold text-sm text-slate-900">{c.name}</div>
                            <div className="font-mono text-slate-500">{c.id}</div>
                            {c.email && <div className="font-mono text-slate-600">{c.email}</div>}
                            {c.mobile && <div className="font-mono text-slate-600">{c.mobile}</div>}
                            {c.address && <div className="text-slate-600">{c.address}{c.country ? `, ${c.country}` : ''}</div>}
                          </div>
                        );
                      })()}
                    </div>
                    <div>
                      <div className="text-slate-500 uppercase text-[10px] font-bold">Reason / Details</div>
                      <div className="text-slate-800 mt-1">{selectedNote.reason || '-'}</div>
                    </div>
                  </div>

                  <div className="border-t border-slate-200 pt-4 flex justify-end">
                    <div className="w-full max-w-xs space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Credit Amount</span>
                        <span className="font-mono font-bold">{selectedNote.currency} {Number(selectedNote.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Used Amount</span>
                        <span className="font-mono">{selectedNote.currency} {Number(selectedNote.usedAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between p-2.5 bg-slate-100 rounded-lg font-bold">
                        <span>Remaining Balance</span>
                        <span className="font-mono">{selectedNote.currency} {Number(selectedNote.remainingAmount ?? selectedNote.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="glass-card rounded-2xl overflow-hidden">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-4">Credit Note #</th>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Issue Date</th>
                    <th className="p-4">Reason</th>
                    <th className="p-4 text-right">Amount</th>
                    <th className="p-4 text-right">Remaining</th>
                    <th className="p-4 text-center">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400">Loading credit notes...</td>
                    </tr>
                  ) : filteredCreditNotes.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400 italic">No credit notes issued.</td>
                    </tr>
                  ) : (
                    filteredCreditNotes.map((cn) => (
                      <tr
                        key={cn._id}
                        onClick={() => setSelectedNote(cn)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                      >
                        <td className="p-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">{cn.creditNoteNumber}</td>
                        <td className="p-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{getCustomerName(cn.customerId)}</div>
                          <div className="text-[10px] font-mono text-slate-400">{cn.customerId}</div>
                        </td>
                        <td className="p-4 font-bold text-slate-900 dark:text-slate-100">{cn.issueDate}</td>
                        <td className="p-4 text-slate-600 dark:text-slate-300 truncate max-w-[220px]">{cn.reason}</td>
                        <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{cn.currency} {Number(cn.amount).toLocaleString()}</td>
                        <td className="p-4 text-right font-mono text-emerald-600 dark:text-emerald-400">{cn.currency} {Number(cn.remainingAmount ?? cn.amount).toLocaleString()}</td>
                        <td className="p-4 text-center">
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400">
                            {cn.status}
                          </span>
                        </td>
                        <td className="p-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleDeleteCreditNote(cn)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                            title="Remove Credit Note"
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
          )}

          {modalOpen && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Issue Credit Note</h3>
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

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Credit Amount ({selectedCompany?.defaultCurrency}) *</label>
                    <input
                      type="number"
                      required
                      step="any"
                      value={amount}
                      onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-indigo-600 dark:text-indigo-400 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Reason *</label>
                    <textarea
                      required
                      rows={2}
                      placeholder="e.g. Fare adjustment or itinerary change credit"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Issuing...' : 'Issue Credit Note'}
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
