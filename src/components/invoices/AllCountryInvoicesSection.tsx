'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { generateInvoicePDF } from '@/lib/pdf-generator';
import { getAirlineLogoUrl, getCompanyInvoicePrefix } from '@/lib/countries';
import {
  Receipt,
  Search,
  Download,
  Eye,
  CheckCircle2,
  Clock,
  Filter,
  Globe,
  X,
  RefreshCw,
  AlertCircle,
  FileText,
  Calendar,
  DollarSign,
  ArrowRight,
} from 'lucide-react';

interface InvoiceItem {
  _id: string;
  invoiceNumber: string;
  companyId: string;
  companyName?: string;
  companyCode?: string;
  companyCountry?: string;
  companyCurrency?: string;
  customerId: string;
  customerName?: string;
  customerEmail?: string;
  customerMobile?: string;
  invoiceDate: string;
  dueDate?: string;
  currency: string;
  totalAmount: number;
  paidAmount?: number;
  balanceDue?: number;
  outstandingAmount?: number;
  paymentStatus: string;
  items?: any[];
  quotationId?: string;
  subject?: string;
  salesperson?: string;
}

const COUNTRIES = [
  { id: 'ALL', label: 'All Countries', prefix: 'ALL', code: 'ALL', country: 'All' },
  { id: 'Sweden', label: 'Sweden', prefix: 'SVE', code: 'SE', country: 'Sweden' },
  { id: 'Denmark', label: 'Denmark', prefix: 'DK', code: 'DK', country: 'Denmark' },
  { id: 'Italy', label: 'Italy', prefix: 'IT', code: 'IT', country: 'Italy' },
  { id: 'Sri Lanka', label: 'Sri Lanka', prefix: 'LK', code: 'LK', country: 'Sri Lanka' },
];

