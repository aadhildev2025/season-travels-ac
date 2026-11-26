'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { ShieldCheck } from 'lucide-react';

export default function AuditLogsPage() {
  const { selectedCompany } = useApp();

  const getLogsUrl = () => {
    if (!selectedCompany?._id) return '';
    return `/api/admin/audit-logs?companyId=${selectedCompany._id}`;
  };

  const [logs, setLogs] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return getCachedData(`/api/admin/audit-logs?companyId=${selectedCompany._id}`) || [];
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return !hasCachedApiData(`/api/admin/audit-logs?companyId=${selectedCompany._id}`);
    }
    return true;
  });

  const loadLogs = async () => {
    const url = getLogsUrl();
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setLogs(res.data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadLogs();
  }, [selectedCompany]);

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-8 space-y-6 flex-1 overflow-y-auto">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <ShieldCheck className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              <span>System Audit Trail & Security Logs</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Immutable audit logging of user actions, entity creations, payments, refunds, and financial year closes (Section 51)
            </p>
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Timestamp</th>
                  <th className="p-4">User</th>
                  <th className="p-4">Action</th>
                  <th className="p-4">Module</th>
                  <th className="p-4">Details / Payload</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 dark:text-slate-500">Loading audit trail...</td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 dark:text-slate-500 italic">No audit records logged yet.</td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                        {new Date(l.timestamp).toLocaleString()}
                      </td>
                      <td className="p-4 font-semibold text-slate-800 dark:text-slate-200">{l.userName}</td>
                      <td className="p-4 font-mono font-bold text-sky-600 dark:text-sky-400">{l.action}</td>
                      <td className="p-4 font-mono text-slate-500 dark:text-slate-400">{l.module}</td>
                      <td className="p-4 font-mono text-[10px] text-slate-600 dark:text-slate-300 max-w-xs truncate">
                        {JSON.stringify(l.newValues || l.oldValues || {})}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </main>
      </div>
    </div>
  );
}
