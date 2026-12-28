'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { createZipBlob, triggerBlobDownload } from '@/lib/zip-export';
import { ArrowLeft, Download, Edit, FileMinus, Mail, Plus, RotateCcw, Search, Trash2, Undo2, X } from 'lucide-react';
import { SEASON_TRAVELS_LOGO_BASE64 } from '@/lib/pdf-assets';

interface CreditNoteLineItem {
  title: string;
  description: string;
  quantity: number;
  rate: string;
}

export default function CreditNotesPage() {
  const { selectedCompany, selectedFY, user } = useApp();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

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
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/credit-notes?companyId=${selectedCompany._id}${fyQuery}`);
    }
    return true;
  });

  const [tableSearch, setTableSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selectedNote, setSelectedNote] = useState<any | null>(null);

  useEffect(() => {
    const onNavReset = (e: any) => {
      if (!e?.detail || e.detail === '/sales/credit-notes') {
        setSelectedNote(null);
      }
    };
    window.addEventListener('sidebar-nav-reset', onNavReset);
    return () => window.removeEventListener('sidebar-nav-reset', onNavReset);
  }, []);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [refunding, setRefunding] = useState(false);

  // Unified Quote-style Create / Edit Form State
  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string>('');
  const [formCustomerQuery, setFormCustomerQuery] = useState('');
  const [formCustomerId, setFormCustomerId] = useState('');
  const [formCustomerObj, setFormCustomerObj] = useState<any | null>(null);
  const [formInvoiceQuery, setFormInvoiceQuery] = useState('');
  const [formInvoiceObj, setFormInvoiceObj] = useState<any | null>(null);
  const [formIssueDate, setFormIssueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [formRefundDate, setFormRefundDate] = useState('');
  const [formBookingRef, setFormBookingRef] = useState('');
  const [formCurrency, setFormCurrency] = useState('SEK');
  const [formAmount, setFormAmount] = useState<number>(0);
  const [formStatus, setFormStatus] = useState<'DRAFT' | 'ISSUED' | 'REFUNDED'>('DRAFT');
  const [formPaymentMethod, setFormPaymentMethod] = useState('Bank Transfer');
  const [formReason, setFormReason] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formItems, setFormItems] = useState<CreditNoteLineItem[]>([
    { title: '', description: '', quantity: 1, rate: '' },
  ]);
  const [activeItemRow, setActiveItemRow] = useState<number | null>(null);
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadCreditNotes = async () => {
    const url = getCreditNotesUrl();
    if (!url || !selectedCompany?._id) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const [cnRes, invRes, custRes, itemRes] = await Promise.all([
      fetchApi(url),
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}`),
      fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=500`),
      fetchApi(`/api/items?companyId=${selectedCompany._id}`),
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
    if (itemRes.success) {
      setCatalogItems(Array.isArray(itemRes.data) ? itemRes.data : itemRes.data?.items || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    setSelectedNote(null);
    setFormMode(null);
  }, [selectedCompany?._id]);

  useEffect(() => {
    loadCreditNotes();
  }, [selectedCompany, selectedFY]);

  const getLinkedInvoice = (cn: any) => {
    return (
      invoices.find(
        (i: any) =>
          (cn.passengerInvoiceId && i._id === cn.passengerInvoiceId) ||
          (cn.passengerInvoiceNumber && i.invoiceNumber === cn.passengerInvoiceNumber) ||
          (cn.invoiceId && (i._id === cn.invoiceId || i.invoiceNumber === cn.invoiceId))
      ) || null
    );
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

  const getBookingRef = (cn: any) => {
    if (cn.bookingReference || cn.bookingRef) return cn.bookingReference || cn.bookingRef;
    const inv = getLinkedInvoice(cn);
    return inv?.bookingReference || inv?.bookingRef || '—';
  };

  const handleDownloadPDF = async (cn: any) => {
    const details = getCustomerDetails(cn.customerId, cn.passengerInvoiceId || cn.invoiceId);
    const linkedInv = getLinkedInvoice(cn);
    const { generateCreditNotePDF } = await import('@/lib/pdf-generator');
    await generateCreditNotePDF(
      cn,
      selectedCompany,
      {
        displayName: details.name,
        fullName: details.name,
        email: details.email,
        mobile: details.mobile,
        address: details.address,
      },
      { invoice: linkedInv }
    );
  };

  const handleSendEmail = async (cn: any) => {
    const cust = customers.find((c) => c.customerId === cn.customerId || c._id === cn.customerId);
    const defaultEmail = cust?.email || '';
    const recipient = prompt('Send Credit Note PDF to customer email:', defaultEmail);
    if (!recipient || !recipient.includes('@')) return;
    setSendingEmail(true);
    let pdfBase64 = '';
    const pdfFilename = `${cn.creditNoteNumber || 'CreditNote'}.pdf`;
    if (selectedCompany) {
      try {
        const linkedInv = getLinkedInvoice(cn);
        const details = getCustomerDetails(cn.customerId, cn.passengerInvoiceId || cn.invoiceId);
        const { generateCreditNotePDF } = await import('@/lib/pdf-generator');
        const doc = await generateCreditNotePDF(
          cn,
          selectedCompany,
          { fullName: details.name, email: details.email, mobile: details.mobile, address: details.address },
          { download: false, invoice: linkedInv }
        );
        pdfBase64 = String(doc.output('datauristring').split(',')[1] || '');
      } catch {}
    }
    const res = await fetchApi('/api/credit-notes/send-email', {
      method: 'POST',
      body: JSON.stringify({
        creditNoteId: cn._id,
        companyId: selectedCompany?._id,
        email: recipient.trim(),
        pdfBase64: pdfBase64 || undefined,
        pdfFilename,
      }),
    });
    setSendingEmail(false);
    if (res.success) {
      alert(`✓ Credit Note sent to ${recipient.trim()}`);
    } else {
      alert(res.error || 'Failed to send email');
    }
  };

  const openCreateForm = () => {
    setFormMode('create');
    setEditingNoteId('');
    setFormCustomerQuery('');
    setFormCustomerId('');
    setFormCustomerObj(null);
    setFormInvoiceQuery('');
    setFormInvoiceObj(null);
    setFormIssueDate(new Date().toISOString().split('T')[0]);
    setFormRefundDate('');
    setFormBookingRef('');
    setFormCurrency(selectedCompany?.defaultCurrency || 'SEK');
    setFormAmount(0);
    setFormStatus('DRAFT');
    setFormPaymentMethod('Bank Transfer');
    setFormReason('');
    setFormNote('');
    setFormItems([{ title: '', description: '', quantity: 1, rate: '' }]);
    setFormError('');
  };

  const openEditForm = (cn: any) => {
    const linkedInv = getLinkedInvoice(cn);
    const custObj =
      customers.find(
        (c) =>
          c.customerId === cn.customerId ||
          c._id === cn.customerId ||
          String(c.customerId || '').toUpperCase() === String(cn.customerId || '').toUpperCase()
      ) || null;
    setFormMode('edit');
    setEditingNoteId(cn._id);
    setFormCustomerId(cn.customerId || '');
    setFormCustomerObj(custObj);
    setFormCustomerQuery(custObj ? custObj.displayName || custObj.fullName : getCustomerName(cn.customerId));
    setFormInvoiceObj(linkedInv);
    setFormInvoiceQuery(cn.passengerInvoiceNumber || linkedInv?.invoiceNumber || '');
    setFormIssueDate(cn.issueDate || new Date().toISOString().split('T')[0]);
    setFormRefundDate(cn.refundDate || '');
    setFormBookingRef(cn.bookingReference || linkedInv?.bookingReference || '');
    setFormCurrency(cn.currency || selectedCompany?.defaultCurrency || 'SEK');
    setFormAmount(Number(cn.amount || 0));
    setFormStatus(cn.status === 'ISSUED' ? 'ISSUED' : cn.status === 'REFUNDED' ? 'REFUNDED' : 'DRAFT');
    setFormPaymentMethod(cn.paymentMethod || 'Bank Transfer');
    setFormReason(cn.reason || '');
    setFormNote(cn.note || '');
    setFormItems(
      Array.isArray(cn.items) && cn.items.length > 0
        ? cn.items.map((it: any) => ({
            title: it.title || it.description || '',
            description: it.description && it.description !== it.title ? it.description : '',
            quantity: Number(it.quantity) || 1,
            rate: String(it.rate ?? it.amount ?? ''),
          }))
        : [{ title: '', description: '', quantity: 1, rate: '' }]
    );
    setFormError('');
  };

  const handleSelectFormInvoice = (inv: any) => {
    setFormInvoiceObj(inv);
    setFormInvoiceQuery(inv.invoiceNumber || '');
    setFormBookingRef(inv.bookingReference || formBookingRef);
    setFormCurrency(inv.currency || formCurrency);
    if (formMode === 'create' && (!formAmount || formAmount === 0)) {
      setFormAmount(Number(inv.paidAmount ?? inv.totalAmount ?? 0));
    }
    if (inv.customerId) {
      setFormCustomerId(inv.customerId);
      const cust = customers.find((c) => c.customerId === inv.customerId || c._id === inv.customerId) || null;
      setFormCustomerObj(cust);
      setFormCustomerQuery(cust ? cust.displayName || cust.fullName : inv.customerName || inv.customerId);
    }
  };

  const handleFormInvoiceInput = (val: string) => {
    setFormInvoiceQuery(val);
    const trimmed = val.trim().toLowerCase();
    if (!trimmed) {
      setFormInvoiceObj(null);
      return;
    }
    const exact = invoices.find((i: any) => String(i.invoiceNumber || '').trim().toLowerCase() === trimmed);
    if (exact) {
      handleSelectFormInvoice(exact);
    }
  };

  const matchingCustomers = formCustomerQuery.trim()
    ? customers
        .filter((c) => {
          const q = formCustomerQuery.trim().toLowerCase();
          return (
            String(c.displayName || '').toLowerCase().includes(q) ||
            String(c.fullName || '').toLowerCase().includes(q) ||
            String(c.companyName || '').toLowerCase().includes(q) ||
            String(c.email || '').toLowerCase().includes(q) ||
            String(c.mobile || c.phone || '').toLowerCase().includes(q) ||
            String(c.customerId || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 6)
    : [];

  const matchingInvoices = formInvoiceQuery.trim()
    ? invoices
        .filter((inv) => {
          if (formCustomerId && inv.customerId !== formCustomerId) {
            // still allow searching by exact invoice number across all customers
            const q = formInvoiceQuery.trim().toLowerCase();
            return String(inv.invoiceNumber || '').toLowerCase().includes(q);
          }
          const q = formInvoiceQuery.trim().toLowerCase();
          return (
            String(inv.invoiceNumber || '').toLowerCase().includes(q) ||
            String(inv.bookingReference || '').toLowerCase().includes(q) ||
            String(inv.customerName || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 6)
    : [];

  const computeRowAmount = (it: CreditNoteLineItem) => (Number(it.quantity) || 1) * (Number(it.rate) || 0);
  const formItemsTotal = formItems.reduce((sum, it) => sum + computeRowAmount(it), 0);

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!selectedCompany?._id || !selectedFY?._id) return;
    if (!formCustomerId.trim()) {
      setFormError('Please search and select a customer or enter an invoice number.');
      return;
    }
    const creditTotal = Number(formAmount || 0);
    if (creditTotal <= 0) {
      setFormError('Please enter a valid Credit Note amount greater than 0.');
      return;
    }

    const cleanedItems = formItems
      .map((it) => {
        const qty = Number(it.quantity) || 1;
        const rate = Number(it.rate) || 0;
        return {
          title: it.title.trim(),
          description: it.description.trim() || it.title.trim(),
          quantity: qty,
          rate,
          amount: qty * rate,
        };
      })
      .filter((it) => it.title || it.description || it.amount > 0);

    const itemsSum = cleanedItems.reduce((s, it) => s + it.amount, 0);
    if (itemsSum > creditTotal + 0.001) {
      setFormError(`Items total (${itemsSum.toFixed(2)}) cannot exceed Credit Note amount (${creditTotal.toFixed(2)}).`);
      return;
    }

    setFormSaving(true);
    let res: any;
    if (formMode === 'create') {
      res = await fetchApi('/api/credit-notes', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompany._id,
          financialYearId: selectedFY._id,
          customerId: formCustomerId.trim(),
          invoiceId: formInvoiceObj?._id || 'MANUAL',
          passengerInvoiceId: formInvoiceObj?._id || '',
          passengerInvoiceNumber: formInvoiceObj?.invoiceNumber || formInvoiceQuery.trim() || '',
          bookingReference: formBookingRef.trim(),
          issueDate: formIssueDate,
          refundDate: formRefundDate,
          amount: creditTotal,
          currency: formCurrency || selectedCompany.defaultCurrency,
          reason: formReason.trim() || 'Credit Note',
          paymentMethod: 'Bank Transfer',
          note: formNote.trim(),
          status: formStatus,
          items: cleanedItems,
        }),
      });
    } else {
      res = await fetchApi('/api/credit-notes', {
        method: 'PUT',
        body: JSON.stringify({
          id: editingNoteId,
          customerId: formCustomerId.trim(),
          passengerInvoiceId: formInvoiceObj?._id || selectedNote?.passengerInvoiceId || '',
          passengerInvoiceNumber: formInvoiceObj?.invoiceNumber || formInvoiceQuery.trim() || '',
          bookingReference: formBookingRef.trim(),
          issueDate: formIssueDate,
          refundDate: formRefundDate,
          amount: creditTotal,
          reason: formReason.trim() || 'Credit Note',
          paymentMethod: 'Bank Transfer',
          note: formNote.trim(),
          status: formStatus,
          items: cleanedItems,
        }),
      });
    }
    setFormSaving(false);

    if (res.success && res.data) {
      setSelectedNote(res.data);
      setFormMode(null);
      await loadCreditNotes();
    } else {
      setFormError(res.error || 'Failed to save credit note.');
    }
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

  const handleRefundCreditNote = async (cn: any) => {
    if (!cn?._id) return;
    setRefunding(true);
    const res = await fetchApi('/api/credit-notes', {
      method: 'PUT',
      body: JSON.stringify({
        id: cn._id,
        refunded: true,
      }),
    });
    setRefunding(false);
    if (res.success && res.data) {
      setSelectedNote(res.data);
      await loadCreditNotes();
    } else {
      alert(res.error || 'Failed to mark credit note as refunded');
    }
  };

  const handleUndoRefundCreditNote = async (cn: any) => {
    if (!cn?._id) return;
    setRefunding(true);
    const res = await fetchApi('/api/credit-notes', {
      method: 'PUT',
      body: JSON.stringify({
        id: cn._id,
        undoRefund: true,
      }),
    });
    setRefunding(false);
    if (res.success && res.data) {
      setSelectedNote(res.data);
      await loadCreditNotes();
    } else {
      alert(res.error || 'Failed to undo refund');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`Delete ${selectedIds.length} selected credit note(s)?`)) return;
    setBulkBusy(true);
    try {
      await Promise.all(selectedIds.map((id) => fetchApi(`/api/credit-notes?id=${id}`, { method: 'DELETE' })));
      setSelectedIds([]);
      await loadCreditNotes();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkExportPDF = async () => {
    const selected = filteredCreditNotes.filter((cn) => selectedIds.includes(cn._id));
    if (selected.length === 0) return;
    setBulkBusy(true);
    try {
      const { generateCreditNotePDF } = await import('@/lib/pdf-generator');
      for (const cn of selected) {
        const details = getCustomerDetails(cn.customerId, cn.passengerInvoiceId || cn.invoiceId);
        const linkedInv = getLinkedInvoice(cn);
        await generateCreditNotePDF(
          cn,
          selectedCompany,
          {
            displayName: details.name,
            fullName: details.name,
            email: details.email,
            mobile: details.mobile,
            address: details.address,
          },
          { download: true, invoice: linkedInv }
        );
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkExportZip = async () => {
    const selected = filteredCreditNotes.filter((cn) => selectedIds.includes(cn._id));
    if (selected.length === 0) return;
    setBulkBusy(true);
    try {
      const { generateCreditNotePDF } = await import('@/lib/pdf-generator');
      const entries: { name: string; data: Uint8Array }[] = [];
      for (const cn of selected) {
        const details = getCustomerDetails(cn.customerId, cn.passengerInvoiceId || cn.invoiceId);
        const linkedInv = getLinkedInvoice(cn);
        const doc = await generateCreditNotePDF(
          cn,
          selectedCompany,
          {
            displayName: details.name,
            fullName: details.name,
            email: details.email,
            mobile: details.mobile,
            address: details.address,
          },
          { download: false, invoice: linkedInv }
        );
        entries.push({
          name: `${cn.creditNoteNumber || cn._id}.pdf`,
          data: new Uint8Array(doc.output('arraybuffer')),
        });
      }
      const zipBlob = createZipBlob(entries);
      triggerBlobDownload(zipBlob, `CreditNotes-${new Date().toISOString().split('T')[0]}.zip`);
    } finally {
      setBulkBusy(false);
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

        <main className="p-4 lg:p-5 space-y-3 flex-1 overflow-y-auto overflow-x-hidden">
          {(!selectedNote || formMode !== null) && (
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <FileMinus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <span>Credit Note Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Create and manage credit notes against invoices and customer balance adjustments
              </p>
            </div>

            {formMode === null && (
              <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto shrink-0">
                {!selectedNote && selectedIds.length > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={handleBulkExportPDF}
                      className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3 h-3" />
                      <span>{bulkBusy ? 'Preparing...' : `Download 1 PDF (${selectedIds.length})`}</span>
                    </button>
                    <button
                      type="button"
                      disabled={bulkBusy}
                      onClick={handleBulkExportZip}
                      className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3 h-3" />
                      <span>{bulkBusy ? 'Preparing...' : `Download ZIP (${selectedIds.length})`}</span>
                    </button>
                    {isSuperAdmin && (
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={handleBulkDelete}
                        className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete ({selectedIds.length})</span>
                      </button>
                    )}
                  </>
                )}
                <button
                  onClick={openCreateForm}
                  className="px-2.5 py-1.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-[11px] rounded-lg flex items-center space-x-1 shadow-sm shadow-sky-500/20 transition cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Credit Note</span>
                </button>
              </div>
            )}
          </div>
          )}

          {formMode === null && !selectedNote && (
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
          )}

          {formMode !== null ? (
            <form onSubmit={handleSaveForm} className="space-y-6">
              {formError && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">
                  {formError}
                </div>
              )}

              {/* Card 1: CUSTOMER & CREDIT NOTE DETAILS (Matching Quote/Invoice Form) */}
              <div className="glass-card p-6 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                    Customer &amp; Credit Note Details
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormMode(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                </div>

                <div className="max-w-xl space-y-4">
                  {/* Search Existing Customer */}
                  <div className="relative">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Search Existing Customer *
                    </label>
                    <input
                      type="text"
                      placeholder="Type customer name, company, email or phone..."
                      value={formCustomerQuery}
                      onChange={(e) => {
                        setFormCustomerQuery(e.target.value);
                        if (!e.target.value.trim()) {
                          setFormCustomerId('');
                          setFormCustomerObj(null);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                    />
                    {matchingCustomers.length > 0 &&
                      (!formCustomerObj ||
                        (formCustomerObj.displayName || formCustomerObj.fullName) !== formCustomerQuery.trim()) && (
                        <div className="absolute left-0 right-0 mt-1 max-h-44 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-20 divide-y divide-slate-100 dark:divide-slate-800">
                          {matchingCustomers.map((c) => (
                            <button
                              key={c._id}
                              type="button"
                              onClick={() => {
                                setFormCustomerObj(c);
                                setFormCustomerId(c.customerId || c._id);
                                setFormCustomerQuery(c.displayName || c.fullName);
                              }}
                              className="w-full text-left px-3 py-2 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs cursor-pointer flex items-center justify-between"
                            >
                              <div>
                                <div className="font-bold text-slate-900 dark:text-white">{c.displayName || c.fullName}</div>
                                <div className="text-[10px] text-slate-500">
                                  {c.customerId} {c.email ? `• ${c.email}` : ''}
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                  </div>

                  {/* Invoice Number Search */}
                  <div className="relative">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Invoice Number (SV-...)
                    </label>
                    <input
                      type="text"
                      placeholder="Enter invoice number (e.g. SV1003)..."
                      value={formInvoiceQuery}
                      onChange={(e) => handleFormInvoiceInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
                    />
                    {matchingInvoices.length > 0 &&
                      (!formInvoiceObj || formInvoiceObj.invoiceNumber !== formInvoiceQuery.trim()) && (
                        <div className="absolute left-0 right-0 mt-1 max-h-44 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-20 divide-y divide-slate-100 dark:divide-slate-800">
                          {matchingInvoices.map((inv) => (
                            <button
                              key={inv._id}
                              type="button"
                              onClick={() => handleSelectFormInvoice(inv)}
                              className="w-full text-left px-3 py-2 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs cursor-pointer flex items-center justify-between"
                            >
                              <div>
                                <div className="font-bold text-slate-900 dark:text-white">{inv.invoiceNumber}</div>
                                <div className="text-[10px] text-slate-500">
                                  {inv.customerName || getCustomerName(inv.customerId)} • {inv.invoiceDate}
                                  {inv.bookingReference ? ` • PNR: ${inv.bookingReference}` : ''}
                                </div>
                              </div>
                              <span className="font-mono font-bold text-sky-600">
                                {inv.currency} {Number(inv.paidAmount ?? inv.totalAmount ?? 0).toLocaleString()}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                  </div>

                  {/* Booking Reference / PNR */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Booking Reference / PNR
                    </label>
                    <input
                      type="text"
                      placeholder="E.G. YMFMSY, XZHFM5, PNR..."
                      value={formBookingRef}
                      onChange={(e) => setFormBookingRef(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
                    />
                  </div>

                  {/* Credit Note Date & Refund Date */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Credit Note Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={formIssueDate}
                        onChange={(e) => setFormIssueDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Refund Date
                      </label>
                      <input
                        type="date"
                        value={formRefundDate}
                        onChange={(e) => setFormRefundDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
                      />
                    </div>
                  </div>

                  {/* Credit Note Amount & Status */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Credit Note Amount ({formCurrency}) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={formAmount || ''}
                        onChange={(e) => setFormAmount(Number(e.target.value) || 0)}
                        placeholder="0.00"
                        className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Status
                      </label>
                      <select
                        value={formStatus}
                        onChange={(e) => setFormStatus(e.target.value as 'DRAFT' | 'ISSUED' | 'REFUNDED')}
                        className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold"
                      >
                        <option value="DRAFT">DRAFT</option>
                        <option value="ISSUED">ISSUED</option>
                        <option value="REFUNDED">REFUNDED</option>
                      </select>
                    </div>
                  </div>

                  {/* Payment Method */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Payment Method
                    </label>
                    <input
                      type="text"
                      readOnly
                      value="Bank Transfer"
                      className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200"
                    />
                  </div>

                  {/* Note (Printed on PDF) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Note (Printed on Credit Note PDF)
                    </label>
                    <textarea
                      rows={2}
                      value={formNote}
                      onChange={(e) => setFormNote(e.target.value)}
                      placeholder="Optional note to display on the Credit Note PDF..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Card 2: CREDIT NOTE ITEMS & OPTIONS (Matching Quote/Invoice Item Table) */}
              <div className="glass-card rounded-2xl border border-slate-200 dark:border-slate-800 overflow-visible">
                <div className="px-6 pt-5 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                    Credit Note Items &amp; Options
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Search catalog items or enter product names and amounts within the Credit Note total ({formCurrency} {Number(formAmount || 0).toFixed(2)}).
                  </p>
                </div>

                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="p-3.5 text-left">Item Details</th>
                      <th className="p-3.5 text-right w-24">Quantity</th>
                      <th className="p-3.5 text-right w-36">Rate ({formCurrency})</th>
                      <th className="p-3.5 text-right w-36">Amount</th>
                      <th className="p-3.5 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {formItems.map((item, idx) => {
                      const otherTotal = formItems.reduce((sum, it, i) => (i === idx ? sum : sum + computeRowAmount(it)), 0);
                      const qty = Number(item.quantity) || 1;
                      const maxRowAmount = Math.max(0, Number(formAmount || 0) - otherTotal);
                      const maxRate = qty > 0 ? maxRowAmount / qty : 0;

                      const itemMatches =
                        activeItemRow === idx && item.title.trim()
                          ? catalogItems
                              .filter((ci) => {
                                const q = item.title.trim().toLowerCase();
                                return (
                                  String(ci.name || ci.title || '').toLowerCase().includes(q) ||
                                  String(ci.description || '').toLowerCase().includes(q)
                                );
                              })
                              .slice(0, 6)
                          : activeItemRow === idx
                          ? catalogItems.slice(0, 6)
                          : [];

                      return (
                        <tr key={idx} className="align-top">
                          <td className="p-3 space-y-2 relative">
                            <input
                              type="text"
                              placeholder="TYPE OR CLICK TO SELECT AN ITEM."
                              value={item.title}
                              onFocus={() => setActiveItemRow(idx)}
                              onBlur={() => setTimeout(() => setActiveItemRow((prev) => (prev === idx ? null : prev)), 150)}
                              onChange={(e) => {
                                const next = [...formItems];
                                next[idx] = { ...next[idx], title: e.target.value };
                                setFormItems(next);
                              }}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold"
                            />
                            {itemMatches.length > 0 && (
                              <div className="absolute left-3 right-3 top-12 max-h-44 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-30 divide-y divide-slate-100 dark:divide-slate-800">
                                {itemMatches.map((ci) => (
                                  <button
                                    key={ci._id}
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      const suggestedRate = Number(ci.rate ?? ci.sellingPrice ?? ci.price ?? 0);
                                      const clampedRate = Math.min(suggestedRate, maxRate);
                                      const next = [...formItems];
                                      next[idx] = {
                                        ...next[idx],
                                        title: ci.name || ci.title || '',
                                        description: ci.description || '',
                                        rate: clampedRate > 0 ? String(clampedRate) : next[idx].rate,
                                      };
                                      setFormItems(next);
                                      setActiveItemRow(null);
                                    }}
                                    className="w-full text-left px-3 py-2 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs cursor-pointer flex items-center justify-between"
                                  >
                                    <div>
                                      <div className="font-bold text-slate-900 dark:text-white">{ci.name || ci.title}</div>
                                      {ci.description && <div className="text-[10px] text-slate-500 truncate max-w-xs">{ci.description}</div>}
                                    </div>
                                    {Number(ci.rate ?? ci.sellingPrice ?? ci.price ?? 0) > 0 && (
                                      <span className="font-mono font-semibold text-sky-600">
                                        {Number(ci.rate ?? ci.sellingPrice ?? ci.price ?? 0).toLocaleString()}
                                      </span>
                                    )}
                                  </button>
                                ))}
                              </div>
                            )}
                            <textarea
                              rows={2}
                              placeholder="Item description or details..."
                              value={item.description}
                              onChange={(e) => {
                                const next = [...formItems];
                                next[idx] = { ...next[idx], description: e.target.value };
                                setFormItems(next);
                              }}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) => {
                                const newQty = Math.max(1, Number(e.target.value) || 1);
                                const next = [...formItems];
                                const curRate = Number(next[idx].rate) || 0;
                                const allowedRate = newQty * curRate > maxRowAmount ? maxRowAmount / newQty : curRate;
                                next[idx] = {
                                  ...next[idx],
                                  quantity: newQty,
                                  rate: next[idx].rate === '' ? '' : String(Number(allowedRate.toFixed(2))),
                                };
                                setFormItems(next);
                              }}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-right text-xs"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max={maxRate}
                              placeholder="0.00"
                              value={item.rate}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const num = Number(raw);
                                const nextVal = raw === '' ? '' : Number.isFinite(num) && num > maxRate ? String(Number(maxRate.toFixed(2))) : raw;
                                const next = [...formItems];
                                next[idx] = { ...next[idx], rate: nextVal };
                                setFormItems(next);
                              }}
                              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-right text-xs"
                            />
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-white pt-5">
                            {computeRowAmount(item).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td className="p-3 text-center pt-4">
                            <button
                              type="button"
                              onClick={() => setFormItems(formItems.filter((_, i) => i !== idx))}
                              className="p-1.5 text-slate-400 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFormItems([...formItems, { title: '', description: '', quantity: 1, rate: '' }])}
                      className="px-3.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Item
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormItems([{ title: '', description: '', quantity: 1, rate: '' }])}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Clear
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <span className="text-slate-600 dark:text-slate-400">
                      Deduct:{' '}
                      <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                        {formCurrency} {formItemsTotal.toFixed(2)}
                      </span>
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      Remaining:{' '}
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formCurrency} {Math.max(0, Number(formAmount || 0) - formItemsTotal).toFixed(2)}
                      </span>
                    </span>
                    <div className="px-4 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 font-bold text-slate-900 dark:text-white">
                      Credit Total:{' '}
                      <span className="font-mono text-sky-600 dark:text-sky-400">
                        {formCurrency} {Number(formAmount || 0).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormMode(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {formSaving ? 'Saving...' : 'Save Credit Note'}
                </button>
              </div>
            </form>
          ) : selectedNote ? (
            <div className="flex flex-col lg:flex-row gap-5 items-stretch lg:h-[calc(100vh-105px)]">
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
                        style={{
                          borderLeftWidth: '4px',
                          borderLeftStyle: 'solid',
                          borderLeftColor: isActive ? '#0284c7' : 'transparent',
                        }}
                        className={`p-3.5 transition cursor-pointer ${
                          isActive
                            ? 'bg-sky-100/90 dark:bg-sky-900/50 ring-1 ring-inset ring-sky-300 dark:ring-sky-700 shadow-sm'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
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
                <div className="bg-white dark:bg-slate-950 px-3 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-nowrap items-center justify-between gap-2 overflow-x-auto">
                  <div className="flex items-center gap-2 shrink-0">
                    <h2 className="text-sm font-black font-mono text-slate-900 dark:text-white whitespace-nowrap">
                      {selectedNote.creditNoteNumber}
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                      {selectedNote.status}
                    </span>
                  </div>
                  <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(selectedNote)}
                      className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition whitespace-nowrap"
                    >
                      <Edit className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRefundCreditNote(selectedNote)}
                      disabled={refunding || selectedNote.status === 'REFUNDED' || Number(selectedNote.remainingAmount ?? selectedNote.amount) === 0}
                      className="px-2.5 py-1 border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 rounded-xl text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition disabled:opacity-50 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{refunding && selectedNote.status !== 'REFUNDED' ? 'Refunding...' : 'Refund'}</span>
                    </button>
                    {selectedNote.status === 'REFUNDED' && (
                      <button
                        type="button"
                        onClick={() => handleUndoRefundCreditNote(selectedNote)}
                        disabled={refunding}
                        className="px-2.5 py-1 border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-700 dark:text-amber-300 rounded-xl text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition disabled:opacity-50 whitespace-nowrap"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        <span>{refunding ? 'Undoing...' : 'Undo Refund'}</span>
                      </button>
                    )}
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
                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCreditNote(selectedNote)}
                        className="p-1.5 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 rounded-xl transition cursor-pointer"
                        title="Remove Credit Note"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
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
                      <div className="text-2xl font-bold text-sky-900 font-sans">CREDIT NOTE</div>
                      <div className="text-xs font-mono font-bold text-indigo-600">{selectedNote.creditNoteNumber}</div>
                      {(() => {
                        const inv = getLinkedInvoice(selectedNote);
                        return (
                          <div>
                            <span className="text-slate-500">Order No: </span>
                            <span className="font-bold">{selectedNote.passengerInvoiceNumber || inv?.invoiceNumber || '—'}</span>
                          </div>
                        );
                      })()}
                      <div>
                        <span className="text-slate-500">Credit Note Date: </span>
                        <span className="font-bold">{selectedNote.issueDate}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Refund Date: </span>
                        <span className="font-bold">{selectedNote.refundDate || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Status: </span>
                        <span className="font-bold">{selectedNote.status}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                    <div>
                      <div className="text-slate-500 uppercase text-[10px] font-bold">Bill To</div>
                      {(() => {
                        const c = getCustomerDetails(selectedNote.customerId, selectedNote.passengerInvoiceId || selectedNote.invoiceId);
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
                      <div className="text-slate-500 uppercase text-[10px] font-bold">Payment Method</div>
                      <div className="font-semibold text-slate-900 mt-1">{selectedNote.paymentMethod || 'Bank Transfer'}</div>
                    </div>
                  </div>

                  {Array.isArray(selectedNote.items) && selectedNote.items.length > 0 && (
                    <div className="border-t border-slate-200 pt-4 space-y-1.5 text-xs">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Item Details</div>
                      {selectedNote.items.map((it: any, idx: number) => (
                        <div key={idx} className="flex justify-between text-slate-700 py-1 border-b border-slate-100">
                          <div>
                            <div className="font-semibold text-slate-900">{it.title || it.description || 'Item'}</div>
                            {it.description && it.description !== it.title && (
                              <div className="text-[11px] text-slate-500">{it.description}</div>
                            )}
                          </div>
                          <span className="font-mono font-semibold">
                            {selectedNote.currency} {Number(it.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="border-t border-slate-200 pt-4 flex justify-end">
                    <div className="w-full max-w-xs space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Credit Amount</span>
                        <span className="font-mono font-bold">
                          {selectedNote.currency} {Number(selectedNote.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      {Number(selectedNote.usedAmount || 0) > 0 && (
                        <div className="flex justify-between text-rose-600">
                          <span>Deduct</span>
                          <span className="font-mono font-semibold">
                            (-) {selectedNote.currency} {Number(selectedNote.usedAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      )}
                      {Number(selectedNote.refundedAmount || (selectedNote.status === 'REFUNDED' ? Math.max(0, Number(selectedNote.amount || 0) - Number(selectedNote.usedAmount || 0)) : 0)) > 0 && (
                        <div className="flex justify-between text-emerald-600">
                          <span>Refunded</span>
                          <span className="font-mono font-semibold">
                            {selectedNote.currency} {Number(selectedNote.refundedAmount || Math.max(0, Number(selectedNote.amount || 0) - Number(selectedNote.usedAmount || 0))).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between p-2.5 bg-slate-100 rounded-lg font-bold">
                        <span>Remaining Balance</span>
                        <span className="font-mono">
                          {selectedNote.currency} {Number(selectedNote.remainingAmount ?? selectedNote.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {selectedNote.note && (
                    <div className="border-t border-slate-200 pt-4 text-xs">
                      <div className="text-slate-500 uppercase text-[10px] font-bold">Note</div>
                      <div className="text-slate-800 mt-1 whitespace-pre-wrap">{selectedNote.note}</div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
              <div className="glass-card rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-4 w-10" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={filteredCreditNotes.length > 0 && selectedIds.length === filteredCreditNotes.length}
                          onChange={(e) =>
                            setSelectedIds(e.target.checked ? filteredCreditNotes.map((cn) => cn._id) : [])
                          }
                          className="rounded border-slate-300 cursor-pointer"
                        />
                      </th>
                      <th className="p-4">Date</th>
                      <th className="p-4">CN No</th>
                      <th className="p-4">Order No</th>
                      <th className="p-4">Customer Name</th>
                      <th className="p-4 text-right">Total Amount</th>
                      <th className="p-4 text-right">Due Balance</th>
                      <th className="p-4 text-center">Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                    {loading ? (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-slate-400">Loading credit notes...</td>
                      </tr>
                    ) : filteredCreditNotes.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="p-8 text-center text-slate-400 italic">No credit notes issued.</td>
                      </tr>
                    ) : (
                      filteredCreditNotes.map((cn) => {
                        const linkedInv = getLinkedInvoice(cn);
                        const orderNo = cn.passengerInvoiceNumber || linkedInv?.invoiceNumber || cn.reason || '—';
                        const isChecked = selectedIds.includes(cn._id);
                        return (
                          <tr
                            key={cn._id}
                            onClick={() => setSelectedNote(cn)}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                          >
                            <td className="p-4" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) =>
                                  setSelectedIds((prev) =>
                                    e.target.checked ? [...prev, cn._id] : prev.filter((id) => id !== cn._id)
                                  )
                                }
                                className="rounded border-slate-300 cursor-pointer"
                              />
                            </td>
                            <td className="p-4 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">{cn.issueDate}</td>
                            <td className="p-4 font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">{cn.creditNoteNumber}</td>
                            <td className="p-4 font-mono text-slate-700 dark:text-slate-200 whitespace-nowrap">{orderNo}</td>
                            <td className="p-4">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">{getCustomerName(cn.customerId)}</div>
                            </td>
                            <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {cn.currency} {Number(cn.amount).toLocaleString()}
                            </td>
                            <td className="p-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                              {cn.currency} {Number(cn.remainingAmount ?? cn.amount).toLocaleString()}
                            </td>
                            <td className="p-4 text-center">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                                cn.status === 'DRAFT'
                                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                  : cn.status === 'REFUNDED'
                                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400'
                              }`}>
                                {cn.status || 'DRAFT'}
                              </span>
                            </td>
                            <td className="p-4 text-right" onClick={(e) => e.stopPropagation()}>
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCreditNote(cn)}
                                  className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                                  title="Delete Credit Note"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
          )}
        </main>
      </div>
    </div>
  );
}
