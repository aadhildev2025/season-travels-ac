'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Globe, Plus, X, RefreshCw, Sparkles, Check, Trash2 } from 'lucide-react';

const ALL_WORLD_CURRENCIES = [
  // Major World Currencies
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'AU$' },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$' },

  // Nordic & European Currencies
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr' },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr.' },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr' },
  { code: 'ISK', name: 'Icelandic Króna', symbol: 'kr' },
  { code: 'PLN', name: 'Polish Zloty', symbol: 'zł' },
  { code: 'CZK', name: 'Czech Koruna', symbol: 'Kč' },
  { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft' },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺' },

  // Middle East & Gulf (Key travel/airlines hubs)
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR' },
  { code: 'QAR', name: 'Qatari Riyal', symbol: 'QAR' },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KWD' },
  { code: 'BHD', name: 'Bahraini Dinar', symbol: 'BHD' },
  { code: 'OMR', name: 'Omani Rial', symbol: 'OMR' },
  { code: 'JOD', name: 'Jordanian Dinar', symbol: 'JOD' },

  // South Asia & Asia Pacific
  { code: 'LKR', name: 'Sri Lankan Rupee', symbol: 'Rs' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'PKR', name: 'Pakistani Rupee', symbol: 'Rs' },
  { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM' },
  { code: 'THB', name: 'Thai Baht', symbol: '฿' },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp' },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩' },

  // Americas & Africa
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'Mex$' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R' },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£' },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh' },
  { code: 'MAD', name: 'Moroccan Dirham', symbol: 'MAD' },
];

