'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Download, Edit, Mail, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { SEASON_TRAVELS_LOGO_BASE64 } from '@/lib/pdf-assets';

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
  const [selectedNote, setSelectedNote] = useState<any | null>(null);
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
  const [sendingEmail, setSendingEmail] = useState(false);
  const [error, setError] = useState('');

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editReason, setEditReason] = useState('');
  const [editRefundAmount, setEditRefundAmount] = useState<number>(0);
  const [editRefundFee, setEditRefundFee] = useState<number>(0);
  const [editStatus, setEditStatus] = useState<'DRAFT' | 'REFUNDED'>('DRAFT');
  const [editItems, setEditItems] = useState<{ description: string; amount: string }[]>([]);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const handleDownloadPDF = async (rn: any) => {
    const details = getCustomerDetails(rn.customerId, rn.invoiceId);
    const { generateRefundNotePDF } = await import('@/lib/pdf-generator');
    await generateRefundNotePDF(rn, selectedCompany, {
      displayName: details.name,
      fullName: details.name,
      email: details.email,
      mobile: details.mobile,
      address: details.address,
    });
  };

  const handleSendEmail = async (rn: any) => {
    const cust = customers.find((c) => c.customerId === rn.customerId || c._id === rn.customerId);
    const defaultEmail = cust?.email || '';
    const recipient = prompt('Send Refund Note PDF to customer email:', defaultEmail);
    if (!recipient || !recipient.includes('@')) return;
    setSendingEmail(true);
    let pdfBase64 = '';
    const pdfFilename = `${rn.refundNumber || 'RefundNote'}.pdf`;
    if (selectedCompany) {
      try {
        const details = getCustomerDetails(rn.customerId, rn.invoiceId);
        const { generateRefundNotePDF } = await import('@/lib/pdf-generator');
        const doc = await generateRefundNotePDF(
          rn,
          selectedCompany,
          { fullName: details.name, email: details.email, mobile: details.mobile, address: details.address },
          { download: false }
        );
        pdfBase64 = String(doc.output('datauristring').split(',')[1] || '');
      } catch {}
    }
    const res = await fetchApi('/api/refund-notes/send-email', {
      method: 'POST',
      body: JSON.stringify({
        refundNoteId: rn._id,
        companyId: selectedCompany?._id,
        email: recipient.trim(),
        pdfBase64: pdfBase64 || undefined,
        pdfFilename,
      }),
    });
    setSendingEmail(false);
    if (res.success) {
      alert(`✓ Refund Note sent to ${recipient.trim()}`);
    } else {
      alert(res.error || 'Failed to send email');
    }
  };

  const loadRefundNotes = async () => {
    const url = getRefundNotesUrl();
    if (!url || !selectedCompany?._id) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const [rnRes, invRes, custRes] = await Promise.all([
      fetchApi(url),
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}`),
      fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=500`),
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
    if (selectedCompany?._id) {
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}`).then((res) => {
        if (res.success && Array.isArray(res.data)) setInvoices(res.data);
      });
    }
  };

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
      if (selectedNote?._id === rn._id) setSelectedNote(null);
    } else {
      alert(res.error || 'Failed to remove refund note');
    }
  };

  const getBookingRef = (rn: any) => {
    if (rn.bookingReference || rn.bookingRef) return rn.bookingReference || rn.bookingRef;
    const inv = invoices.find((i: any) => i._id === rn.invoiceId || i.invoiceNumber === rn.invoiceId || i.invoiceId === rn.invoiceId);
    return inv?.bookingReference || inv?.bookingRef || '—';
  };

  const openEditModal = (rn: any) => {
    setEditReason(rn.refundReason || '');
    setEditRefundAmount(Number(rn.refundAmount || 0));
    setEditRefundFee(Number(rn.refundFee || 0));
    setEditStatus(rn.status === 'REFUNDED' ? 'REFUNDED' : 'DRAFT');
    setEditItems(
      Array.isArray(rn.items) && rn.items.length > 0
        ? rn.items.map((it: any) => ({ description: it.description || '', amount: String(it.amount ?? '') }))
        : [{ description: '', amount: '' }]
    );
    setEditError('');
    setEditModalOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNote?._id) return;
    const netTotal = Math.max(0, Number(editRefundAmount || 0) - Number(editRefundFee || 0));
    const cleanedItems = editItems
      .map((it) => ({ description: it.description.trim(), amount: Number(it.amount || 0) }))
      .filter((it) => it.description || it.amount > 0);
    const itemsTotal = cleanedItems.reduce((sum, it) => sum + (Number.isFinite(it.amount) ? it.amount : 0), 0);
    if (itemsTotal > netTotal + 0.001) {
      setEditError(`Line items total (${itemsTotal.toFixed(2)}) cannot exceed net refund total (${netTotal.toFixed(2)})`);
      return;
    }
    setEditSaving(true);
    setEditError('');
    const res = await fetchApi('/api/refund-notes', {
      method: 'PUT',
      body: JSON.stringify({
        _id: selectedNote._id,
        refundReason: editReason,
        refundAmount: Number(editRefundAmount || 0),
        refundFee: Number(editRefundFee || 0),
        netRefundAmount: netTotal,
        status: editStatus,
        items: cleanedItems,
      }),
    });
    setEditSaving(false);
    if (res.success) {
      setSelectedNote(res.data);
      setEditModalOpen(false);
      await loadRefundNotes();
    } else {
      setEditError(res.error || 'Failed to update refund note');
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

        <main className="p-4 lg:p-5 space-y-3 flex-1 overflow-y-auto overflow-x-hidden">
          {!selectedNote && (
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
              <span>Draft Refund Note</span>
            </button>
          </div>
          )}

          {!selectedNote && (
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
          )}

          {selectedNote ? (
            <div className="flex flex-col lg:flex-row gap-5 items-stretch lg:h-[calc(100vh-105px)]">
              {/* Left Column: All Refund Notes List */}
              <div className="w-full lg:w-64 glass-card rounded-2xl overflow-hidden shrink-0 flex flex-col max-h-[380px] lg:max-h-none lg:h-full shadow-sm border border-slate-200 dark:border-slate-800">
                <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950/70 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">All Refund Notes</span>
                    <span className="text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full">
                      {filteredRefundNotes.length}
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
                  {filteredRefundNotes.map((rn) => {
                    const isActive = selectedNote._id === rn._id;
                    return (
                      <div
                        key={rn._id}
                        onClick={() => setSelectedNote(rn)}
                        className={`p-3.5 transition cursor-pointer border-l-4 ${
                          isActive
                            ? 'bg-sky-50/80 dark:bg-sky-950/40 border-l-sky-500'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 border-l-transparent'
                        }`}
                      >
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-bold text-xs text-slate-900 dark:text-white truncate max-w-[140px]">
                            {getCustomerName(rn.customerId)}
                          </span>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-white shrink-0 ml-2">
                            {rn.currency} {Number(rn.netRefundAmount).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 font-mono">
                          <span className="font-bold text-amber-600 dark:text-amber-400">{rn.refundNumber}</span>
                          <span>•</span>
                          <span>{rn.refundDate}</span>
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
                      {selectedNote.refundNumber}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400">
                      {selectedNote.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedNote)}
                      className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition"
                    >
                      <Edit className="w-3.5 h-3.5 text-amber-500" />
                      <span>Edit</span>
                    </button>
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
                      onClick={() => handleDeleteRefund(selectedNote)}
                      className="p-1.5 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 rounded-xl transition cursor-pointer"
                      title="Remove Refund Note"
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
                      <div className="text-2xl font-light text-slate-900 font-sans">Refund Note</div>
                      <div className="text-xs font-mono font-bold text-amber-600">{selectedNote.refundNumber}</div>
                      <div><span className="text-slate-500">Refund Date: </span><span className="font-bold">{selectedNote.refundDate}</span></div>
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
                      <div className="text-slate-500 uppercase text-[10px] font-bold">Booking Ref</div>
                      <div className="font-mono font-bold text-slate-900 mt-1 mb-3">{getBookingRef(selectedNote)}</div>
                      <div className="text-slate-500 uppercase text-[10px] font-bold">Refund Reason</div>
                      <div className="text-slate-800 mt-1">{selectedNote.refundReason || '-'}</div>
                    </div>
                  </div>

                  {Array.isArray(selectedNote.items) && selectedNote.items.length > 0 && (
                    <div className="border-t border-slate-200 pt-4 space-y-1.5 text-xs">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Item Breakdown</div>
                      {selectedNote.items.map((it: any, idx: number) => (
                        <div key={idx} className="flex justify-between text-slate-700">
                          <span>{it.description || 'Item'}</span>
                          <span className="font-mono font-semibold">{selectedNote.currency} {Number(it.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="border-t border-slate-200 pt-4 flex justify-end">
                    <div className="w-full max-w-xs space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Original Amount</span>
                        <span className="font-mono">{selectedNote.currency} {Number(selectedNote.originalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Gross Refund</span>
                        <span className="font-mono">{selectedNote.currency} {Number(selectedNote.refundAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Refund Fee</span>
                        <span className="font-mono text-rose-600">(-) {selectedNote.currency} {Number(selectedNote.refundFee || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between p-2.5 bg-slate-100 rounded-lg font-bold">
                        <span>Net Refund</span>
                        <span className="font-mono text-amber-600">{selectedNote.currency} {Number(selectedNote.netRefundAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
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
                  <th className="p-4">Refund #</th>
                  <th className="p-4">Customer</th>
                  <th className="p-4">Refund Date</th>
                  <th className="p-4">Booking Ref</th>
                  <th className="p-4 text-right">Net Refund</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">Loading refund notes...</td>
                  </tr>
                ) : filteredRefundNotes.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 italic">No refund notes recorded.</td>
                  </tr>
                ) : (
                  filteredRefundNotes.map((rn) => (
                    <tr
                      key={rn._id}
                      onClick={() => setSelectedNote(rn)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                    >
                      <td className="p-4 font-mono font-bold text-amber-600 dark:text-amber-400">{rn.refundNumber}</td>
                      <td className="p-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{getCustomerName(rn.customerId)}</div>
                        <div className="text-[10px] font-mono text-slate-400">{rn.customerId}</div>
                      </td>
                      <td className="p-4 font-bold text-slate-900 dark:text-slate-100">{rn.refundDate}</td>
                      <td className="p-4 text-slate-600 dark:text-slate-300 truncate max-w-[180px] font-mono">{getBookingRef(rn)}</td>
                      <td className="p-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">{rn.currency} {Number(rn.netRefundAmount).toLocaleString()}</td>
                      <td className="p-4 text-center">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          rn.status === 'DRAFT'
                            ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                        }`}>
                          {rn.status || 'DRAFT'}
                        </span>
                      </td>
                      <td className="p-4 text-right" onClick={(e) => e.stopPropagation()}>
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
          )}

          {modalOpen && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Draft Refund Note</h3>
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
                    {saving ? 'Saving...' : 'Save as Draft'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {editModalOpen && selectedNote && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-lg space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Edit Refund Note ({selectedNote.refundNumber})</h3>
                  <button onClick={() => setEditModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {editError && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">{editError}</div>}

                <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Gross Refund</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editRefundAmount}
                        onChange={(e) => setEditRefundAmount(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Refund Fee</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editRefundFee}
                        onChange={(e) => setEditRefundFee(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Status</label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value as 'DRAFT' | 'REFUNDED')}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold"
                      >
                        <option value="DRAFT">DRAFT</option>
                        <option value="REFUNDED">REFUNDED</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Reason / Notes</label>
                    <input
                      type="text"
                      value={editReason}
                      onChange={(e) => setEditReason(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-slate-500 dark:text-slate-400 font-semibold">
                        Line Items (within {selectedNote.currency} {Math.max(0, Number(editRefundAmount || 0) - Number(editRefundFee || 0)).toFixed(2)})
                      </label>
                      <button
                        type="button"
                        onClick={() => setEditItems([...editItems, { description: '', amount: '' }])}
                        className="text-sky-600 hover:text-sky-700 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Item
                      </button>
                    </div>
                    {editItems.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Description"
                          value={item.description}
                          onChange={(e) => {
                            const next = [...editItems];
                            next[idx] = { ...next[idx], description: e.target.value };
                            setEditItems(next);
                          }}
                          className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Price"
                          value={item.amount}
                          onChange={(e) => {
                            const next = [...editItems];
                            next[idx] = { ...next[idx], amount: e.target.value };
                            setEditItems(next);
                          }}
                          className="w-28 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-right"
                        />
                        <button
                          type="button"
                          onClick={() => setEditItems(editItems.filter((_, i) => i !== idx))}
                          className="p-2 text-slate-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="text-right text-[11px] font-mono text-slate-500">
                      Items Total: {selectedNote.currency} {editItems.reduce((s, it) => s + Number(it.amount || 0), 0).toFixed(2)} / {Math.max(0, Number(editRefundAmount || 0) - Number(editRefundFee || 0)).toFixed(2)}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={editSaving}
                      className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {editSaving ? 'Saving...' : 'Save Changes'}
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
