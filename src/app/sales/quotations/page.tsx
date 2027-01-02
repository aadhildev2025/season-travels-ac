'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi, getCachedData, hasCachedApiData, withBasePath } from '@/lib/client-api';
import { generateQuotationPDF, extractPNR } from '@/lib/pdf-generator';
import { createZipBlob, triggerBlobDownload } from '@/lib/zip-export';
import { getAirlineLogoUrl, getCompanyInvoicePrefix } from '@/lib/countries';
import InlineCustomerSummary from '@/components/InlineCustomerSummary';
import {
  FileText,
  Plus,
  Download,
  CheckCircle,
  X,
  Search,
  Send,
  Eye,
  CheckCircle2,
  Plane,
  Luggage,
  Edit3,
  Trash2,
  Share2,
  Paperclip,
  Mail,
} from 'lucide-react';

function QuotationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedCompany, selectedFY, itemLogosMap } = useApp();

  const getQuotationsUrl = () => {
    if (!selectedCompany?._id) return '';
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    return `/api/quotations?companyId=${selectedCompany._id}${fyQuery}`;
  };

  const [quotations, setQuotations] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      const cached = getCachedData(`/api/quotations?companyId=${selectedCompany._id}${fyQuery}`);
      if (Array.isArray(cached)) return cached;
      if (Array.isArray(cached?.quotations)) return cached.quotations;
      return [];
    }
    return [];
  });

  const [customers, setCustomers] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached = getCachedData(`/api/customers?companyId=${selectedCompany._id}&limit=200`);
      return cached?.customers || [];
    }
    return [];
  });
  const [invoicesList, setInvoicesList] = useState<any[]>([]);

  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/quotations?companyId=${selectedCompany._id}${fyQuery}`);
    }
    return true;
  });

  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedQuote, setSelectedQuote] = useState<any | null>(null);
  const handleSelectQuote = (q: any) => {
    setSelectedQuote(q);
    if (
      q?._id &&
      selectedCompany?._id &&
      Array.isArray(q.items) &&
      q.items.some((it: any) => !it.imageUrl && !it.logoUrl)
    ) {
      fetchApi(`/api/quotations?companyId=${selectedCompany._id}&id=${q._id}`, { cache: 'no-store' }).then((res) => {
        if (res.success && res.data) {
          setSelectedQuote((prev: any) => (prev?._id === q._id ? { ...prev, ...res.data } : prev));
        }
      });
    }
  };
  const [customerViewMode, setCustomerViewMode] = useState(false);
  useEffect(() => {
    setCustomerViewMode(false);
  }, [selectedQuote?._id]);
  const [selectedQuoteIds, setSelectedQuoteIds] = useState<string[]>([]);

  useEffect(() => {
    const onNavReset = (e: any) => {
      if (!e?.detail || e.detail === '/sales/quotations') {
        setSelectedQuote(null);
      }
    };
    window.addEventListener('sidebar-nav-reset', onNavReset);
    return () => window.removeEventListener('sidebar-nav-reset', onNavReset);
  }, []);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [topNotification, setTopNotification] = useState<string | null>(null);
  const [invoiceNumInput, setInvoiceNumInput] = useState('');
  const [convertModalQuote, setConvertModalQuote] = useState<any | null>(null);

  // Check query params for notification when redirected after saving
  useEffect(() => {
    const saved = searchParams?.get('saved');
    if (saved === 'draft') {
      setTopNotification('✓ Quotation saved as Draft successfully');
      const timer = setTimeout(() => setTopNotification(null), 4000);
      return () => clearTimeout(timer);
    } else if (saved === 'sent') {
      setTopNotification('✓ Quotation saved and marked as Sent');
      const timer = setTimeout(() => setTopNotification(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [searchParams]);

  const loadQuotations = async () => {
    const url = getQuotationsUrl();
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      const data = Array.isArray(res.data)
        ? res.data
        : (Array.isArray(res.data?.quotations) ? res.data.quotations : []);
      setQuotations(data);
      setSelectedQuote((prev: any) => {
        if (!prev?._id) return prev;
        const fresh = data.find((q: any) => q._id === prev._id);
        return fresh ? { ...prev, ...fresh, items: prev.items || fresh.items } : prev;
      });
    }
    setLoading(false);
  };

  const loadCustomers = async () => {
    if (!selectedCompany?._id) return;
    const [custRes, invRes] = await Promise.all([
      fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=200`),
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}`),
    ]);
    if (custRes.success) setCustomers(custRes.data?.customers || []);
    if (invRes.success) setInvoicesList(Array.isArray(invRes.data) ? invRes.data : []);
  };

  useEffect(() => {
    setSelectedQuote(null);
    setCustomerViewMode(false);
  }, [selectedCompany?._id]);

  useEffect(() => {
    loadQuotations();
    loadCustomers();
  }, [selectedCompany, selectedFY]);

  // Mark as Sent Action
  const handleMarkAsSent = async (id: string) => {
    const target = quotations.find((q) => q._id === id);
    if (target && (target.status === 'INVOICED' || target.status === 'CONVERTED' || target.convertedInvoiceId)) {
      return;
    }
    setUpdatingStatusId(id);
    const res = await fetchApi('/api/quotations', {
      method: 'PATCH',
      body: JSON.stringify({ id, status: 'SENT' }),
    });

    if (res.success) {
      setQuotations((prev) =>
        prev.map((q) => (q._id === id ? { ...q, status: 'SENT' } : q))
      );
      if (selectedQuote && selectedQuote._id === id) {
        setSelectedQuote({ ...selectedQuote, status: 'SENT' });
      }
      setTopNotification('✓ Quotation marked as Sent');
      setTimeout(() => setTopNotification(null), 3500);
    } else {
      alert(res.error || 'Failed to update quotation status.');
    }
    setUpdatingStatusId(null);
  };

  // Delete Quotation
  const handleDeleteQuotation = async (id: string) => {
    if (!confirm('Are you sure you want to delete this quotation?')) return;
    const res = await fetchApi(`/api/quotations?id=${id}`, { method: 'DELETE' });
    if (res.success) {
      setSelectedQuote(null);
      loadQuotations();
      setTopNotification('✓ Quotation deleted successfully');
      setTimeout(() => setTopNotification(null), 3500);
    } else {
      alert(res.error || 'Failed to delete quotation');
    }
  };

  // Convert to Invoice using active branch's country prefix
  const handleConvert = async (quotationId: string, customNumber?: string) => {
    setConvertingId(quotationId);
    const invoiceNumber = (customNumber || '').trim();

    const res = await fetchApi(`/api/quotations/${quotationId}/convert`, {
      method: 'POST',
      body: JSON.stringify({ invoiceNumber, targetCompanyId: selectedCompany?._id }),
    });

    if (res.success) {
      const createdInv = res.data;
      if (createdInv?._id) {
        setInvoicesList((prev) => [createdInv, ...prev.filter((inv) => inv._id !== createdInv._id)]);
      }
      setQuotations((prev) =>
        prev.map((q) =>
          q._id === quotationId
            ? {
                ...q,
                status: 'INVOICED',
                convertedInvoiceId: createdInv?._id,
                convertedInvoiceNumber: createdInv?.invoiceNumber || invoiceNumber,
              }
            : q
        )
      );
      loadQuotations();
      if (selectedQuote && selectedQuote._id === quotationId) {
        setSelectedQuote({
          ...selectedQuote,
          status: 'INVOICED',
          convertedInvoiceId: createdInv?._id,
          convertedInvoiceNumber: createdInv?.invoiceNumber || invoiceNumber,
        });
      }
      setTopNotification(`✓ Quotation converted to Invoice ${createdInv?.invoiceNumber || invoiceNumber}`);
      setTimeout(() => setTopNotification(null), 3500);
      setInvoiceNumInput('');
      setConvertModalQuote(null);
    } else {
      alert(`Conversion error: ${res.error}`);
    }
    setConvertingId(null);
  };

  const [sendingEmail, setSendingEmail] = useState(false);

  const handleSendQuotationEmail = async (q: any) => {
    const cust = customers.find(
      (c) =>
        c.customerId === q.customerId ||
        c._id === q.customerId ||
        (q.customerName && (c.displayName === q.customerName || c.fullName === q.customerName))
    );
    const isValid = (e?: string) => Boolean(e && e.includes('@') && e !== 'customer@season.local');
    const defaultEmail = isValid(cust?.email) ? cust.email : isValid(q.customerEmail) ? q.customerEmail : '';
    const recipient = window.prompt(
      `Enter recipient email for Quotation ${q.quotationNumber}:`,
      defaultEmail
    );
    if (!recipient || !recipient.trim()) return;
    setSendingEmail(true);
    const res = await fetchApi('/api/quotations/send-email', {
      method: 'POST',
      body: JSON.stringify({
        quotationId: q._id,
        companyId: selectedCompany?._id,
        email: recipient.trim(),
      }),
    });
    setSendingEmail(false);
    if (res.success) {
      setTopNotification(`✓ Quotation ${q.quotationNumber} emailed to ${recipient.trim()}`);
      setTimeout(() => setTopNotification(null), 3500);
    } else {
      alert(res.error || 'Failed to send quotation email');
    }
  };

  const handleShareQuotation = (q: any) => {
    if (typeof window !== 'undefined') {
      const shareUrl = `${window.location.origin}${withBasePath(`/sales/quotations?id=${q._id}`)}`;
      navigator.clipboard.writeText(shareUrl);
      setTopNotification(`✓ Link to Quotation ${q.quotationNumber} copied to clipboard!`);
      setTimeout(() => setTopNotification(null), 3500);
    }
  };

  // Download PDF
  const handleDownloadPDF = async (quotation: any) => {
    if (!selectedCompany) return;
    const targetCompanyId = quotation.companyId || selectedCompany._id;
    let freshCompany: any =
      selectedCompany._id === targetCompanyId ? selectedCompany : null;

    const needsHydration =
      quotation?._id && (!Array.isArray(quotation.items) || quotation.items.length === 0);

    if (needsHydration || !freshCompany) {
      const [qRes, compRes] = await Promise.all([
        needsHydration ? fetchApi(`/api/quotations?companyId=${targetCompanyId}&id=${quotation._id}`).catch(() => null) : Promise.resolve(null),
        !freshCompany && targetCompanyId ? fetchApi(`/api/companies?id=${targetCompanyId}`).catch(() => null) : Promise.resolve(null),
      ]);
      if (qRes?.success && qRes.data) {
        quotation = { ...quotation, ...qRes.data };
      }
      if (compRes?.success && compRes.data) {
        freshCompany = Array.isArray(compRes.data)
          ? compRes.data.find((c: any) => c._id === targetCompanyId) || compRes.data[0]
          : compRes.data;
      }
    }

    if (Array.isArray(quotation.items) && itemLogosMap) {
      quotation = {
        ...quotation,
        items: quotation.items.map((it: any) => {
          if (it.imageUrl || it.logoUrl) return it;
          const nameKey = String(it.airlineName || it.itemName || '').trim().toUpperCase();
          const codeKey = String(it.airlineCode || (nameKey.split(/\s+/)[0] || '')).trim().toUpperCase();
          const mappedLogo = itemLogosMap[nameKey] || itemLogosMap[codeKey];
          return mappedLogo ? { ...it, imageUrl: mappedLogo } : it;
        }),
      };
    }

    const cust = customers.find(
      (c) => c.customerId === quotation.customerId || c._id === quotation.customerId
    ) || {
      fullName: quotation.customerName || quotation.customerId,
      email: quotation.customerEmail,
      mobile: quotation.customerMobile,
    };
    const doc = await generateQuotationPDF(quotation, freshCompany || selectedCompany, cust);
    doc.save(`${quotation.quotationNumber}.pdf`);
  };

  // Search filter
  const quoteList = Array.isArray(quotations) ? quotations : [];
  const filteredQuotations = quoteList.filter((q) => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      q.quotationNumber?.toLowerCase().includes(s) ||
      q.referenceNumber?.toLowerCase().includes(s) ||
      q.customerName?.toLowerCase().includes(s) ||
      q.customerEmail?.toLowerCase().includes(s) ||
      q.customerId?.toLowerCase().includes(s) ||
      q.subject?.toLowerCase().includes(s)
    );
  });

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        {/* Top Notification Slide-down Popup */}
        {topNotification && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 animate-in fade-in slide-in-from-top-4">
            <div className="flex items-center space-x-2 px-5 py-3 bg-emerald-600 text-white font-semibold text-xs rounded-2xl shadow-xl shadow-emerald-600/30 border border-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>{topNotification}</span>
            </div>
          </div>
        )}

        <main className={`${'p-4 sm:p-5 space-y-3'} flex-1 overflow-y-auto [scrollbar-gutter:stable]`}>
          {/* Header & Add Quote Button */}
          {!selectedQuote && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <FileText className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Quotes Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center space-x-1.5 flex-wrap">
                <CountryFlag country={selectedCompany?.country} code={selectedCompany?.code} size="sm" />
                <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedCompany?.name}</span>
              </p>
            </div>

            <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto shrink-0">
              {selectedQuoteIds.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={async () => {
                      const selected = filteredQuotations.filter((q) => selectedQuoteIds.includes(q._id));
                      if (selected.length === 0 || !selectedCompany) return;
                      setBulkBusy(true);
                      try {
                        for (const q of selected) {
                          const cust = customers.find((c) => c.customerId === q.customerId || c._id === q.customerId);
                          const doc = await generateQuotationPDF(q, selectedCompany, cust || { displayName: q.customerName || q.customerId });
                          doc.save(`${q.quotationNumber || 'Quotation'}.pdf`);
                        }
                      } finally {
                        setBulkBusy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>{bulkBusy ? 'Preparing...' : `Download 1 PDF (${selectedQuoteIds.length})`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={async () => {
                      const selected = filteredQuotations.filter((q) => selectedQuoteIds.includes(q._id));
                      if (selected.length === 0 || !selectedCompany) return;
                      setBulkBusy(true);
                      try {
                        const entries: { name: string; data: Uint8Array }[] = [];
                        for (const q of selected) {
                          const cust = customers.find((c) => c.customerId === q.customerId || c._id === q.customerId);
                          const doc = await generateQuotationPDF(
                            q,
                            selectedCompany,
                            cust || { displayName: q.customerName || q.customerId }
                          );
                          entries.push({
                            name: `${q.quotationNumber || q._id}.pdf`,
                            data: new Uint8Array(doc.output('arraybuffer')),
                          });
                        }
                        const zipBlob = createZipBlob(entries);
                        triggerBlobDownload(zipBlob, `Quotations-${new Date().toISOString().split('T')[0]}.zip`);
                      } finally {
                        setBulkBusy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>{bulkBusy ? 'Preparing...' : `Download ZIP (${selectedQuoteIds.length})`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={async () => {
                      if (!confirm(`Delete ${selectedQuoteIds.length} selected quotation(s)?`)) return;
                      setBulkBusy(true);
                      try {
                        await Promise.all(selectedQuoteIds.map((id) => fetchApi(`/api/quotations?id=${id}`, { method: 'DELETE' })));
                        setSelectedQuoteIds([]);
                        await loadQuotations();
                      } finally {
                        setBulkBusy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete ({selectedQuoteIds.length})</span>
                  </button>
                </>
              )}
              <Link
                href="/sales/quotations/new"
                className="px-2.5 py-1.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-[11px] rounded-lg flex items-center space-x-1 shadow-sm shadow-sky-500/20 transition cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>Add Quote</span>
              </Link>
            </div>
          </div>
          )}

          {/* Search Filter */}
          {!selectedQuote && (
          <div className="glass-panel p-3 rounded-xl flex items-center space-x-3">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search by Date, Quote #, Reference #, Customer Name, Subject..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            </div>
          </div>
          )}

          {/* View Mode: Split Master-Detail View when a quote is selected, or Full Table View */}
          {selectedQuote ? (
            <div className="flex flex-col lg:flex-row gap-5 items-stretch lg:h-[calc(100vh-110px)]">
              {/* Left Column: All Quotes List (Zoho Master View) */}
              <div className="w-full lg:w-60 xl:w-64 glass-card rounded-2xl overflow-hidden shrink-0 flex flex-col max-h-[380px] lg:max-h-none lg:h-full shadow-sm border border-slate-200 dark:border-slate-800">
                <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950/70 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">All Quotes</span>
                    <span className="text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 px-2 py-0.5 rounded-full border border-sky-500/20">
                      {filteredQuotations.length}
                    </span>
                  </div>
                  <button
                    onClick={() => setSelectedQuote(null)}
                    className="text-xs text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    <span>Table View</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 flex-1">
                  {filteredQuotations.map((q) => {
                    const isActive = selectedQuote._id === q._id;
                    const cust = customers.find((c) => c.customerId === q.customerId || c._id === q.customerId);
                    const custName = cust?.displayName || cust?.fullName || q.customerName || q.customerId || 'Customer';

                    return (
                      <div
                        key={q._id}
                        onClick={() => handleSelectQuote(q)}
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
                          <span className="font-bold text-xs text-slate-900 dark:text-white truncate max-w-[190px]">
                            {custName}
                          </span>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-white shrink-0 ml-2">
                            {q.currency} {Number(q.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          <span className="font-bold text-sky-600 dark:text-sky-400">{q.quotationNumber}</span>
                          <span>•</span>
                          <span>{q.quotationDate}</span>
                          {(() => {
                            const qPnr = extractPNR(q);
                            return qPnr !== '-' ? (
                              <>
                                <span>•</span>
                                <span className="font-mono font-bold">{qPnr}</span>
                              </>
                            ) : null;
                          })()}
                        </div>
                        <div className="flex items-center justify-between mt-2 pt-1">
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                              q.status === 'INVOICED' || q.status === 'CONVERTED'
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800'
                                : q.status === 'SENT'
                                ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 border border-sky-300 dark:border-sky-800'
                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800'
                            }`}
                          >
                            {q.status === 'CONVERTED' ? 'INVOICED' : q.status}
                          </span>
                          <Paperclip className="w-3.5 h-3.5 text-slate-400 opacity-60" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Zoho-Style Quotation Preview & Actions Panel */}
              <div className="flex-1 min-w-0 flex flex-col gap-4 lg:h-full">
                {/* Top Action Bar (Fixed Single-Line Compact Alignment) */}
                <div className="shrink-0 bg-white dark:bg-slate-950 px-3 py-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <h2 className="text-sm font-black font-mono text-slate-900 dark:text-white whitespace-nowrap">
                      {selectedQuote.quotationNumber}
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${
                        selectedQuote.status === 'INVOICED' || selectedQuote.status === 'CONVERTED'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-700'
                          : selectedQuote.status === 'SENT'
                          ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400'
                          : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {selectedQuote.status === 'CONVERTED' ? 'INVOICED' : selectedQuote.status}
                    </span>
                  </div>

                  {/* Actions Right Buttons */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => router.push(`/sales/quotations/new?id=${selectedQuote._id}`)}
                      className="px-2 py-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px] rounded-lg flex items-center space-x-1 transition cursor-pointer whitespace-nowrap"
                    >
                      <Edit3 className="w-3 h-3 text-sky-500" />
                      <span>Edit</span>
                    </button>

                    {selectedQuote.status !== 'INVOICED' && selectedQuote.status !== 'CONVERTED' ? (
                      <button
                        type="button"
                        disabled={convertingId === selectedQuote._id}
                        onClick={() => handleConvert(selectedQuote._id)}
                        className="px-2 py-1 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-[11px] rounded-lg shadow-sm transition cursor-pointer flex items-center space-x-1 disabled:opacity-50 whitespace-nowrap"
                      >
                        <span>{convertingId === selectedQuote._id ? 'Converting...' : 'Convert'}</span>
                      </button>
                    ) : (
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-bold flex items-center space-x-1 px-2 py-1 bg-emerald-100 dark:bg-emerald-950/40 rounded-lg border border-emerald-300 dark:border-emerald-800 whitespace-nowrap">
                        <CheckCircle className="w-3 h-3 text-emerald-600" />
                        <span>Invoiced</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleSendQuotationEmail(selectedQuote)}
                      disabled={sendingEmail}
                      className="px-2 py-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px] rounded-lg flex items-center space-x-1 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      title="Send Quote by Email"
                    >
                      <Mail className="w-3 h-3 text-sky-500" />
                      <span>{sendingEmail ? 'Sending...' : 'Email'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadPDF(selectedQuote)}
                      className="px-2 py-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px] rounded-lg flex items-center space-x-1 transition cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                      <span>PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteQuotation(selectedQuote._id)}
                      className="p-1.5 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 rounded-xl transition cursor-pointer"
                      title="Delete Quotation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedQuote(null)}
                      className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl transition cursor-pointer"
                      title="Close Preview"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Independent Scrollable Document & Summary Area */}
                <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                {customerViewMode ? (() => {
                  const cust = customers.find(
                    (c) =>
                      c.customerId === selectedQuote.customerId ||
                      c._id === selectedQuote.customerId ||
                      (selectedQuote.customerName &&
                        (c.displayName === selectedQuote.customerName || c.fullName === selectedQuote.customerName))
                  );
                  const custName = cust?.displayName || cust?.fullName || selectedQuote.customerName || 'Customer';
                  const custEmail = cust?.email || selectedQuote.customerEmail;
                  const custPhone = cust?.mobile || cust?.phone || selectedQuote.customerMobile;
                  return (
                    <InlineCustomerSummary
                      companyId={selectedCompany?._id || ''}
                      customerId={selectedQuote.customerId}
                      customerName={custName}
                      customerEmail={custEmail}
                      customerPhone={custPhone}
                      currency={selectedQuote.currency}
                      customerRecord={cust}
                      onBack={() => setCustomerViewMode(false)}
                      onCustomerUpdated={(updated) => {
                        const nextName = updated.displayName || updated.fullName;
                        setCustomers((prev) =>
                          prev.some((c) => c._id === updated._id)
                            ? prev.map((c) => (c._id === updated._id ? updated : c))
                            : [...prev, updated]
                        );
                        setQuotations((prev) =>
                          prev.map((q) =>
                            q.customerId === updated.customerId || q._id === selectedQuote._id
                              ? {
                                  ...q,
                                  customerName: nextName || q.customerName,
                                  customerEmail: updated.email ?? q.customerEmail,
                                  customerMobile: updated.mobile ?? q.customerMobile,
                                }
                              : q
                          )
                        );
                        setSelectedQuote((prev: any) =>
                          prev
                            ? {
                                ...prev,
                                customerName: nextName || prev.customerName,
                                customerEmail: updated.email ?? prev.customerEmail,
                                customerMobile: updated.mobile ?? prev.customerMobile,
                              }
                            : prev
                        );
                      }}
                    />
                  );
                })() : (
                <>

                {/* Full White Document Paper (Reference Image Layout) */}
                <div className="relative bg-white text-slate-900 rounded-2xl shadow-lg border border-slate-200 p-8 sm:p-12 max-w-4xl mx-auto overflow-hidden font-sans">
                  {/* Diagonal Ribbon if Invoiced */}
                  {(selectedQuote.status === 'INVOICED' || selectedQuote.status === 'CONVERTED') && (
                    <div className="absolute top-0 left-0 w-36 h-36 overflow-hidden pointer-events-none z-10">
                      <div className="bg-emerald-500 text-white font-bold text-xs uppercase tracking-widest py-1.5 text-center transform -rotate-45 -translate-x-10 translate-y-7 shadow-md w-48">
                        Invoiced
                      </div>
                    </div>
                  )}

                  {/* Diagonal Ribbon if Draft */}
                  {selectedQuote.status === 'DRAFT' && (
                    <div className="absolute top-0 left-0 w-36 h-36 overflow-hidden pointer-events-none z-10">
                      <div className="bg-slate-400 text-white font-bold text-xs uppercase tracking-widest py-1.5 text-center transform -rotate-45 -translate-x-10 translate-y-7 shadow-md w-48">
                        Draft
                      </div>
                    </div>
                  )}

                  {/* Document Header */}
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b border-slate-200 pb-8">
                    {/* Company Address Block */}
                    <div className="text-xs text-slate-600 space-y-1 max-w-md">
                      <div className="font-bold text-slate-900 text-sm">Season Travels</div>
                      <div>Sweden, Denmark, Italy, UAE and Sri Lanka</div>
                      <div>Njalsgade 21F, 2 Copenhagen S 2300</div>
                      <div className="font-mono">eu@seasontravels.com</div>
                      <div className="font-mono">+46 737887845 &nbsp; +39 0599127871</div>
                    </div>

                    {/* Quotation No & Total Amount Header */}
                    <div className="text-right space-y-2 shrink-0">
                      <div className="font-mono font-black text-slate-900 text-sm">
                        QUOTE : {selectedQuote.quotationNumber}
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block uppercase font-bold tracking-wider">Total Quoted</span>
                        <span className="text-lg font-black font-mono text-sky-600">
                          {selectedQuote.currency} {Number(selectedQuote.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bill To & Meta Section */}
                  {(() => {
                    const cust = customers.find((c) => c.customerId === selectedQuote.customerId || c._id === selectedQuote.customerId);
                    const custName = cust?.displayName || cust?.fullName || selectedQuote.customerName || selectedQuote.customerId || 'Customer';
                    const custEmail = cust?.email || selectedQuote.customerEmail;
                    const custPhone = cust?.mobile || cust?.phone || selectedQuote.customerMobile;
                    const bookingRef = extractPNR(selectedQuote);
                    const salesPerson = selectedQuote.salesperson || 'Sheron';
                    const subject = selectedQuote.subject;

                    return (
                      <div className="py-6 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                        {/* Left: Bill To */}
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Quotation For</span>
                          <button
                            type="button"
                            onClick={() => setCustomerViewMode(true)}
                            className="font-bold text-sky-600 hover:underline text-sm text-left cursor-pointer"
                            title="View Customer Summary"
                          >
                            {custName}
                          </button>
                          {custEmail && <div className="text-slate-600 font-mono">{custEmail}</div>}
                          {custPhone && <div className="text-slate-600 font-mono">{custPhone}</div>}

                          {subject && (
                            <div className="pt-3">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">SUBJECT :</span>
                              <span className="font-bold text-slate-800 text-xs">{subject}</span>
                            </div>
                          )}
                        </div>

                        {/* Right: Date, Expire Date, Booking Ref, Sales Person, Fare Validity */}
                        <div className="grid grid-cols-[auto_auto] gap-x-4 gap-y-2 text-xs font-mono justify-start sm:justify-end">
                          <span className="text-slate-500 text-right">DATE :</span>
                          <span className="font-bold text-slate-900 text-left">{selectedQuote.quotationDate}</span>
                          <span className="text-slate-500 text-right">EXPIRE DATE :</span>
                          <span className="font-bold text-slate-900 text-left">{selectedQuote.validUntil || '-'}</span>
                          <span className="text-slate-500 text-right">BOOKING RF. :</span>
                          <span className="font-bold text-slate-900 text-left">{bookingRef}</span>
                          <span className="text-slate-500 text-right">SALES PERSON :</span>
                          <span className="font-bold text-slate-900 text-left">{salesPerson}</span>
                          <span className="text-slate-500 text-right">FARE VALIDITY :</span>
                          <span className="font-bold text-slate-900 text-left">
                            {selectedQuote.expiryHours === 0
                              ? 'Immediate Ticketing'
                              : selectedQuote.expiryHours
                              ? `${selectedQuote.expiryHours} Hours`
                              : selectedQuote.validUntil || '-'}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Items Table */}
                  <div className="py-6 border-b border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-800 text-white uppercase text-[10px] tracking-wider">
                          <th className="p-3 rounded-l-lg">Flight / Service Details</th>
                          <th className="p-3 text-right">Quantity</th>
                          <th className="p-3 text-right">Rate</th>
                          <th className="p-3 text-right rounded-r-lg">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(() => {
                          const getItemCode = (it: any) => {
                            const nameKey = String(it.airlineName || it.itemName || '').trim().toUpperCase();
                            const firstTok = (nameKey.split(/[\s\-_/]+/)[0] || '').trim().toUpperCase();
                            return String(it.airlineCode || (it.flightNumber ? it.flightNumber.slice(0, 2) : '') || (/^[A-Z0-9]{2}$/.test(firstTok) ? firstTok : '')).trim().toUpperCase();
                          };
                          const getItemLogo = (it: any) => {
                            const direct = it.imageUrl || it.logoUrl;
                            if (direct) return direct;
                            const nameKey = String(it.airlineName || it.itemName || '').trim().toUpperCase();
                            const codeKey = getItemCode(it);
                            return itemLogosMap[nameKey] || itemLogosMap[codeKey] || (codeKey ? getAirlineLogoUrl(codeKey) : '');
                          };
                          const anyHasLogo = (selectedQuote.items || []).some((x: any) => Boolean(getItemLogo(x)));
                          return (selectedQuote.items || []).map((it: any, i: number) => {
                            const airlineCode = it.airlineCode || (it.flightNumber ? it.flightNumber.slice(0, 2) : '');
                            const logoSrc = getItemLogo(it);

                            return (
                              <tr key={i} className="hover:bg-slate-50/50">
                                <td className="p-3.5 space-y-1.5 align-top">
                                  <div className="flex items-start space-x-3">
                                    {anyHasLogo && (
                                      <div className="w-10 h-7 flex items-center justify-center shrink-0">
                                        {logoSrc ? (
                                          <img
                                            src={logoSrc}
                                            alt={it.airlineName || 'Logo'}
                                            className="max-w-full max-h-full object-contain"
                                            onError={(e) => {
                                              const imgEl = e.currentTarget;
                                              const codeKey = getItemCode(it);
                                              const fallback = codeKey ? getAirlineLogoUrl(codeKey) : '';
                                              if (fallback && imgEl.src !== fallback && !imgEl.dataset.retried) {
                                                imgEl.dataset.retried = '1';
                                                imgEl.src = fallback;
                                                return;
                                              }
                                              imgEl.style.display = 'none';
                                            }}
                                          />
                                        ) : null}
                                      </div>
                                    )}
                                    <div className="flex-1 min-w-0 space-y-1.5">
                                      <div className="flex items-center space-x-2">
                                        <span className="font-bold text-slate-900 text-[11px]">
                                          {it.airlineName || it.itemName || 'Item'} {airlineCode ? `(${airlineCode})` : ''}
                                        </span>
                                        {it.flightNumber && (
                                          <span className="font-mono text-sky-600 font-bold text-[11px]">
                                            {it.flightNumber}
                                          </span>
                                        )}
                                      </div>

                                      {it.description && (
                                        <div className="bg-slate-50 p-2 rounded-lg font-mono text-[11px] text-slate-700 whitespace-pre-line leading-relaxed">
                                          {it.description}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="p-3.5 text-right font-mono text-slate-700 align-top">{it.quantity || 1}</td>
                                <td className="p-3.5 text-right font-mono text-slate-700 align-top">
                                  {Number(it.rate || it.baseFare || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </td>
                                <td className="p-3.5 text-right font-mono font-bold text-slate-900 align-top">
                                  {Number(it.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </td>
                              </tr>
                            );
                          });
                        })()}
                      </tbody>
                    </table>
                  </div>

                  {/* Financial Totals */}
                  <div className="py-6 flex flex-col sm:flex-row justify-end items-start gap-6 border-b border-slate-200 text-xs">
                    <div className="w-full sm:w-64 space-y-2 text-right">
                      <div className="flex justify-between items-start text-slate-600">
                        <div className="text-left">
                          <div>Sub Total</div>
                          <div className="text-[10px] text-slate-400">(Tax Inclusive)</div>
                        </div>
                        <span className="font-mono font-bold text-slate-900">
                          {selectedQuote.currency} {Number(selectedQuote.subtotal || selectedQuote.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      <div className="flex justify-between items-center p-2.5 rounded-lg bg-sky-50 border border-sky-200">
                        <span className="font-bold text-slate-900">
                          {selectedQuote.hideTotalOnPdf ? 'Quoted Currency' : 'Total Quoted'}
                        </span>
                        <span className="font-mono font-black text-sky-600 text-sm">
                          {selectedQuote.hideTotalOnPdf
                            ? selectedQuote.currency
                            : `${selectedQuote.currency} ${Number(selectedQuote.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Footer Terms */}
                  <div className="pt-6 text-[10px] text-slate-500 space-y-2">
                    <div className="font-bold uppercase tracking-wider text-slate-700">Terms & Conditions:</div>
                    <ul className="list-disc pl-4 space-y-0.5 leading-relaxed">
                      <li>The current schedule can be canceled without prior notice from the airline.</li>
                      <li>The current air ticket itinerary date changes, penalties apply.</li>
                      <li>Non-refundable air fares for all tickets.</li>
                    </ul>
                    <div className="pt-4 border-t border-slate-200 text-center font-mono font-bold text-slate-600 text-xs">
                      WWW.SEASONTRAVELS.COM
                    </div>
                  </div>
                </div>
                </>
                )}
                </div>
              </div>
            </div>
          ) : (
            /* Full Table View when no single quote is active */
            <div className="glass-card rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-4 w-10" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={filteredQuotations.length > 0 && filteredQuotations.every((q) => selectedQuoteIds.includes(q._id))}
                          onChange={(e) =>
                            setSelectedQuoteIds(e.target.checked ? filteredQuotations.map((q) => q._id) : [])
                          }
                          className="rounded border-slate-300 cursor-pointer"
                        />
                      </th>
                      <th className="p-4">Date</th>
                      <th className="p-4">Quote Number</th>
                      <th className="p-4">Invoice #</th>
                      <th className="p-4">Customer Name</th>
                      <th className="p-4 text-center">Status</th>
                      <th className="p-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                    {loading ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400 dark:text-slate-500">
                          Loading quotations...
                        </td>
                      </tr>
                    ) : filteredQuotations.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400 dark:text-slate-500 italic">
                          {search
                            ? `No quotations matching "${search}"`
                            : 'No quotations created yet. Click "Add Quotation" above to create one.'}
                        </td>
                      </tr>
                    ) : (
                      filteredQuotations.map((q) => {
                        const cust = customers.find(
                          (c) => c.customerId === q.customerId || c._id === q.customerId
                        );
                        const displayCustomerName =
                          cust?.displayName ||
                          cust?.fullName ||
                          q.customerName ||
                          q.customerId ||
                          'Customer';

                        return (
                          <tr
                            key={q._id}
                            onClick={() => handleSelectQuote(q)}
                            className="hover:bg-sky-50/60 dark:hover:bg-slate-800/50 transition cursor-pointer group"
                          >
                            <td className="p-4" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={selectedQuoteIds.includes(q._id)}
                                onChange={(e) =>
                                  setSelectedQuoteIds((prev) =>
                                    e.target.checked ? [...prev, q._id] : prev.filter((id) => id !== q._id)
                                  )
                                }
                                className="rounded border-slate-300 cursor-pointer"
                              />
                            </td>
                            <td className="p-4 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {q.quotationDate}
                            </td>
                            <td className="p-4 font-mono font-bold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                              <span className="group-hover:underline">
                                {q.quotationNumber}
                              </span>
                            </td>
                            <td className="p-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {(() => {
                                const linkedInv = invoicesList.find(
                                  (inv) =>
                                    (q.convertedInvoiceId && String(inv._id) === String(q.convertedInvoiceId)) ||
                                    (inv.quotationId && String(inv.quotationId) === String(q._id))
                                );
                                const invNumber = linkedInv?.invoiceNumber || q.convertedInvoiceNumber;
                                const invTarget = linkedInv?._id || q.convertedInvoiceId || invNumber;
                                return invNumber ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      router.push(
                                        `/sales/invoices?invoice=${encodeURIComponent(invTarget)}`
                                      );
                                    }}
                                    className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                    title={`Open Invoice ${invNumber}`}
                                  >
                                    {invNumber}
                                  </button>
                                ) : (
                                  '-'
                                );
                              })()}
                            </td>
                            <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">
                              {displayCustomerName}
                            </td>
                            <td className="p-4 text-center whitespace-nowrap">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                                  q.status === 'INVOICED' || q.status === 'CONVERTED'
                                    ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/60'
                                    : q.status === 'SENT'
                                    ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-400'
                                    : q.status === 'DRAFT'
                                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800/80'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {q.status === 'CONVERTED' ? 'INVOICED' : q.status}
                              </span>
                            </td>
                            <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {q.currency}{' '}
                              {q.totalAmount.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Convert to Invoice Prompt Modal: asks for SVE invoice number */}
      {convertModalQuote && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 z-[60] animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Convert to Invoice
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Generate invoice for quotation <span className="font-mono font-bold text-sky-600 dark:text-sky-400">{convertModalQuote.quotationNumber}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConvertModalQuote(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleConvert(convertModalQuote._id, invoiceNumInput);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Invoice Number *
                </label>
                {(() => {
                  const companyPrefix = getCompanyInvoicePrefix(selectedCompany);
                  return (
                    <>
                      <div className="flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden focus-within:border-emerald-500 shadow-xs">
                        <span className="px-3.5 py-2.5 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono font-bold text-xs select-none border-r border-slate-300 dark:border-slate-700">
                          {companyPrefix}
                        </span>
                        <input
                          type="text"
                          required
                          autoFocus
                          placeholder="Enter number (e.g. 1001)"
                          value={invoiceNumInput}
                          onChange={(e) => setInvoiceNumInput(e.target.value)}
                          className="w-full bg-transparent px-3 py-2.5 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                        Final Invoice Number:{' '}
                        <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                          {(() => {
                            const raw = invoiceNumInput.trim();
                            if (!raw) return `${companyPrefix}...`;
                            const clean = raw.replace(new RegExp(`^(${companyPrefix})[-_ ]*`, 'i'), '').trim();
                            return `${companyPrefix}${clean || '...'}`;
                          })()}
                        </strong>
                      </p>
                    </>
                  );
                })()}
              </div>

              <div className="bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex justify-between items-center">
                <span className="text-slate-500">Invoice Total</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                  {convertModalQuote.currency}{' '}
                  {convertModalQuote.totalAmount?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConvertModalQuote(null)}
                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={convertingId === convertModalQuote._id || !invoiceNumInput.trim()}
                  className="px-3.5 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:from-emerald-600 active:to-teal-600 text-slate-950 font-bold text-xs rounded-lg shadow-sm transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {convertingId === convertModalQuote._id ? 'Converting...' : 'Convert to Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function QuotationsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Loading quotations...</div>}>
      <QuotationsContent />
    </Suspense>
  );
}
