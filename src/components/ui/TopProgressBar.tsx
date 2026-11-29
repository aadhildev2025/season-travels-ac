'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

let globalStartProgress: (() => void) | null = null;
let globalCompleteProgress: (() => void) | null = null;

export function startNavigationProgress() {
  if (globalStartProgress) globalStartProgress();
}

export function completeNavigationProgress() {
  if (globalCompleteProgress) globalCompleteProgress();
}

export function TopProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer1: NodeJS.Timeout;
    let timer2: NodeJS.Timeout;
    let timer3: NodeJS.Timeout;

    const start = () => {
      setVisible(true);
      setProgress(25);
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);

      timer1 = setTimeout(() => {
        setProgress(65);
      }, 100);

      timer2 = setTimeout(() => {
        setProgress(85);
      }, 300);

      timer3 = setTimeout(() => {
        setProgress(95);
      }, 1000);
    };

    const complete = () => {
      setProgress(100);
      const hideTimer = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 200);
      return () => clearTimeout(hideTimer);
    };

    globalStartProgress = start;
    globalCompleteProgress = complete;

    // Listen to global click on links for instant feedback
    const handleDocumentClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement)?.closest('a');
      if (!target) return;
      const href = target.getAttribute('href');
      if (!href) return;

      // Ignore anchor links, external links, downloads, new tabs
      if (
        href.startsWith('#') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        href.startsWith('blob:') ||
        target.target === '_blank' ||
        target.hasAttribute('download') ||
        e.ctrlKey ||
        e.metaKey
      ) {
        return;
      }

      // Check if it's an internal route that differs from current path
      const currentUrl = window.location.pathname + window.location.search;
      if (href !== currentUrl) {
        start();
      }
    };

    document.addEventListener('click', handleDocumentClick, { capture: true });

    return () => {
      document.removeEventListener('click', handleDocumentClick, { capture: true });
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      globalStartProgress = null;
      globalCompleteProgress = null;
    };
  }, []);

  // Whenever pathname or searchParams change, navigation finished
  useEffect(() => {
    if (globalCompleteProgress) {
      globalCompleteProgress();
    }
  }, [pathname, searchParams]);

  if (!visible && progress === 0) return null;

  return (
    <div
      className="fixed top-0 left-0 right-0 z-[9999] pointer-events-none h-[3px] overflow-hidden"
      aria-hidden="true"
    >
      <div
        className="h-full bg-gradient-to-r from-sky-500 via-cyan-400 to-sky-300 shadow-[0_0_12px_rgba(14,165,233,0.85)] transition-all ease-out duration-200"
        style={{
          width: `${progress}%`,
          opacity: visible ? 1 : 0,
          transitionProperty: 'width, opacity',
        }}
      />
    </div>
  );
}
