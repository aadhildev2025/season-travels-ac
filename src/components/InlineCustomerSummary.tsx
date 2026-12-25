'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Mail, Phone, MapPin, Building2, FileText, Loader2 } from 'lucide-react';
import { fetchApi } from '@/lib/client-api';

interface InlineCustomerSummaryProps {
  companyId: string;
  customerId?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  currency?: string;
  customerRecord?: any;
  onBack: () => void;
}

export default function InlineCustomerSummary({
  companyId,
  customerId,
  customerName,
  customerEmail,
  customerPhone,
  currency = 'SEK',
  customerRecord,
  onBack,
}: InlineCustomerSummaryProps) {
  const [loading, setLoading] = useState(false);
  const [statement, setStatement] = useState<any>(null);

  useEffect(() => {
    const lookupKey = customerRecord?._id || customerId;
    if (!companyId || !lookupKey) return;
    let cancelled = false;
    setLoading(true);
    fetchApi(`/api/customers/${encodeURIComponent(lookupKey)}/statement?companyId=${encodeURIComponent(companyId)}`)
      .then((res) => {
        if (!cancelled && res && !res.error) {
          setStatement(res);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, customerId, customerRecord?._id]);

  const cust = statement?.customer || customerRecord || {};
  const displayName = cust.displayName || cust.fullName || customerName || 'Customer';
  const email = (cust.email && cust.email !== 'customer@season.local' ? cust.email : '') ||
    (customerEmail && customerEmail !== 'customer@season.local' ? customerEmail : '');
  const phone = cust.mobile || cust.phone || customerPhone || '';
  const addressParts = [cust.billingAddress, cust.city, cust.country].filter(Boolean);
  const custCurrency = cust.currency || currency;

  const lines: any[] = Array.isArray(statement?.statementLines) ? statement.statementLines : [];
  const totalDebit = Number(statement?.totalDebit || 0);
  const totalCredit = Number(statement?.totalCredit || 0);
  const closingBalance = Number(statement?.closingBalance || 0);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-5 max-w-4xl mx-auto">
      {/* Top Bar with Back Button */}
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Summary</span>
        </button>
        {cust.customerId && (
          <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-mono text-[11px] font-bold border border-sky-200 dark:border-sky-800">
            {cust.customerId}
          </span>
        )}
      </div>

      {/* Customer Identity & Contact */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <div className="w-11 h-11 rounded-2xl bg-sky-600 text-white flex items-center justify-center font-bold text-base shrink-0">
            {displayName.slice(0, 2).toUpperCase()}
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{displayName}</h3>
            {cust.companyName && (
              <div className="flex items-center space-x-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Building2 className="w-3.5 h-3.5" />
                <span>{cust.companyName}</span>
              </div>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-slate-600 dark:text-slate-300">
              {email && (
                <span className="flex items-center space-x-1.5 font-mono">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>{email}</span>
                </span>
              )}
              {phone && (
                <span className="flex items-center space-x-1.5 font-mono">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{phone}</span>
                </span>
              )}
              {addressParts.length > 0 && (
                <span className="flex items-center space-x-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>{addressParts.join(', ')}</span>
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
          Currency: <span className="font-bold text-slate-800 dark:text-slate-200">{custCurrency}</span>
        </div>
      </div>

      {/* Financial Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Billed</div>
          <div className="text-sm font-black font-mono text-slate-900 dark:text-white mt-0.5">
            {custCurrency} {totalDebit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Total Paid</div>
          <div className="text-sm font-black font-mono text-emerald-700 dark:text-emerald-300 mt-0.5">
            {custCurrency} {totalCredit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Balance Due</div>
          <div className="text-sm font-black font-mono text-amber-700 dark:text-amber-300 mt-0.5">
            {custCurrency} {closingBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Statement / Transactions */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center space-x-1.5">
            <FileText className="w-3.5 h-3.5 text-sky-500" />
            <span>Account Statement</span>
          </h4>
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />}
        </div>

        {loading && lines.length === 0 ? (
          <div className="text-xs text-slate-400 py-4 text-center">Loading customer statement...</div>
        ) : lines.length === 0 ? (
          <div className="text-xs text-slate-400 italic py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            No transactions recorded for this customer yet.
          </div>
        ) : (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Ref</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3 text-right">Debit</th>
                  <th className="py-2 px-3 text-right">Credit</th>
                  <th className="py-2 px-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                {lines.slice(-15).reverse().map((ln: any, idx: number) => (
                  <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{ln.date || '-'}</td>
                    <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">{ln.reference || '-'}</td>
                    <td className="py-2 px-3 text-slate-500">{ln.type}</td>
                    <td className="py-2 px-3 text-right text-slate-800 dark:text-slate-200">
                      {ln.debit > 0 ? Number(ln.debit).toLocaleString(undefined, { minimumFractionDigits: 2 }) : '-'}
                    </td>
                    <td className="py-2 px-3 text-right text-emerald-600 dark:text-emerald-400">
                      {ln.credit > 0 ? Number(ln.credit).toLocaleString(undefined, { minimumFractionDigits: 2 }) : '-'}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-slate-900 dark:text-white">
                      {Number(ln.balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
