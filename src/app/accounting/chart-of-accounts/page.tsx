'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { BookOpen, Plus, Search, Edit2, Trash2, X } from 'lucide-react';

type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  ASSET: 'Assets',
  LIABILITY: 'Liability',
  EQUITY: 'Equity',
  INCOME: 'Income',
  EXPENSE: 'Expenses',
};

const ACCOUNT_TYPE_BADGE: Record<AccountType, string> = {
  ASSET: 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-800',
  LIABILITY: 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800',
  EQUITY: 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-800',
  INCOME: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800',
  EXPENSE: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800',
};

export default function ChartOfAccountsPage() {
  const { selectedCompany } = useApp();

  const getUrl = () => {
    if (!selectedCompany?._id) return '';
    return `/api/chart-of-accounts?companyId=${selectedCompany._id}`;
  };

  const [accounts, setAccounts] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return getCachedData(`/api/chart-of-accounts?companyId=${selectedCompany._id}`) || [];
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return !hasCachedApiData(`/api/chart-of-accounts?companyId=${selectedCompany._id}`);
    }
    return true;
  });

  const [typeFilter, setTypeFilter] = useState<'ALL' | AccountType>('ALL');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<any | null>(null);

  const [accountCode, setAccountCode] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('ASSET');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadAccounts = async () => {
    const url = getUrl();
    if (!url) return;
    if (!hasCachedApiData(url)) setLoading(true);
    const res = await fetchApi(url);
    if (res.success) {
      setAccounts(res.data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAccounts();
  }, [selectedCompany]);

  const openCreateModal = () => {
    setEditingAccount(null);
    setAccountCode('');
    setAccountName('');
    setAccountType('ASSET');
    setDescription('');
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (acc: any) => {
    setEditingAccount(acc);
    setAccountCode(acc.accountCode || '');
    setAccountName(acc.accountName || '');
    setAccountType(acc.accountType || 'ASSET');
    setDescription(acc.description || '');
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?._id) return;
    if (!accountName.trim()) {
      setError('Account Name is required.');
      return;
    }

    setSaving(true);
    setError('');
    const res = await fetchApi('/api/chart-of-accounts', {
      method: editingAccount ? 'PUT' : 'POST',
      body: JSON.stringify({
        ...(editingAccount ? { _id: editingAccount._id } : { companyId: selectedCompany._id }),
        accountCode: accountCode.trim(),
        accountName: accountName.trim(),
        accountType,
        description: description.trim(),
      }),
    });
    setSaving(false);

    if (res.success) {
      setModalOpen(false);
      loadAccounts();
    } else {
      setError(res.error || 'Failed to save account');
    }
  };

  const handleDelete = async (acc: any) => {
    if (!confirm(`Delete account "${acc.accountName}"?`)) return;
    const res = await fetchApi(`/api/chart-of-accounts?id=${acc._id}`, { method: 'DELETE' });
    if (res.success) {
      setAccounts((prev) => prev.filter((a) => a._id !== acc._id));
    } else {
      alert(res.error || 'Failed to delete account');
    }
  };

  const filteredAccounts = accounts.filter((acc) => {
    if (typeFilter !== 'ALL' && acc.accountType !== typeFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        String(acc.accountName || '').toLowerCase().includes(q) ||
        String(acc.accountCode || '').toLowerCase().includes(q) ||
        String(acc.description || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <BookOpen className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Chart of Accounts</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Manage Assets, Liabilities, Equity, Income, and Expense accounts for {selectedCompany?.name}
              </p>
            </div>

            <button
              onClick={openCreateModal}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer self-start"
            >
              <Plus className="w-4 h-4" />
              <span>New Account</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by account name, code, or description..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    typeFilter === t
                      ? 'bg-sky-500 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {t === 'ALL' ? 'All' : ACCOUNT_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Code</th>
                  <th className="p-4">Account Name</th>
                  <th className="p-4">Account Type</th>
                  <th className="p-4">Description</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400">Loading accounts...</td>
                  </tr>
                ) : filteredAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 italic">
                      No accounts found. Click &quot;New Account&quot; to create one.
                    </td>
                  </tr>
                ) : (
                  filteredAccounts.map((acc) => {
                    const t = (acc.accountType || 'ASSET') as AccountType;
                    return (
                      <tr key={acc._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                        <td className="p-4 font-mono font-semibold text-slate-500 dark:text-slate-400">
                          {acc.accountCode || '-'}
                        </td>
                        <td className="p-4 font-bold text-slate-900 dark:text-slate-100">
                          {acc.accountName}
                        </td>
                        <td className="p-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${ACCOUNT_TYPE_BADGE[t]}`}>
                            {ACCOUNT_TYPE_LABELS[t] || t}
                          </span>
                        </td>
                        <td className="p-4 text-slate-600 dark:text-slate-300">
                          {acc.description || '-'}
                        </td>
                        <td className="p-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(acc)}
                              className="p-1.5 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition cursor-pointer"
                              title="Edit Account"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(acc)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                              title="Delete Account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

          {modalOpen && (
            <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {editingAccount ? 'Edit Account' : 'New Chart Account'}
                  </h3>
                  <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleSave} className="space-y-3">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-1">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Code</label>
                      <input
                        type="text"
                        placeholder="e.g. 1000"
                        value={accountCode}
                        onChange={(e) => setAccountCode(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Account Type *</label>
                      <select
                        value={accountType}
                        onChange={(e) => setAccountType(e.target.value as AccountType)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      >
                        <option value="ASSET">Assets</option>
                        <option value="LIABILITY">Liability</option>
                        <option value="EQUITY">Equity</option>
                        <option value="INCOME">Income</option>
                        <option value="EXPENSE">Expenses</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Account Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bank Account, Share Capital, Ticket Sales, Office Rent"
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                    <textarea
                      rows={3}
                      placeholder="Describe what this account tracks..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : editingAccount ? 'Save Changes' : 'Create Account'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
