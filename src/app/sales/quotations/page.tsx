'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { generateQuotationPDF } from '@/lib/pdf-generator';
import { getAirlineLogoUrl } from '@/lib/countries';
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
} from 'lucide-react';

function QuotationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedCompany, selectedFY } = useApp();

  const getQuotationsUrl = () => {
    if (!selectedCompany?._id) return '';
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    return `/api/quotations?companyId=${selectedCompany._id}${fyQuery}`;
  };

  const [quotations, setQuotations] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return getCachedData(`/api/quotations?companyId=${selectedCompany._id}${fyQuery}`) || [];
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
  const [topNotification, setTopNotification] = useState<string | null>(null);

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
      setQuotations(res.data || []);
    }
    setLoading(false);
  };

  const loadCustomers = async () => {
    if (!selectedCompany?._id) return;
    const res = await fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=200`);
    if (res.success) setCustomers(res.data?.customers || []);
  };

  useEffect(() => {
    loadQuotations();
    loadCustomers();
  }, [selectedCompany, selectedFY]);

  // Mark as Sent Action
  const handleMarkAsSent = async (id: string) => {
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

  // Convert to Invoice
  const handleConvert = async (quotationId: string) => {
    setConvertingId(quotationId);
    const res = await fetchApi(`/api/quotations/${quotationId}/convert`, { method: 'POST' });
    if (res.success) {
      loadQuotations();
      if (selectedQuote && selectedQuote._id === quotationId) {
        setSelectedQuote({ ...selectedQuote, status: 'CONVERTED' });
      }
      setTopNotification('✓ Quotation converted to Invoice');
      setTimeout(() => setTopNotification(null), 3500);
    } else {
      alert(`Conversion error: ${res.error}`);
    }
    setConvertingId(null);
  };

  // Download PDF
  const handleDownloadPDF = (quotation: any) => {
    if (!selectedCompany) return;
    const cust = customers.find(
      (c) => c.customerId === quotation.customerId || c._id === quotation.customerId
    ) || {
      fullName: quotation.customerName || quotation.customerId,
      email: quotation.customerEmail,
      mobile: quotation.customerMobile,
    };
    const doc = generateQuotationPDF(quotation, selectedCompany, cust);
    doc.save(`${quotation.quotationNumber}.pdf`);
  };

  // Search filter
  const filteredQuotations = quotations.filter((q) => {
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

        <main className="p-8 space-y-6 flex-1 overflow-y-auto">
          {/* Header & Add Quotation Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <FileText className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Quotation Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center space-x-1.5 flex-wrap">
                <span>Air ticket price quotations, PDF downloads, and 1-click conversion to Invoices for</span>
                <CountryFlag country={selectedCompany?.country} code={selectedCompany?.code} size="sm" />
                <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedCompany?.name}</span>
              </p>
            </div>

            <Link
              href="/sales/quotations/new"
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-2 shadow-sm shadow-sky-500/20 transition self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Quotation</span>
            </Link>
          </div>

          {/* Search Filter */}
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

          {/* Quotations Table: Date, Quote number, Reference number, Customer name, Status, Amount, Action */}
          <div className="glass-card rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-4">Date</th>
                    <th className="p-4">Quote Number</th>
                    <th className="p-4">Reference Number</th>
                    <th className="p-4">Customer Name</th>
                    <th className="p-4 text-center">Status</th>
                    <th className="p-4 text-right">Amount</th>
                    <th className="p-4 text-center">Action</th>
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
                        q.customerName ||
                        cust?.displayName ||
                        cust?.fullName ||
                        q.customerId ||
                        'Customer';

                      return (
                        <tr
                          key={q._id}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition group"
                        >
                          {/* 1. Date */}
                          <td className="p-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {q.quotationDate}
                          </td>

                          {/* 2. Quote Number */}
                          <td className="p-4 font-mono font-bold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedQuote(q)}
                              className="hover:underline cursor-pointer text-left"
                              title="Click to view quotation details"
                            >
                              {q.quotationNumber}
                            </button>
                          </td>

                          {/* 3. Reference Number */}
                          <td className="p-4 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {q.referenceNumber || '-'}
                          </td>

                          {/* 4. Customer Name */}
                          <td className="p-4 font-medium text-slate-900 dark:text-slate-100">
                            <div className="font-semibold">{displayCustomerName}</div>
                            {q.customerEmail &&
                              q.customerEmail !== displayCustomerName &&
                              !q.customerEmail.includes('@client.local') && (
                                <div className="text-[10px] text-slate-400 font-normal">
                                  {q.customerEmail}
                                </div>
                              )}
                          </td>

                          {/* 5. Status */}
                          <td className="p-4 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedQuote(q)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase transition cursor-pointer ${
                                q.status === 'CONVERTED'
                                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                                  : q.status === 'SENT'
                                  ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-400'
                                  : q.status === 'DRAFT'
                                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800/80'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                              }`}
                              title="Click to view details / mark as sent"
                            >
                              {q.status}
                            </button>
                          </td>

                          {/* 6. Amount */}
                          <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {q.currency}{' '}
                            {q.totalAmount.toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>

                          {/* 7. Action */}
                          <td className="p-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center space-x-1.5">
                              {/* View Details */}
                              <button
                                onClick={() => setSelectedQuote(q)}
                                title="View Quotation"
                                className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg transition cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              {/* Download PDF */}
                              <button
                                onClick={() => handleDownloadPDF(q)}
                                title="Download Quotation PDF"
                                className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg transition cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>

                              {/* Mark as Sent (if Draft) */}
                              {q.status === 'DRAFT' && (
                                <button
                                  onClick={() => handleMarkAsSent(q._id)}
                                  disabled={updatingStatusId === q._id}
                                  title="Mark as Sent to client"
                                  className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800/60 font-semibold text-[10px] rounded-lg transition flex items-center space-x-1 cursor-pointer"
                                >
                                  <Send className="w-3 h-3 text-amber-600" />
                                  <span>{updatingStatusId === q._id ? 'Sending...' : 'Mark Sent'}</span>
                                </button>
                              )}

                              {/* Convert to Invoice */}
                              {q.status !== 'CONVERTED' ? (
                                <button
                                  onClick={() => handleConvert(q._id)}
                                  disabled={convertingId === q._id}
                                  className="px-2.5 py-1 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-[10px] rounded-lg transition shadow-xs cursor-pointer"
                                >
                                  {convertingId === q._id ? 'Converting...' : 'Convert to Invoice'}
                                </button>
                              ) : (
                                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center space-x-1">
                                  <CheckCircle className="w-3 h-3" />
                                  <span>Converted</span>
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* Quotation Detail Modal (View, Download PDF, Mark as Sent) */}
      {selectedQuote && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-2xl space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white font-mono">
                    {selectedQuote.quotationNumber}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      selectedQuote.status === 'CONVERTED'
                        ? 'bg-emerald-100 text-emerald-700'
                        : selectedQuote.status === 'SENT'
                        ? 'bg-sky-100 text-sky-700'
                        : 'bg-amber-100 text-amber-700 border border-amber-300'
                    }`}
                  >
                    {selectedQuote.status}
                  </span>
                </div>
                {selectedQuote.subject && (
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-1">
                    {selectedQuote.subject}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedQuote(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Meta Details */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-950/70 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-400 text-[10px] block">Customer</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {selectedQuote.customerName || selectedQuote.customerEmail}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Reference #</span>
                <span className="font-mono text-slate-900 dark:text-slate-100">
                  {selectedQuote.referenceNumber || '-'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Quote Date</span>
                <span className="text-slate-900 dark:text-slate-100">{selectedQuote.quotationDate}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Valid Until</span>
                <span className="text-slate-900 dark:text-slate-100">{selectedQuote.validUntil}</span>
              </div>
            </div>

            {/* Items & Segments */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Flight Items & Inclusions
              </h4>
              <div className="space-y-2">
                {(selectedQuote.items || []).map((it: any, i: number) => (
                  <div
                    key={i}
                    className="p-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        {it.airlineCode && (
                          <div className="w-6 h-6 rounded-md overflow-hidden bg-white border border-slate-200 p-0.5 flex items-center justify-center">
                            <img
                              src={getAirlineLogoUrl(it.airlineCode)}
                              alt={it.airlineName}
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          </div>
                        )}
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {it.airlineName || 'Flight Option'} {it.airlineCode ? `(${it.airlineCode})` : ''}
                        </span>
                        {it.flightNumber && (
                          <span className="font-mono text-sky-600 dark:text-sky-400 text-[11px]">
                            {it.flightNumber}
                          </span>
                        )}
                      </div>

                      <div className="font-mono font-bold text-sky-600 dark:text-sky-400 text-sm">
                        {selectedQuote.currency}{' '}
                        {it.total?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                    </div>

                    {it.description && (
                      <div className="bg-slate-50 dark:bg-slate-900 p-2 rounded-lg font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                        {it.description}
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-2">
                      <span>Qty: {it.quantity || 1}</span>
                      <span>Rate: {selectedQuote.currency} {it.rate || it.baseFare || 0}</span>
                      {it.discount > 0 && <span className="text-rose-500">Disc: -{selectedQuote.currency} {it.discount}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Total Summary */}
            <div className="flex justify-between items-center bg-sky-50 dark:bg-sky-950/60 p-3.5 rounded-xl border border-sky-200 dark:border-sky-800 text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-200">Total Quoted Amount</span>
              <span className="font-mono text-base font-bold text-sky-600 dark:text-sky-400">
                {selectedQuote.currency}{' '}
                {selectedQuote.totalAmount?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleDownloadPDF(selectedQuote)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl flex items-center space-x-1.5 transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download PDF</span>
              </button>

              <div className="flex items-center space-x-2">
                {selectedQuote.status === 'DRAFT' && (
                  <button
                    type="button"
                    onClick={() => handleMarkAsSent(selectedQuote._id)}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm transition cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Mark as Sent</span>
                  </button>
                )}

                {selectedQuote.status !== 'CONVERTED' && (
                  <button
                    type="button"
                    onClick={() => handleConvert(selectedQuote._id)}
                    disabled={convertingId === selectedQuote._id}
                    className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-xs rounded-xl shadow-sm transition cursor-pointer"
                  >
                    {convertingId === selectedQuote._id ? 'Converting...' : 'Convert to Invoice'}
                  </button>
                )}
              </div>
            </div>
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
