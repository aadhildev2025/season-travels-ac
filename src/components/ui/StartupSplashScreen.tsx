'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { fetchApi, withBasePath } from '@/lib/client-api';
import {
  getBranchSnapshotEndpoints,
  loadSnapshotFromOneCom,
  saveSnapshotToOneCom,
} from '@/lib/onecom-sync';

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
    const fyId = selectedFY?._id;
    const endpoints = getBranchSnapshotEndpoints(cid, fyId);

    const finishSplash = () => {
      sessionStorage.setItem(SPLASH_KEY, '1');
      setProgress(100);
      setStatusText('Ready!');
      setTimeout(() => {
        setFading(true);
        setTimeout(() => setVisible(false), 250);
      }, 120);
    };

    const syncLiveInBackground = () => {
      const freshMap: Record<string, any> = {};
      Promise.allSettled(
        endpoints.map((url) =>
          fetchApi(url).then((res) => {
            if (res && res.success) {
              freshMap[url] = res;
              if (url.includes('/api/items?action=logos') && res.data) {
                try {
                  localStorage.setItem(`st_item_logos_${cid}`, JSON.stringify(res.data));
                } catch {}
              }
            }
          })
        )
      ).then(() => {
        if (Object.keys(freshMap).length > 0) {
          saveSnapshotToOneCom(cid, freshMap);
        }
      });
    };

    (async () => {
      setStatusText(`Loading ${selectedCompany.name || 'branch'} from One.com...`);
      setProgress(35);

      const loadedFromOneCom = await loadSnapshotFromOneCom(cid);
      if (loadedFromOneCom) {
        // Instant startup from One.com PHP snapshot; refresh live DB & re-sync in background
        syncLiveInBackground();
        finishSplash();
        return;
      }

      setStatusText(`Loading ${selectedCompany.name || 'branch'} data...`);
      let completed = 0;
      const total = endpoints.length;
      const freshMap: Record<string, any> = {};

      await Promise.allSettled(
        endpoints.map((url) =>
          fetchApi(url)
            .then((res) => {
              if (res && res.success) freshMap[url] = res;
            })
            .finally(() => {
              completed += 1;
              const pct = Math.min(95, 35 + Math.round((completed / total) * 60));
              setProgress(pct);
              if (completed === Math.ceil(total / 2)) {
                setStatusText('Syncing invoices, quotes & items...');
              }
            })
        )
      );

      if (Object.keys(freshMap).length > 0) {
        saveSnapshotToOneCom(cid, freshMap);
      }
      finishSplash();
    })();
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
            src={withBasePath('/splash-logo.png')}
            alt="Season Travels"
            className="h-10 w-auto object-contain"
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