export default function ExchangeRatesPage() {
  const { selectedCompany } = useApp();

  const getRatesUrl = () => {
    if (!selectedCompany?._id) return '';
    return `/api/exchange-rates?companyId=${selectedCompany._id}`;
  };

  const [rates, setRates] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached = getCachedData(`/api/exchange-rates?companyId=${selectedCompany._id}`);
      return cached?.rates || (Array.isArray(cached) ? cached : []);
    }
    return [];
  });
  const [currencies, setCurrencies] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached = getCachedData(`/api/exchange-rates?companyId=${selectedCompany._id}`);
      return cached?.currencies || [];
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return !hasCachedApiData(`/api/exchange-rates?companyId=${selectedCompany._id}`);
    }
    return true;
  });
  const [modalOpen, setModalOpen] = useState(false);

  const [fromCurrency, setFromCurrency] = useState('USD');
  const [toCurrency, setToCurrency] = useState('SEK');
  const [rate, setRate] = useState<number | string>(10.25);
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().split('T')[0]);
  const [isLiveRate, setIsLiveRate] = useState(false);
  const [fetchingLive, setFetchingLive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notification, setNotification] = useState('');

  const loadData = async () => {
    const url = getRatesUrl();
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setRates(res.data?.rates || []);
      setCurrencies(res.data?.currencies || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
    if (selectedCompany?.defaultCurrency) {
      setToCurrency(selectedCompany.defaultCurrency);
      if (fromCurrency === selectedCompany.defaultCurrency) {
        setFromCurrency(selectedCompany.defaultCurrency === 'SEK' ? 'USD' : 'SEK');
      }
    }
  }, [selectedCompany]);

  // Fetch live rate automatically whenever user changes From or To currency in modal
  const fetchLiveRate = async (from: string, to: string) => {
    if (!from || !to) return;
    if (from === to) {
      setRate(1);
      setIsLiveRate(true);
      return;
    }
    setFetchingLive(true);
    try {
      const res = await fetchApi(`/api/exchange-rates?live=true&from=${from}&to=${to}`);
      if (res.success && res.data?.rate != null) {
        const rawRate = Number(res.data.rate);
        // Round to 4 decimal places for clean readable market rates
        const cleanRate = rawRate < 0.01 ? Number(rawRate.toFixed(6)) : Number(rawRate.toFixed(4));
        setRate(cleanRate);
        setIsLiveRate(true);
      }
    } catch (e) {
      console.error('Failed to auto-fetch exchange rate:', e);
    } finally {
      setFetchingLive(false);
    }
  };

  useEffect(() => {
    if (modalOpen && fromCurrency && toCurrency) {
      fetchLiveRate(fromCurrency, toCurrency);
    }
  }, [fromCurrency, toCurrency, modalOpen]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?._id) return;

    setSaving(true);
    const res = await fetchApi('/api/exchange-rates', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        fromCurrency,
        toCurrency,
        rate: Number(rate),
        effectiveDate,
        source: isLiveRate ? 'Live Market Rate' : 'Manual Entry',
      }),
    });

    if (res.success) {
      setModalOpen(false);
      setNotification(`Saved rate: 1 ${fromCurrency} = ${rate} ${toCurrency}`);
      setTimeout(() => setNotification(''), 4000);
      loadData();
    } else {
      alert(`Error saving rate: ${res.error}`);
    }
    setSaving(false);
  };

  const handleDelete = async (rateId: string, pairText: string) => {
    if (!window.confirm(`Are you sure you want to remove the exchange rate for ${pairText}?`)) return;
    setDeletingId(rateId);
    try {
      const res = await fetchApi(`/api/exchange-rates?id=${rateId}`, {
        method: 'DELETE',
      });
      if (res.success) {
        setNotification(`Removed rate: ${pairText}`);
        setTimeout(() => setNotification(''), 4000);
        loadData();
      } else {
        alert(`Failed to delete rate: ${res.error}`);
      }
    } catch (e) {
      alert('Failed to delete exchange rate.');
    } finally {
      setDeletingId(null);
    }
  };

  const currencyOptions = React.useMemo(() => {
    const map = new Map<string, { code: string; name: string; symbol?: string }>();
    ALL_WORLD_CURRENCIES.forEach((c) => map.set(c.code, c));
    if (currencies && Array.isArray(currencies)) {
      currencies.forEach((c: any) => {
        if (c?.code) {
          map.set(c.code, { code: c.code, name: c.name || c.code, symbol: c.symbol });
        }
      });
    }
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [currencies]);

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-8 space-y-6 flex-1 overflow-y-auto">
          {notification && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs rounded-xl flex items-center space-x-2">
              <Check className="w-4 h-4" />
              <span>{notification}</span>
            </div>
          )}

          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Globe className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Multi-Currency Exchange Rates</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Configure rates for SEK, DKK, EUR, LKR, USD (Historical rates preserved at transaction time)
              </p>
            </div>

            <button
              onClick={() => {
                setModalOpen(true);
                if (fromCurrency && toCurrency) {
                  fetchLiveRate(fromCurrency, toCurrency);
                }
              }}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Exchange Rate</span>
            </button>
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">From Currency</th>
                  <th className="p-4">To Base Currency</th>
                  <th className="p-4 font-mono">Conversion Rate</th>
                  <th className="p-4">Source</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 dark:text-slate-500">Loading exchange rates...</td>
                  </tr>
                ) : rates.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 dark:text-slate-500 italic">No exchange rates configured.</td>
                  </tr>
                ) : (
                  rates.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-bold text-sky-600 dark:text-sky-400">
                        <div className="flex items-center space-x-2">
                          <CountryFlag code={r.fromCurrency} size="sm" />
                          <span>{r.fromCurrency}</span>
                        </div>
                      </td>
                      <td className="p-4 font-bold text-emerald-600 dark:text-emerald-400">
                        <div className="flex items-center space-x-2">
                          <CountryFlag code={r.toCurrency} size="sm" />
                          <span>{r.toCurrency}</span>
                        </div>
                      </td>
                      <td className="p-4 font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                        1 {r.fromCurrency} = {r.rate} {r.toCurrency}
                      </td>
                      <td className="p-4">
                        {r.source === 'Live Market Rate' ? (
                          <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                            <Sparkles className="w-2.5 h-2.5 text-emerald-500" />
                            <span>Live Market Rate</span>
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">{r.source || 'Manual Entry'}</span>
                        )}
                      </td>
                      <td className="p-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(r._id, `1 ${r.fromCurrency} = ${r.rate} ${r.toCurrency}`)}
                          disabled={deletingId === r._id}
                          className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-40"
                          title="Delete exchange rate"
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

          {/* Add Exchange Rate Modal */}
          {modalOpen && (
            <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <div className="flex items-center space-x-2">
                    <Sparkles className="w-4 h-4 text-sky-500" />
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Add Exchange Rate</h3>
                  </div>
                  <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select which currency to convert. The real-time market exchange rate is calculated automatically!
                </p>

                <form onSubmit={handleCreate} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">From Currency *</label>
                      <select
                        value={fromCurrency}
                        onChange={(e) => {
                          setFromCurrency(e.target.value);
                          setIsLiveRate(false);
                        }}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-sky-500"
                      >
                        {currencyOptions.map((c: any) => (
                          <option key={c.code} value={c.code}>
                            {c.code} ({c.name || c.code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">To Base Currency *</label>
                      <select
                        value={toCurrency}
                        onChange={(e) => {
                          setToCurrency(e.target.value);
                          setIsLiveRate(false);
                        }}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-emerald-600 dark:text-emerald-400 font-bold focus:outline-none focus:border-emerald-500"
                      >
                        {currencyOptions.map((c: any) => (
                          <option key={c.code} value={c.code}>
                            {c.code} ({c.name || c.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold mb-1">
                      <label className="text-slate-700 dark:text-slate-300">Conversion Rate *</label>
                      {fetchingLive ? (
                        <span className="flex items-center space-x-1 text-sky-500 text-[11px] font-normal">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          <span>Fetching market rate...</span>
                        </span>
                      ) : isLiveRate ? (
                        <span className="flex items-center space-x-1 text-emerald-600 dark:text-emerald-400 text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800/60">
                          <Sparkles className="w-3 h-3 text-emerald-500" />
                          <span>Live Rate Auto-filled</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fetchLiveRate(fromCurrency, toCurrency)}
                          className="text-sky-500 hover:text-sky-600 text-[11px] flex items-center space-x-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Fetch Live Rate</span>
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        required
                        step="any"
                        value={rate}
                        onChange={(e) => {
                          setRate(e.target.value);
                          setIsLiveRate(false);
                        }}
                        placeholder="0.00"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono font-bold focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                      <span>
                        Rate: <strong className="text-slate-700 dark:text-slate-300 font-mono">1 {fromCurrency} = {rate} {toCurrency}</strong>
                      </span>
                      {Number(rate) > 0 && (
                        <span className="text-slate-400 font-mono text-[10px]">
                          (1 {toCurrency} ≈ {(1 / Number(rate)).toFixed(4)} {fromCurrency})
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                      💡 Daily interbank benchmark. You can freely edit this rate to match Google or your bank.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={saving || fetchingLive}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Exchange Rate'}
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
