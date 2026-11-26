'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Plus, Building, Search, X, FileText } from 'lucide-react';
import Link from 'next/link';

export default function VendorsPage() {
  const { selectedCompany } = useApp();

  const getVendorsUrl = (searchTerm: string = '') => {
    if (!selectedCompany?._id) return '';
    return `/api/vendors?companyId=${selectedCompany._id}&search=${encodeURIComponent(searchTerm)}`;
  };

  const [vendors, setVendors] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached = getCachedData(`/api/vendors?companyId=${selectedCompany._id}&search=`) ||
                     getCachedData(`/api/vendors?companyId=${selectedCompany._id}`);
      return cached?.vendors || (Array.isArray(cached) ? cached : []);
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return !hasCachedApiData(`/api/vendors?companyId=${selectedCompany._id}&search=`) &&
             !hasCachedApiData(`/api/vendors?companyId=${selectedCompany._id}`);
    }
    return true;
  });
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<'AIRLINE' | 'CONSOLIDATOR' | 'GDS' | 'OTHER'>('CONSOLIDATOR');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [currency, setCurrency] = useState('SEK');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadVendors = async () => {
    const url = getVendorsUrl(search);
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setVendors(res.data?.vendors || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadVendors();
    if (selectedCompany?.defaultCurrency) {
      setCurrency(selectedCompany.defaultCurrency);
    }
  }, [selectedCompany, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCompany?._id) return;

    setSaving(true);
    const res = await fetchApi('/api/vendors', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        name,
        type,
        email,
        phone,
        accountNumber,
        currency,
      }),
    });

    if (res.success) {
      setModalOpen(false);
      setName('');
      setEmail('');
      setPhone('');
      setAccountNumber('');
      loadVendors();
    } else {
      setError(res.error || 'Failed to create vendor');
    }
    setSaving(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-8 space-y-6 flex-1 overflow-y-auto">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Building className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <span>Vendor & Supplier Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Airlines, ticket consolidators, GDS providers, and vendor payable balances
              </p>
            </div>

            <button
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Vendor</span>
            </button>
          </div>

          <div className="glass-panel p-4 rounded-xl flex items-center space-x-4">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search Vendor Name, Vendor ID, Email, Type..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-sky-500 shadow-sm"
              />
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
            </div>
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Vendor ID</th>
                  <th className="p-4">Vendor Name</th>
                  <th className="p-4">Type</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Phone</th>
                  <th className="p-4">Currency</th>
                  <th className="p-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">Loading vendors...</td>
                  </tr>
                ) : vendors.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 italic">No vendors registered.</td>
                  </tr>
                ) : (
                  vendors.map((v) => (
                    <tr key={v._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-mono font-bold text-purple-600 dark:text-purple-400">{v.vendorId}</td>
                      <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">{v.name}</td>
                      <td className="p-4">
                        <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded font-mono text-[10px] text-slate-700 dark:text-slate-300">
                          {v.type}
                        </span>
                      </td>
                      <td className="p-4 text-slate-600 dark:text-slate-300">{v.email}</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">{v.phone}</td>
                      <td className="p-4 font-mono text-emerald-600 dark:text-emerald-400 font-bold">{v.currency}</td>
                      <td className="p-4 text-center">
                        <Link
                          href={`/vendors/statement?vendorId=${v.vendorId}`}
                          className="px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-purple-600 dark:text-purple-400 text-[10px] font-semibold rounded-lg transition inline-flex items-center space-x-1 border border-slate-200 dark:border-slate-700"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Statement</span>
                        </Link>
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
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Register New Vendor</h3>
                  <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleCreate} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Vendor Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="Amadeus Scandinavia / Emirates Direct"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Vendor Type *</label>
                    <select
                      value={type}
                      onChange={(e: any) => setType(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="CONSOLIDATOR">Consolidator / Aggregator</option>
                      <option value="AIRLINE">Direct Airline</option>
                      <option value="GDS">GDS Provider (Amadeus/Sabre)</option>
                      <option value="OTHER">Other Supplier</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email *</label>
                      <input
                        type="email"
                        required
                        placeholder="tickets@vendor.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Phone *</label>
                      <input
                        type="text"
                        required
                        placeholder="+46 8 500 1200"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Account Number / IATA Ref</label>
                    <input
                      type="text"
                      placeholder="IATA-987123"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Creating...' : 'Register Vendor'}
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
