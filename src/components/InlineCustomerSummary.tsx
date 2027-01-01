'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, User, FileText, Loader2, CheckCircle2 } from 'lucide-react';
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
  backLabel?: string;
  onCustomerUpdated?: (updated: any) => void;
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
  backLabel = 'Back to Summary',
  onCustomerUpdated,
}: InlineCustomerSummaryProps) {
  const [loading, setLoading] = useState(false);
  const [statement, setStatement] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [docId, setDocId] = useState<string>(customerRecord?._id || '');
  const [customerType, setCustomerType] = useState<'INDIVIDUAL' | 'BUSINESS'>(
    customerRecord?.customerType === 'BUSINESS' ? 'BUSINESS' : 'INDIVIDUAL'
  );
  const [firstName, setFirstName] = useState<string>(customerRecord?.firstName || '');
  const [lastName, setLastName] = useState<string>(customerRecord?.lastName || '');
  const [companyName, setCompanyName] = useState<string>(customerRecord?.companyName || '');
  const [organizationNumber, setOrganizationNumber] = useState<string>(customerRecord?.organizationNumber || '');
  const [displayName, setDisplayName] = useState<string>(
    customerRecord?.displayName || customerRecord?.fullName || customerName || ''
  );
  const [displayNameEdited, setDisplayNameEdited] = useState<boolean>(false);
  const [email, setEmail] = useState<string>(
    (customerRecord?.email && customerRecord.email !== 'customer@season.local' ? customerRecord.email : '') ||
      (customerEmail && customerEmail !== 'customer@season.local' ? customerEmail : '')
  );
  const [mobile, setMobile] = useState<string>(
    customerRecord?.mobile || customerRecord?.phone || customerPhone || ''
  );
  const [address, setAddress] = useState<string>(
    customerRecord?.address || customerRecord?.billingAddress || ''
  );
  const [preferredCurrency, setPreferredCurrency] = useState<string>(
    customerRecord?.preferredCurrency || customerRecord?.currency || currency || 'SEK'
  );
  const [dateOfBirth, setDateOfBirth] = useState<string>(customerRecord?.dateOfBirth || '');

  const hydrateFromRecord = (c: any) => {
    if (!c) return;
    if (c._id) setDocId(c._id);
    setCustomerType(c.customerType === 'BUSINESS' ? 'BUSINESS' : 'INDIVIDUAL');
    const resolvedDisplay = c.displayName || c.fullName || customerName || '';
    setFirstName(c.firstName || (c.customerType !== 'BUSINESS' ? resolvedDisplay.split(' ')[0] || '' : ''));
    setLastName(
      c.lastName ||
        (c.customerType !== 'BUSINESS' && resolvedDisplay.includes(' ')
          ? resolvedDisplay.split(' ').slice(1).join(' ')
          : '')
    );
    setCompanyName(c.companyName || '');
    setOrganizationNumber(c.organizationNumber || '');
    setDisplayName(resolvedDisplay);
    setDisplayNameEdited(false);
    setEmail(c.email && c.email !== 'customer@season.local' ? c.email : '');
    setMobile(c.mobile || c.phone || '');
    setAddress(c.address || c.billingAddress || '');
    setPreferredCurrency(c.preferredCurrency || c.currency || currency || 'SEK');
    setDateOfBirth(c.dateOfBirth || '');
  };

  useEffect(() => {
    if (customerRecord) {
      hydrateFromRecord(customerRecord);
    }
  }, [customerRecord?._id]);

  useEffect(() => {
    const lookupKey = customerRecord?._id || customerId;
    if (!companyId || !lookupKey) return;
    let cancelled = false;
    setLoading(true);
    fetchApi(`/api/customers/${encodeURIComponent(lookupKey)}/statement?companyId=${encodeURIComponent(companyId)}`)
      .then((res) => {
        const payload = res?.data || res;
        if (!cancelled && res?.success !== false && payload && !payload.error) {
          setStatement(payload);
          if (payload.customer) {
            hydrateFromRecord(payload.customer);
          }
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

  const handleUpdateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docId && !customerId) {
      setSaveError('Customer record ID not found. Please open from Customers directory.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const resolvedDisplay =
        displayName.trim() ||
        (customerType === 'BUSINESS' ? companyName.trim() : [firstName, lastName].filter(Boolean).join(' ').trim()) ||
        customerName;

      const res = await fetchApi('/api/customers', {
        method: 'PUT',
        body: JSON.stringify({
          ...(docId ? { _id: docId } : {}),
          customerId,
          companyId,
          customerType,
          firstName: customerType === 'INDIVIDUAL' ? firstName.trim() : '',
          lastName: customerType === 'INDIVIDUAL' ? lastName.trim() : '',
          companyName: customerType === 'BUSINESS' ? companyName.trim() : '',
          organizationNumber: customerType === 'BUSINESS' ? organizationNumber.trim() : '',
          displayName: resolvedDisplay,
          fullName: resolvedDisplay,
          email: email.trim(),
          mobile: mobile.trim(),
          address: address.trim(),
          preferredCurrency,
          dateOfBirth,
        }),
      });

      if (!res.success) {
        setSaveError(res.error || 'Failed to update customer details');
        return;
      }

      const updated = res.data || res;
      hydrateFromRecord(updated);
      setSaveMessage('Customer details updated successfully.');
      if (onCustomerUpdated) {
        onCustomerUpdated(updated);
      }
    } catch (err: any) {
      setSaveError(err?.message || 'Failed to update customer details');
    } finally {
      setSaving(false);
    }
  };

  const cust = statement?.customer || customerRecord || {};
  const custCurrency = preferredCurrency || cust.preferredCurrency || cust.currency || currency;
  const lines: any[] = Array.isArray(statement?.statementLines) ? statement.statementLines : [];
  const totalDebit = Number(statement?.totalDebit || 0);
  const totalCredit = Number(statement?.totalCredit || 0);
  const closingBalance = Number(statement?.closingBalance || 0);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-6 max-w-4xl mx-auto">
      {/* Top Bar with Back Button */}
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </button>
          <div className="flex items-center space-x-2">
            <User className="w-4 h-4 text-sky-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Edit Customer Details</h3>
          </div>
        </div>
        {(cust.customerId || customerId) && (
          <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-mono text-[11px] font-bold border border-sky-200 dark:border-sky-800">
            {String(cust.customerId || customerId).replace(/^CUST-[A-Z0-9]+-/i, 'CUSID').replace(/^CUSID-/i, 'CUSID')}
          </span>
        )}
      </div>

      {/* Inline Edit Customer Details Form */}
      <form onSubmit={handleUpdateCustomer} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Customer Type *
          </label>
          <div className="flex items-center space-x-6 text-xs text-slate-700 dark:text-slate-200">
            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="radio"
                name="inlineCustomerType"
                checked={customerType === 'INDIVIDUAL'}
                onChange={() => setCustomerType('INDIVIDUAL')}
                className="text-sky-500 focus:ring-sky-500 cursor-pointer"
              />
              <span>Individual</span>
            </label>
            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="radio"
                name="inlineCustomerType"
                checked={customerType === 'BUSINESS'}
                onChange={() => setCustomerType('BUSINESS')}
                className="text-sky-500 focus:ring-sky-500 cursor-pointer"
              />
              <span>Business</span>
            </label>
          </div>
        </div>

        {customerType === 'INDIVIDUAL' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                First Name *
              </label>
              <input
                type="text"
                required
                placeholder="Lars"
                value={firstName}
                onChange={(e) => {
                  const val = e.target.value;
                  setFirstName(val);
                  if (!displayNameEdited || !displayName || displayName === [firstName, lastName].filter(Boolean).join(' ')) {
                    setDisplayName([val, lastName].filter(Boolean).join(' '));
                  }
                }}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Last Name
              </label>
              <input
                type="text"
                placeholder="Svensson"
                value={lastName}
                onChange={(e) => {
                  const val = e.target.value;
                  setLastName(val);
                  if (!displayNameEdited || !displayName || displayName === [firstName, lastName].filter(Boolean).join(' ')) {
                    setDisplayName([firstName, val].filter(Boolean).join(' '));
                  }
                }}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Company Name *
              </label>
              <input
                type="text"
                required
                placeholder="Nordic Travel Group AB"
                value={companyName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCompanyName(val);
                  if (!displayName || displayName === companyName) {
                    setDisplayName(val);
                  }
                }}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Organization Number
              </label>
              <input
                type="text"
                placeholder="e.g. 556123-4567"
                value={organizationNumber}
                onChange={(e) => setOrganizationNumber(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono text-slate-800 dark:text-slate-100"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Display Name *
          </label>
          <input
            type="text"
            required
            placeholder={customerType === 'BUSINESS' ? 'Nordic Travel Group AB' : 'Lars Svensson'}
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              setDisplayNameEdited(true);
            }}
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Email
            </label>
            <input
              type="email"
              placeholder="client@nordic.se"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Phone / Mobile
            </label>
            <input
              type="text"
              placeholder="+46 70 123 4567"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Address
            </label>
            <input
              type="text"
              placeholder="Sveavägen 44, Stockholm"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Preferred Currency
            </label>
            <select
              value={preferredCurrency}
              onChange={(e) => setPreferredCurrency(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="SEK">SEK (Swedish Krona)</option>
              <option value="EUR">EUR (Euro)</option>
              <option value="USD">USD (US Dollar)</option>
              <option value="GBP">GBP (British Pound)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Birthday Date
            </label>
            <input
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        {saveError && (
          <div className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2">
            {saveError}
          </div>
        )}
        {saveMessage && (
          <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3 py-2 flex items-center space-x-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 transition cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Updating...' : 'Update Customer'}
        </button>
      </form>

      {/* Financial Totals & Account Statement */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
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
    </div>
  );
}
