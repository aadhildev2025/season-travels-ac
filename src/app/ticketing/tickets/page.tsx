'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { exportToExcel } from '@/lib/excel-export';
import { Plus, Search, Download, Ticket as TicketIcon } from 'lucide-react';

export default function TicketsListPage() {
  const { selectedCompany, selectedFY } = useApp();

  const getTicketsUrl = (searchTerm: string = '') => {
    if (!selectedCompany?._id) return '';
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    return `/api/tickets?companyId=${selectedCompany._id}${fyQuery}&search=${encodeURIComponent(searchTerm)}`;
  };

  const [tickets, setTickets] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return getCachedData(`/api/tickets?companyId=${selectedCompany._id}${fyQuery}&search=`) ||
             getCachedData(`/api/tickets?companyId=${selectedCompany._id}`) || [];
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/tickets?companyId=${selectedCompany._id}${fyQuery}&search=`) &&
             !hasCachedApiData(`/api/tickets?companyId=${selectedCompany._id}`);
    }
    return true;
  });
  const [search, setSearch] = useState('');

  const loadTickets = async () => {
    const url = getTicketsUrl(search);
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setTickets(res.data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadTickets();
  }, [selectedCompany, selectedFY, search]);

  const handleExportExcel = () => {
    const data = tickets.map(t => ({
      'Ticket Number': t.ticketNumber,
      'PNR': t.pnr,
      'Passenger': t.passengerName,
      'Issue Date': t.issueDate,
      'Travel Date': t.travelDate,
      'Currency': t.currency,
      'Vendor Cost': t.vendorCost,
      'Selling Price': t.sellingPrice,
      'Profit': t.profit,
      'Status': t.status,
    }));
    exportToExcel(`Tickets_${selectedCompany?.code}_${selectedFY?.yearLabel || 'All'}`, 'Tickets', data);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <TicketIcon className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Air Ticket Sales Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                View tickets, vendor costs, selling prices, and profit calculations for {selectedCompany?.name}
              </p>
            </div>

            <div className="flex items-center space-x-3">
              <button
                onClick={handleExportExcel}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 flex items-center space-x-2 transition shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Excel</span>
              </button>

              <Link
                href="/ticketing/new"
                className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New Ticket Sale</span>
              </Link>
            </div>
          </div>

          {/* Search Filter */}
          <div className="glass-panel p-4 rounded-xl flex items-center space-x-4">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search Ticket #, PNR, Passenger Name, Customer ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-sky-500 shadow-sm"
              />
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
            </div>
          </div>

          {/* Tickets Table */}
          <div className="glass-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-4">Ticket Number</th>
                    <th className="p-4">PNR</th>
                    <th className="p-4">Passenger Name</th>
                    <th className="p-4">Issue Date</th>
                    <th className="p-4">Travel Date</th>
                    <th className="p-4 text-right">Vendor Cost</th>
                    <th className="p-4 text-right">Selling Price</th>
                    <th className="p-4 text-right">Profit</th>
                    <th className="p-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-400">Loading tickets...</td>
                    </tr>
                  ) : tickets.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-400 italic">No ticket sales found for this company and financial year.</td>
                    </tr>
                  ) : (
                    tickets.map((t) => (
                      <tr key={t._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                        <td className="p-4 font-mono font-bold text-sky-600 dark:text-sky-400">{t.ticketNumber}</td>
                        <td className="p-4 font-mono text-emerald-600 dark:text-emerald-400 font-bold">{t.pnr}</td>
                        <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">{t.passengerName}</td>
                        <td className="p-4 text-slate-500 dark:text-slate-400">{t.issueDate}</td>
                        <td className="p-4 text-slate-500 dark:text-slate-400">{t.travelDate}</td>
                        <td className="p-4 text-right font-mono text-slate-600 dark:text-slate-400">{t.currency} {t.vendorCost.toLocaleString()}</td>
                        <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{t.currency} {t.sellingPrice.toLocaleString()}</td>
                        <td className="p-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {t.currency} {t.profit.toLocaleString()}
                        </td>
                        <td className="p-4 text-center">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            t.status === 'ISSUED' ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}>
                            {t.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
