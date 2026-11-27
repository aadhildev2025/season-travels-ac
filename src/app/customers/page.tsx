'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Plus, Users, Search, X, FileText, Trash2, AlertTriangle, CheckCircle2, User, Building, Mail, Phone, MapPin } from 'lucide-react';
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
  const [selectedCustomerForAction, setSelectedCustomerForAction] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('Sweden');
  const [preferredCurrency, setPreferredCurrency] = useState('SEK');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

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

  const handleDeleteCustomer = async (customer: any) => {
    if (!customer?._id) return;
    setDeleting(true);
    try {
      const res = await fetchApi(`/api/customers?id=${customer._id}`, {
        method: 'DELETE',
      });

      if (res.success) {
        showNotification(`✓ Customer "${customer.displayName || customer.fullName || customer.customerId}" removed successfully`, 'success');
        setSelectedCustomerForAction(null);
        await loadCustomers();
      } else {
        showNotification(res.error || 'Failed to remove customer', 'error');
      }
    } catch (err: any) {
      showNotification(err.message || 'Failed to remove customer', 'error');
    } finally {
      setDeleting(false);
    }
  };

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
          {notification && (
            <div
              className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center space-x-2.5 px-5 py-3 rounded-2xl shadow-xl text-xs font-semibold backdrop-blur transition-all duration-300 animate-in fade-in slide-in-from-top-4 ${
                notification.type === 'success'
                  ? 'bg-emerald-600/95 text-white shadow-emerald-500/20'
                  : 'bg-rose-600/95 text-white shadow-rose-500/20'
              }`}
            >
              {notification.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-200" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-200" />
              )}
              <span>{notification.message}</span>
              <button
                onClick={() => setNotification(null)}
                className="ml-2 hover:opacity-75 text-white/80"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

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
                    <tr
                      key={c._id}
                      onClick={() => setSelectedCustomerForAction(c)}
                      className="hover:bg-sky-50/60 dark:hover:bg-slate-800/60 transition cursor-pointer group"
                    >
                      <td className="p-4 font-mono font-bold text-sky-600 dark:text-sky-400 group-hover:underline">
                        {c.customerId}
                      </td>
                      <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">
                        {c.displayName || c.fullName}
                      </td>
                      <td className="p-4 text-slate-600 dark:text-slate-300">
                        {c.companyName || 'N/A'}
                      </td>
                      <td className="p-4 text-slate-600 dark:text-slate-300">
                        {c.email}
                      </td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">
                        {c.mobile}
                      </td>
                      <td className="p-4 font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                        {c.preferredCurrency}
                      </td>
                      <td className="p-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center space-x-2">
                          <Link
                            href={`/customers/statement?customerId=${c.customerId}`}
                            className="px-3 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-600 dark:text-sky-400 text-[10px] font-semibold rounded-lg transition inline-flex items-center space-x-1 border border-slate-200 dark:border-slate-700"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Statement</span>
                          </Link>
                          <button
                            onClick={() => setSelectedCustomerForAction(c)}
                            title="Remove Customer"
                            className="px-2 py-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition inline-flex items-center space-x-1 text-[10px] font-semibold border border-transparent hover:border-rose-200 dark:hover:border-rose-900/40 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Remove / View Customer Modal */}
          {selectedCustomerForAction && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-md space-y-5 shadow-2xl">
                <div className="flex justify-between items-start">
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-100 dark:border-sky-800/50 flex items-center justify-center text-sky-600 dark:text-sky-400 font-bold text-sm">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {selectedCustomerForAction.displayName || selectedCustomerForAction.fullName}
                        </h3>
                      </div>
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800 inline-block mt-1">
                        {selectedCustomerForAction.customerId}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedCustomerForAction(null)}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Customer Type</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {selectedCustomerForAction.customerType || 'INDIVIDUAL'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Company</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {selectedCustomerForAction.companyName || 'N/A'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                    <div>
                      <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Email</span>
                      <span className="text-slate-700 dark:text-slate-300 font-mono text-[11px] truncate block">
                        {selectedCustomerForAction.email || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Mobile</span>
                      <span className="text-slate-700 dark:text-slate-300 font-mono text-[11px] block">
                        {selectedCustomerForAction.mobile || 'N/A'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
                    <div>
                      <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Currency</span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {selectedCustomerForAction.preferredCurrency || 'SEK'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Address</span>
                      <span className="text-slate-700 dark:text-slate-300 truncate block">
                        {selectedCustomerForAction.address || 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Warning Alert */}
                <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-2xl flex items-start space-x-3 text-xs text-rose-800 dark:text-rose-300">
                  <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-rose-900 dark:text-rose-200">Remove this customer?</p>
                    <p className="text-[11px] text-rose-700 dark:text-rose-400 mt-0.5">
                      Are you sure you want to remove <strong>{selectedCustomerForAction.displayName || selectedCustomerForAction.fullName}</strong>? This action will remove them from your directory.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <Link
                    href={`/customers/statement?customerId=${selectedCustomerForAction.customerId}`}
                    className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-600 dark:text-sky-400 font-semibold text-xs rounded-xl transition inline-flex items-center space-x-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Statement</span>
                  </Link>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setSelectedCustomerForAction(null)}
                      className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium text-xs rounded-xl transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleDeleteCustomer(selectedCustomerForAction)}
                      disabled={deleting}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-semibold text-xs rounded-xl shadow-sm shadow-rose-600/20 flex items-center space-x-1.5 transition disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{deleting ? 'Removing...' : 'Remove Customer'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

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
