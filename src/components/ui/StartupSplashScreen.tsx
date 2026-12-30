'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { fetchApi, withBasePath } from '@/lib/client-api';

const SPLASH_KEY = 'st_splash_done';

export function StartupSplashScreen() {
  const { user, selectedCompany, selectedFY, isLoading } = useApp();
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);
  const [progress, setProgress] = useState(12);
  const [statusText, setStatusText] = useState('Initializing Season Travels BMS...');
  const startedRef = useRef(false);

  const isLoginPage = pathname?.endsWith('/login');

  useEffect(() => {
    if (typeof window === 'undefined' || isLoginPage) return;
    if (sessionStorage.getItem(SPLASH_KEY)) return;
    setVisible(true);
  }, [isLoginPage]);

  useEffect(() => {
    if (!visible || isLoginPage) return;

    // Safety timeout so splash screen never blocks indefinitely
    const maxTimer = setTimeout(() => {
      sessionStorage.setItem(SPLASH_KEY, '1');
      setProgress(100);
      setFading(true);
      setTimeout(() => setVisible(false), 300);
    }, 8000);

    return () => clearTimeout(maxTimer);
  }, [visible, isLoginPage]);

  useEffect(() => {
    if (!visible || isLoginPage || isLoading) return;

    if (!user) {
      sessionStorage.setItem(SPLASH_KEY, '1');
      setVisible(false);
      return;
    }

    if (!selectedCompany?._id || startedRef.current) return;
    startedRef.current = true;

    const cid = selectedCompany._id;
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';

    const endpoints = [
      `/api/reports?companyId=${cid}&type=dashboard${fyQuery}`,
      `/api/invoices?companyId=${cid}`,
      `/api/quotations?companyId=${cid}`,
      `/api/bills?companyId=${cid}`,
      `/api/customers?companyId=${cid}`,
      `/api/vendors?companyId=${cid}`,
      `/api/items?companyId=${cid}`,
      `/api/items?action=logos&companyId=${cid}`,
    ];

    setStatusText(`Loading ${selectedCompany.name || 'branch'} data...`);
    setProgress(25);

    let completed = 0;
    const total = endpoints.length;

    Promise.allSettled(
      endpoints.map((url) =>
        fetchApi(url).finally(() => {
          completed += 1;
          const pct = Math.min(95, 25 + Math.round((completed / total) * 70));
          setProgress(pct);
          if (completed === Math.ceil(total / 2)) {
            setStatusText('Syncing invoices, quotes & items...');
          }
        })
      )
    ).then(() => {
      sessionStorage.setItem(SPLASH_KEY, '1');
      setProgress(100);
      setStatusText('Ready!');
      setTimeout(() => {
        setFading(true);
        setTimeout(() => setVisible(false), 300);
      }, 150);
    });
  }, [visible, isLoginPage, isLoading, user, selectedCompany?._id, selectedFY?._id]);

  if (!visible || isLoginPage) return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-slate-950 text-white transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-sm px-8 flex flex-col items-center text-center space-y-6">
        <div className="p-4 rounded-2xl bg-white/5 border border-white/10 shadow-2xl">
          <img
            src={withBasePath('/logo-dark.png')}
            alt="Season Travels"
            className="h-12 w-auto object-contain"
          />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-lg font-bold tracking-wide text-white">
            SEASON TRAVELS BMS
          </h1>
          <p className="text-xs text-slate-400">{statusText}</p>
        </div>

        <div className="w-full space-y-2">
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-400 to-indigo-500 rounded-full transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="text-[11px] font-mono text-slate-500">{progress}%</div>
        </div>
      </div>
    </div>
  );
}
