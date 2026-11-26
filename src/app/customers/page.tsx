'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Plus, Users, Search, X, FileText } from 'lucide-react';
import Link from 'next/link';

export default function CustomersPage() {
  const { selectedCompany } = useApp();

  const getCustomersUrl = (searchTerm: string = '') => {
    if (!selectedCompany?._id) return '';
    return `/api/customers?companyId=${selectedCompany._id}&search=${encodeURIComponent(searchTerm)}`;
  };

  const [customers, setCustomers] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached = getCachedData(`/api/customers?companyId=${selectedCompany._id}&search=`) ||
                     getCachedData(`/api/customers?companyId=${selectedCompany._id}`);
      return cached?.customers || (Array.isArray(cached) ? cached : []);
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return !hasCachedApiData(`/api/customers?companyId=${selectedCompany._id}&search=`) &&
             !hasCachedApiData(`/api/customers?companyId=${selectedCompany._id}`);
    }
    return true;
  });
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('Sweden');
  const [preferredCurrency, setPreferredCurrency] = useState('SEK');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadCustomers = async () => {
    const url = getCustomersUrl(search);
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setCustomers(res.data?.customers || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadCustomers();
    if (selectedCompany?.defaultCurrency) {
      setPreferredCurrency(selectedCompany.defaultCurrency);
    }
  }, [selectedCompany, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCompany?._id) return;

    setSaving(true);
    const res = await fetchApi('/api/customers', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        fullName,
        companyName,
        email,
        mobile,
        address,
        country,
        preferredCurrency,
      }),
    });

    if (res.success) {
      setModalOpen(false);
      setFullName('');
      setCompanyName('');
      setEmail('');
      setMobile('');
      setAddress('');
      loadCustomers();
    } else {
      setError(res.error || 'Failed to create customer');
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
                <Users className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Customer Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Client directory, contact details, and account statements for {selectedCompany?.name}
              </p>
            </div>

            <button
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Customer</span>
            </button>
          </div>

          <div className="glass-panel p-4 rounded-xl flex items-center space-x-4">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search Customer Name, Company, Email, Mobile..."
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
                  <th className="p-4">Customer ID</th>
                  <th className="p-4">Full Name</th>
                  <th className="p-4">Company Name</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Mobile</th>
                  <th className="p-4">Currency</th>
                  <th className="p-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">Loading customers...</td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 italic">No customers found.</td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-mono font-bold text-sky-600 dark:text-sky-400">{c.customerId}</td>
                      <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">{c.fullName}</td>
                      <td className="p-4 text-slate-600 dark:text-slate-300">{c.companyName || 'N/A'}</td>
                      <td className="p-4 text-slate-600 dark:text-slate-300">{c.email}</td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">{c.mobile}</td>
                      <td className="p-4 font-mono text-emerald-600 dark:text-emerald-400 font-bold">{c.preferredCurrency}</td>
                      <td className="p-4 text-center">
                        <Link
                          href={`/customers/statement?customerId=${c.customerId}`}
                          className="px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-600 dark:text-sky-400 text-[10px] font-semibold rounded-lg transition inline-flex items-center space-x-1 border border-slate-200 dark:border-slate-700"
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
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Create New Customer</h3>
                  <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleCreate} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="Lars Anders Svensson"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Company Name (Optional)</label>
                    <input
                      type="text"
                      placeholder="Nordic Travel Group AB"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email *</label>
                      <input
                        type="email"
                        required
                        placeholder="lars@nordic.se"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Mobile *</label>
                      <input
                        type="text"
                        required
                        placeholder="+46 70 123 4567"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Address *</label>
                    <input
                      type="text"
                      required
                      placeholder="Sveavägen 44, Stockholm"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Creating...' : 'Create Customer'}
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