export function AllCountryInvoicesSection() {
  const router = useRouter();
  const { user, companies, selectedFY } = useApp();

  const [invoices, setInvoices] = useState<InvoiceItem[]>(() => {
    if (typeof window !== 'undefined') {
      const cached = getCachedData('/api/invoices?companyId=ALL');
      if (Array.isArray(cached)) return cached;
      if (Array.isArray(cached?.data)) return cached.data;
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return !hasCachedApiData('/api/invoices?companyId=ALL');
    }
    return true;
  });
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'DRAFT' | 'PARTIALLY_PAID'>('ALL');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Invoice Preview Modal State
  const [viewInvoice, setViewInvoice] = useState<InvoiceItem | null>(null);
  const [viewInvoiceQuote, setViewInvoiceQuote] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadAllInvoices = async () => {
    if (!hasCachedApiData('/api/invoices?companyId=ALL')) {
      setLoading(true);
    }
    try {
      const res = await fetchApi('/api/invoices?companyId=ALL');
      if (res.success && Array.isArray(res.data)) {
        setInvoices(res.data);
      }
    } catch (err) {
      console.error('Failed to load multi-country invoices:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadAllInvoices();
    }
  }, [user]);

  // Open invoice summary modal
  const handleOpenViewInvoice = async (inv: InvoiceItem) => {
    setViewInvoice(inv);
    setViewInvoiceQuote(null);
    if (inv.quotationId) {
      setLoadingDetail(true);
      try {
        const qRes = await fetchApi(`/api/quotations?companyId=${inv.companyId}&id=${inv.quotationId}`);
        if (qRes.success && qRes.data) {
          setViewInvoiceQuote(qRes.data);
        }
      } catch (e) {
        console.error('Failed to load quotation detail:', e);
      } finally {
        setLoadingDetail(false);
      }
    }
  };

  // Download PDF
  const handleDownloadPDF = async (inv: InvoiceItem) => {
    try {
      setDownloadingId(inv._id);
      const invoiceCompany = (companies || []).find((c: any) => c._id === inv.companyId) || {
        name: inv.companyName || 'Season Travels',
        code: inv.companyCode || 'SE',
        country: inv.companyCountry || 'Sweden',
        defaultCurrency: inv.currency || 'SEK',
      };

      let quotationData: any = null;
      if (inv.quotationId) {
        const qRes = await fetchApi(`/api/quotations?companyId=${inv.companyId}&id=${inv.quotationId}`);
        if (qRes.success && qRes.data) {
          quotationData = qRes.data;
        }
      }

      const customer = {
        displayName: inv.customerName || inv.customerId,
        fullName: inv.customerName || inv.customerId,
        email: inv.customerEmail,
        mobile: inv.customerMobile,
      };

      const doc = await generateInvoicePDF(inv, invoiceCompany, customer, quotationData, []);
      doc.save(`${inv.invoiceNumber}.pdf`);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      alert('Failed to generate PDF');
    } finally {
      setDownloadingId(null);
    }
  };

  // Compute country counts
  const countryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: invoices.length, Sweden: 0, Denmark: 0, Italy: 0, 'Sri Lanka': 0 };
    invoices.forEach((inv) => {
      const c = (inv.companyCountry || '').toLowerCase();
      const code = (inv.companyCode || '').toUpperCase();
      const num = (inv.invoiceNumber || '').toUpperCase();

      if (code === 'SE' || c.includes('sweden') || num.startsWith('SVE')) counts.Sweden++;
      else if (code === 'DK' || c.includes('denmark') || num.startsWith('DK')) counts.Denmark++;
      else if (code === 'IT' || c.includes('italy') || num.startsWith('IT')) counts.Italy++;
      else if (code === 'LK' || c.includes('sri lanka') || num.startsWith('LK')) counts['Sri Lanka']++;
    });
    return counts;
  }, [invoices]);

  // Filter invoices
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      // Country Filter
      if (selectedCountry !== 'ALL') {
        const c = (inv.companyCountry || '').toLowerCase();
        const code = (inv.companyCode || '').toUpperCase();
        const num = (inv.invoiceNumber || '').toUpperCase();

        if (selectedCountry === 'Sweden' && !(code === 'SE' || c.includes('sweden') || num.startsWith('SVE'))) {
          return false;
        }
        if (selectedCountry === 'Denmark' && !(code === 'DK' || c.includes('denmark') || num.startsWith('DK'))) {
          return false;
        }
        if (selectedCountry === 'Italy' && !(code === 'IT' || c.includes('italy') || num.startsWith('IT'))) {
          return false;
        }
        if (selectedCountry === 'Sri Lanka' && !(code === 'LK' || c.includes('sri lanka') || num.startsWith('LK'))) {
          return false;
        }
      }

      // Status filter
      const isPaid = inv.paymentStatus === 'PAID' || (inv.outstandingAmount !== undefined && inv.outstandingAmount <= 0) || (Number(inv.paidAmount || 0) >= Number(inv.totalAmount || 0) && Number(inv.totalAmount || 0) > 0);
      if (statusFilter === 'PAID' && !isPaid) return false;
      if (statusFilter === 'DRAFT' && isPaid) return false;
      if (statusFilter === 'PARTIALLY_PAID' && (isPaid || Number(inv.paidAmount || 0) === 0)) return false;

      // Search filter
      if (search.trim()) {
        const s = search.toLowerCase();
        const num = (inv.invoiceNumber || '').toLowerCase();
        const cust = (inv.customerName || inv.customerId || '').toLowerCase();
        const country = (inv.companyCountry || '').toLowerCase();
        return num.includes(s) || cust.includes(s) || country.includes(s);
      }

      return true;
    });
  }, [invoices, selectedCountry, statusFilter, search]);

  if (!user) return null;

  return (
    <div className="glass-card p-6 rounded-2xl space-y-5 border border-slate-200 dark:border-slate-800 shadow-md">
      {/* Header & Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-2 bg-sky-500/10 text-sky-600 dark:text-sky-400 rounded-xl">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight text-slate-900 dark:text-white flex items-center space-x-2">
                <span>All Invoices (Multi-Country Overview)</span>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-800">
                  {filteredInvoices.length} {filteredInvoices.length === 1 ? 'Invoice' : 'Invoices'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Consolidated live invoices across all branches & countries with real-time country prefixes (SVE, DK, IT, LK)
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 self-start md:self-auto">
          <button
            type="button"
            onClick={loadAllInvoices}
            disabled={loading}
            className="h-8 px-3 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 flex items-center space-x-1.5 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Invoices</span>
          </button>
        </div>
      </div>

      {/* Country Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {COUNTRIES.map((c) => {
          const isSelected = selectedCountry === c.id;
          const count = countryCounts[c.id] ?? 0;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCountry(c.id)}
              className={`h-8 px-3 rounded-xl text-xs font-semibold flex items-center space-x-2 transition cursor-pointer border shadow-2xs ${
                isSelected
                  ? 'bg-sky-600 text-white border-sky-600 shadow-sky-500/20'
                  : 'bg-white dark:bg-slate-900/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              {c.id === 'ALL' ? (
                <Globe className="w-3.5 h-3.5" />
              ) : (
                <CountryFlag country={c.country} code={c.code} size="sm" />
              )}
              <span>{c.label}</span>
              {c.prefix !== 'ALL' && (
                <span
                  className={`px-1.5 py-0.2 rounded font-mono text-[10px] font-bold ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {c.prefix}
                </span>
              )}
              <span
                className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                  isSelected
                    ? 'bg-white/25 text-white'
                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search and Secondary Status Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search invoice #, customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
          <select
            value={statusFilter}
            onChange={(e: any) => setStatusFilter(e.target.value)}
            className="h-8 px-2.5 text-xs bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="PAID">Paid Only</option>
            <option value="DRAFT">Draft / Unpaid Only</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
          </select>
        </div>
      </div>

      {/* Invoice Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="p-3">Country / Branch</th>
              <th className="p-3">Invoice #</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Date</th>
              <th className="p-3 text-right">Total Amount</th>
              <th className="p-3 text-right">Paid</th>
              <th className="p-3 text-right">Balance Due</th>
              <th className="p-3 text-center">Status</th>
              <th className="p-3 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-medium">
            {loading ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-400 italic">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-sky-500" />
                  Loading invoices across all countries...
                </td>
              </tr>
            ) : filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-400 italic">
                  No invoices found for the selected criteria.
                </td>
              </tr>
            ) : (
              filteredInvoices.map((inv) => {
                const isPaid =
                  inv.paymentStatus === 'PAID' ||
                  (inv.outstandingAmount !== undefined && inv.outstandingAmount <= 0) ||
                  (Number(inv.paidAmount || 0) >= Number(inv.totalAmount || 0) && Number(inv.totalAmount || 0) > 0);
                const hasPartial = !isPaid && Number(inv.paidAmount || 0) > 0;
                const outstanding = inv.outstandingAmount ?? (Number(inv.totalAmount) - Number(inv.paidAmount || 0));

                return (
                  <tr
                    key={inv._id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                    onClick={() => handleOpenViewInvoice(inv)}
                  >
                    {/* Country Badge */}
                    <td className="p-3">
                      <div className="flex items-center space-x-2">
                        <CountryFlag country={inv.companyCountry} code={inv.companyCode} size="sm" />
                        <div>
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {inv.companyCountry || inv.companyName || 'Season Travels'}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {inv.companyCurrency || inv.currency}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Invoice # */}
                    <td className="p-3">
                      <div className="font-mono font-bold text-sky-600 dark:text-sky-400 flex items-center space-x-1">
                        <span>{inv.invoiceNumber}</span>
                      </div>
                    </td>

                    {/* Customer */}
                    <td className="p-3">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate max-w-[150px]">
                        {inv.customerName || inv.customerId}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {inv.customerId}
                      </div>
                    </td>

                    {/* Date */}
                    <td className="p-3 text-slate-600 dark:text-slate-400">
                      <div>{inv.invoiceDate}</div>
                      {inv.dueDate && (
                        <div className="text-[10px] text-slate-500">Due: {inv.dueDate}</div>
                      )}
                    </td>

                    {/* Total Amount */}
                    <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                      {inv.currency} {Number(inv.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>

                    {/* Paid Amount */}
                    <td className="p-3 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                      {Number(inv.paidAmount || 0) > 0 ? (
                        <span>{inv.currency} {Number(inv.paidAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>

                    {/* Balance Due */}
                    <td className="p-3 text-right font-mono font-bold">
                      <span className={outstanding <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                        {inv.currency} {Number(outstanding).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </td>

                    {/* Payment Status Stamp */}
                    <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                      {isPaid ? (
                        <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 border border-emerald-400/80 dark:border-emerald-700 shadow-xs">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>PAID</span>
                        </span>
                      ) : hasPartial ? (
                        <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-400 border border-amber-400/80 dark:border-amber-700">
                          <span>PARTIALLY PAID</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-700">
                          <span>DRAFT</span>
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenViewInvoice(inv)}
                          className="h-7 inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition cursor-pointer"
                          title="View Invoice Summary"
                        >
                          <Eye className="w-3 h-3 text-sky-500" />
                          <span>View</span>
                        </button>

                        <button
                          type="button"
                          disabled={downloadingId === inv._id}
                          onClick={() => handleDownloadPDF(inv)}
                          className="h-7 inline-flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 border border-sky-300 dark:border-sky-800 transition cursor-pointer disabled:opacity-50"
                          title="Download Invoice PDF"
                        >
                          <Download className={`w-3 h-3 text-sky-600 dark:text-sky-400 ${downloadingId === inv._id ? 'animate-bounce' : ''}`} />
                          <span>PDF</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Invoice Summary Modal with PAID/DRAFT Stamp */}
      {viewInvoice && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-2xl space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex justify-between items-start border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="flex items-center space-x-2.5">
                  <CountryFlag country={viewInvoice.companyCountry} code={viewInvoice.companyCode} size="md" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-white font-mono">
                    {viewInvoice.invoiceNumber}
                  </h3>

                  {/* PAID / DRAFT Stamp Badge */}
                  {(viewInvoice.paymentStatus === 'PAID' ||
                    (viewInvoice.outstandingAmount !== undefined && viewInvoice.outstandingAmount <= 0) ||
                    (Number(viewInvoice.paidAmount || 0) >= Number(viewInvoice.totalAmount || 0) &&
                      Number(viewInvoice.totalAmount || 0) > 0)) ? (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-400 dark:border-emerald-700 flex items-center space-x-1 shadow-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>PAID</span>
                    </span>
                  ) : Number(viewInvoice.paidAmount || 0) > 0 ? (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-400 dark:border-amber-700 flex items-center space-x-1">
                      <span>PARTIALLY PAID</span>
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-700 flex items-center space-x-1">
                      <span>DRAFT</span>
                    </span>
                  )}
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center space-x-2">
                  <span>Branch: {viewInvoice.companyCountry || viewInvoice.companyName}</span>
                  {viewInvoice.subject && <span>• {viewInvoice.subject}</span>}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setViewInvoice(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Meta Info Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-950/70 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-400 text-[10px] block">Customer</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 block truncate">
                  {viewInvoice.customerName || viewInvoice.customerId}
                </span>
                {viewInvoice.customerMobile && (
                  <span className="text-[10px] text-slate-500 block">{viewInvoice.customerMobile}</span>
                )}
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Invoice Date</span>
                <span className="text-slate-900 dark:text-slate-100">{viewInvoice.invoiceDate}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Due Date</span>
                <span className="text-slate-900 dark:text-slate-100">{viewInvoice.dueDate || '-'}</span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Sales Person</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {viewInvoice.salesperson || viewInvoiceQuote?.salesperson || 'Sheron'}
                </span>
              </div>
            </div>

            {/* Booking Details & Flights */}
            {(() => {
              const items =
                viewInvoice.items && viewInvoice.items.length > 0 && viewInvoice.items[0].description
                  ? viewInvoice.items
                  : viewInvoiceQuote?.items && viewInvoiceQuote.items.length > 0
                  ? viewInvoiceQuote.items
                  : viewInvoice.items || [];

              return (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Booking & Flights Description
                  </h4>
                  {loadingDetail ? (
                    <div className="p-4 text-center text-xs text-slate-400">Loading booking flight details...</div>
                  ) : items.length === 0 ? (
                    <div className="p-3 text-xs text-slate-400 italic">No specific flight item details found.</div>
                  ) : (
                    <div className="space-y-2">
                      {items.map((it: any, i: number) => (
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
                                    alt={it.airlineName || it.airlineCode}
                                    className="w-full h-full object-contain"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                                    }}
                                  />
                                </div>
                              )}
                              <span className="font-bold text-slate-900 dark:text-slate-100">
                                {it.passengerName || it.airlineName || 'Passenger / Route'} {it.airlineCode ? `(${it.airlineCode})` : ''}
                              </span>
                              {it.flightNumber && (
                                <span className="font-mono text-sky-600 dark:text-sky-400 text-[11px]">
                                  {it.flightNumber}
                                </span>
                              )}
                            </div>

                            <div className="font-mono font-bold text-sky-600 dark:text-sky-400 text-sm">
                              {viewInvoice.currency}{' '}
                              {(it.total || (it.unitPrice || 0) * (it.quantity || 1))?.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                              })}
                            </div>
                          </div>

                          {it.description ? (
                            <div className="bg-slate-50 dark:bg-slate-900 p-2 rounded-lg font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                              {it.description}
                            </div>
                          ) : it.route ? (
                            <div className="bg-slate-50 dark:bg-slate-900 p-2 rounded-lg text-[11px] text-slate-700 dark:text-slate-300">
                              Route: {it.route}
                            </div>
                          ) : null}

                          {(it.baggage || it.inclusions) && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-0.5">
                              {it.baggage && <div>Baggage: {it.baggage}</div>}
                              {it.inclusions && <div>Inclusions: {it.inclusions}</div>}
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 dark:border-slate-800 pt-2">
                            <span>Qty: {it.quantity || 1}</span>
                            <span>Rate: {viewInvoice.currency} {(it.rate || it.unitPrice || 0)?.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Financial Summary */}
            <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                <span>Total Amount</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                  {viewInvoice.currency} {Number(viewInvoice.totalAmount)?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                <span>Payment Made</span>
                <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                  (-) {viewInvoice.currency} {Number(viewInvoice.paidAmount || 0)?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="font-bold text-slate-800 dark:text-slate-200">Balance Due</span>
                <span
                  className={`font-mono text-base font-bold ${
                    (viewInvoice.outstandingAmount !== undefined && viewInvoice.outstandingAmount <= 0) ||
                    Number(viewInvoice.totalAmount) <= Number(viewInvoice.paidAmount || 0)
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {viewInvoice.currency}{' '}
                  {Number(
                    viewInvoice.outstandingAmount ?? (Number(viewInvoice.totalAmount) - Number(viewInvoice.paidAmount || 0))
                  )?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewInvoice(null)}
                className="h-8 px-3 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer"
              >
                Close
              </button>

              <button
                type="button"
                disabled={downloadingId === viewInvoice._id}
                onClick={() => handleDownloadPDF(viewInvoice)}
                className="h-8 px-3.5 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-500 text-white flex items-center space-x-1.5 transition cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingId === viewInvoice._id ? 'Generating...' : 'Download PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
