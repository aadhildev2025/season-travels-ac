'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Calendar, Plus, Lock, Unlock, X } from 'lucide-react';

export default function FinancialYearsPage() {
  const { selectedCompany, refreshData } = useApp();

  const getFYUrl = () => {
    if (!selectedCompany?._id) return '';
    return `/api/financial-years?companyId=${selectedCompany._id}`;
  };

  const [financialYears, setFinancialYears] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return getCachedData(`/api/financial-years?companyId=${selectedCompany._id}`) || [];
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return !hasCachedApiData(`/api/financial-years?companyId=${selectedCompany._id}`);
    }
    return true;
  });
  const [modalOpen, setModalOpen] = useState(false);

  const [yearLabel, setYearLabel] = useState('');
  const [startDate, setStartDate] = useState(`${new Date().getFullYear()}-01-01`);
  const [endDate, setEndDate] = useState(`${new Date().getFullYear()}-12-31`);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadFYs = async () => {
    const url = getFYUrl();
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setFinancialYears(res.data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadFYs();
  }, [selectedCompany]);

  const handleToggleClose = async (fy: any) => {
    const nextStatus = fy.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    const confirmMsg = nextStatus === 'CLOSED'
      ? `Are you sure you want to CLOSE Financial Year ${fy.yearLabel}? Invoices and Tickets under this FY will be permanently locked against modifications (Section 42).`
      : `Re-open Financial Year ${fy.yearLabel}?`;

    if (!window.confirm(confirmMsg)) return;

    const res = await fetchApi('/api/financial-years', {
      method: 'PATCH',
      body: JSON.stringify({
        financialYearId: fy._id,
        status: nextStatus,
      }),
    });

    if (res.success) {
      loadFYs();
      refreshData();
    } else {
      alert(`Error updating FY: ${res.error}`);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?._id) return;

    setSaving(true);
    setError('');

    const res = await fetchApi('/api/financial-years', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        yearLabel,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
      }),
    });

    if (res.success) {
      setModalOpen(false);
      setYearLabel('');
      loadFYs();
      refreshData();
    } else {
      setError(res.error || 'Failed to create financial year');
    }
    setSaving(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Calendar className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span>Financial Year Control & Data Retention</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Manage financial periods, historical reporting, and closed-year audit protection for {selectedCompany?.name}
              </p>
            </div>

            <button
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Financial Year</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {financialYears.map((fy) => (
              <div key={fy._id} className="glass-card p-6 rounded-2xl space-y-4 relative">
                <div className="flex justify-between items-center">
                  <span className="text-xl font-bold text-slate-900 dark:text-white font-mono">FY {fy.yearLabel}</span>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center space-x-1 ${
                    fy.status === 'CLOSED' ? 'bg-red-500/20 text-red-600 dark:text-red-400' : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                  }`}>
                    {fy.status === 'CLOSED' ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    <span>{fy.status}</span>
                  </span>
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
                  <div>Start Date: <span className="text-slate-800 dark:text-slate-200 font-mono">{fy.startDate.split('T')[0]}</span></div>
                  <div>End Date: <span className="text-slate-800 dark:text-slate-200 font-mono">{fy.endDate.split('T')[0]}</span></div>
                  {fy.closedAt && <div className="text-[10px] text-red-600 dark:text-red-400">Closed On: {new Date(fy.closedAt).toLocaleDateString()}</div>}
                </div>

                <button
                  onClick={() => handleToggleClose(fy)}
                  className={`w-full py-2 rounded-xl text-xs font-semibold transition border ${
                    fy.status === 'OPEN'
                      ? 'border-red-500/30 text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/20'
                      : 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20'
                  }`}
                >
                  {fy.status === 'OPEN' ? 'Close Financial Year 🔒' : 'Re-open Financial Year 🔓'}
                </button>
              </div>
            ))}
          </div>

          {modalOpen && (
            <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Create Financial Year</h3>
                  <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleCreate} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Financial Year Label *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 2027"
                      value={yearLabel}
                      onChange={(e) => setYearLabel(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Start Date *</label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">End Date *</label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Creating...' : 'Create Financial Year'}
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
