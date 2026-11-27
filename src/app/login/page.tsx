'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import {
  ShieldAlert,
  Database,
  Plane,
  ShieldCheck,
  Globe2,
  Receipt,
  Lock,
  Mail,
  Loader2,
  KeyRound,
  CheckCircle2,
  Coins,
  FileText,
  TrendingUp,
} from 'lucide-react';
import { fetchApi } from '@/lib/client-api';

interface CarouselSlide {
  id: string;
  tag: string;
  title: string;
  description: string;
  badgeCode: string;
  badgeSub: string;
  badgeFooter: string;
  badgeCurrency: string;
  cardGradient: string;
  floatingBadges: {
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    bgColor: string;
    textColor: string;
    position: string;
    rotation: string;
  }[];
}

const SLIDES: CarouselSlide[] = [
  {
    id: 'platform',
    tag: 'Season Travels Sweden HQ • Global Operations',
    title: 'Enterprise Multi-Branch Platform',
    description: 'Consolidated flight ticketing, automated customer quotations, vendor reconciliations, and P&L financial ledgers in one secure cloud.',
    badgeCode: 'STA CLOUD',
    badgeSub: 'Season Travels',
    badgeCurrency: 'SEK • EUR • DKK',
    badgeFooter: '2FA Verified',
    cardGradient: 'from-[#0284c7] to-[#0ea5e9]',
    floatingBadges: [
      {
        icon: <Plane className="w-3.5 h-3.5" />,
        title: 'Air Ticketing',
        subtitle: 'IATA & PNR',
        bgColor: 'bg-sky-500/10',
        textColor: 'text-sky-600 dark:text-sky-400',
        position: 'top-2 -left-2',
        rotation: '-rotate-6 hover:rotate-0',
      },
      {
        icon: <Globe2 className="w-3.5 h-3.5" />,
        title: 'Multi-Branch',
        subtitle: '4 Regions',
        bgColor: 'bg-emerald-500/10',
        textColor: 'text-emerald-600 dark:text-emerald-400',
        position: 'top-4 -right-2',
        rotation: 'rotate-6 hover:rotate-0',
      },
      {
        icon: <Receipt className="w-3.5 h-3.5" />,
        title: 'Accounting',
        subtitle: 'P&L & Invoicing',
        bgColor: 'bg-amber-500/10',
        textColor: 'text-amber-600 dark:text-amber-400',
        position: 'bottom-2 -left-1',
        rotation: 'rotate-3 hover:rotate-0',
      },
      {
        icon: <ShieldCheck className="w-3.5 h-3.5" />,
        title: 'Role RBAC',
        subtitle: 'Audit Logged',
        bgColor: 'bg-purple-500/10',
        textColor: 'text-purple-600 dark:text-purple-400',
        position: 'bottom-3 -right-3',
        rotation: '-rotate-3 hover:rotate-0',
      },
    ],
  },
  {
    id: 'currency',
    tag: 'Automated FX Rates • Multi-Currency Ledger',
    title: 'Multi-Currency Financial Ledger',
    description: 'Real-time European Central Bank rate synchronization, multi-currency invoicing in SEK, EUR, and DKK with automated P&L reconciliations.',
    badgeCode: 'FX ENGINE',
    badgeSub: 'Live Exchange',
    badgeCurrency: 'ECB Sync • Real-Time',
    badgeFooter: 'Daily Auto-Sync',
    cardGradient: 'from-[#059669] to-[#10b981]',
    floatingBadges: [
      {
        icon: <Coins className="w-3.5 h-3.5" />,
        title: 'ECB Rates',
        subtitle: 'SEK • EUR • DKK',
        bgColor: 'bg-emerald-500/10',
        textColor: 'text-emerald-600 dark:text-emerald-400',
        position: 'top-2 -left-2',
        rotation: '-rotate-6 hover:rotate-0',
      },
      {
        icon: <TrendingUp className="w-3.5 h-3.5" />,
        title: 'Auto Ledgers',
        subtitle: 'Real-Time P&L',
        bgColor: 'bg-sky-500/10',
        textColor: 'text-sky-600 dark:text-sky-400',
        position: 'top-4 -right-2',
        rotation: 'rotate-6 hover:rotate-0',
      },
      {
        icon: <Globe2 className="w-3.5 h-3.5" />,
        title: 'Exchange Rates',
        subtitle: 'Auto Conversion',
        bgColor: 'bg-amber-500/10',
        textColor: 'text-amber-600 dark:text-amber-400',
        position: 'bottom-2 -left-1',
        rotation: 'rotate-3 hover:rotate-0',
      },
      {
        icon: <ShieldCheck className="w-3.5 h-3.5" />,
        title: 'Tax & Fiscal',
        subtitle: 'Locked Periods',
        bgColor: 'bg-purple-500/10',
        textColor: 'text-purple-600 dark:text-purple-400',
        position: 'bottom-3 -right-3',
        rotation: '-rotate-3 hover:rotate-0',
      },
    ],
  },
  {
    id: 'ticketing',
    tag: 'GDS & PNR Integration • Automated Invoicing',
    title: 'Air Ticketing & Smart Invoicing',
    description: 'Instant flight bookings, branded PDF statement generation, and comprehensive customer credit note and refund tracking.',
    badgeCode: 'IATA TICKETING',
    badgeSub: 'Smart Invoicing',
    badgeCurrency: 'GDS • PNR • e-Tickets',
    badgeFooter: 'PDF & Email Ready',
    cardGradient: 'from-[#6366f1] to-[#8b5cf6]',
    floatingBadges: [
      {
        icon: <Plane className="w-3.5 h-3.5" />,
        title: 'E-Tickets',
        subtitle: 'Issued & Tracked',
        bgColor: 'bg-indigo-500/10',
        textColor: 'text-indigo-600 dark:text-indigo-400',
        position: 'top-2 -left-2',
        rotation: '-rotate-6 hover:rotate-0',
      },
      {
        icon: <FileText className="w-3.5 h-3.5" />,
        title: 'Credit Notes',
        subtitle: 'Auto-Adjusted',
        bgColor: 'bg-rose-500/10',
        textColor: 'text-rose-600 dark:text-rose-400',
        position: 'top-4 -right-2',
        rotation: 'rotate-6 hover:rotate-0',
      },
      {
        icon: <Receipt className="w-3.5 h-3.5" />,
        title: 'Quotations',
        subtitle: '1-Click Convert',
        bgColor: 'bg-sky-500/10',
        textColor: 'text-sky-600 dark:text-sky-400',
        position: 'bottom-2 -left-1',
        rotation: 'rotate-3 hover:rotate-0',
      },
      {
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
        title: 'Statements',
        subtitle: 'Instant PDF',
        bgColor: 'bg-emerald-500/10',
        textColor: 'text-emerald-600 dark:text-emerald-400',
        position: 'bottom-3 -right-3',
        rotation: '-rotate-3 hover:rotate-0',
      },
    ],
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { refreshData } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [seedMessage, setSeedMessage] = useState('');

  // Auto-sliding Carousel State
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SLIDES.length);
    }, 4000);
    return () => clearInterval(interval);
  }, [isPaused]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const res = await fetchApi('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    if (res.success && res.token) {
      localStorage.setItem('token', res.token);
      await refreshData();
      router.push('/');
    } else {
      setError(res.error || 'Invalid email or password.');
    }

    setLoading(false);
  };

  const fillCredentials = (e: string, p: string) => {
    setEmail(e);
    setPassword(p);
    setError('');
  };

  const handleSeedDatabase = async () => {
    setSeedMessage('Initializing database with demo branches, tickets, and accounts...');
    const res = await fetchApi('/api/seed', { method: 'POST' });
    if (res.success) {
      setSeedMessage('Database successfully seeded!');
      setTimeout(() => setSeedMessage(''), 3000);
    } else {
      setSeedMessage(`Seeding failed: ${res.error}`);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f7fb] dark:bg-slate-950 flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans selection:bg-sky-500 selection:text-white transition-colors duration-200">
      {/* Background Soft Blobs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-sky-200/40 dark:bg-sky-950/20 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-red-100/40 dark:bg-red-950/20 rounded-full blur-3xl"></div>
      </div>

      {/* Main Two-Column Zoho-Style Split Card */}
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden grid grid-cols-1 md:grid-cols-2 relative z-10 transition-all">
        
        {/* ================= LEFT COLUMN: Sign In Form ================= */}
        <div className="p-8 sm:p-10 flex flex-col justify-between">
          <div>
            {/* Header: Brand Logo & Sign in Title together */}
            <div className="mb-6">
              <div className="mb-4 inline-block">
                {/* Light Theme Logo */}
                <img
                  src="/images/logo.png"
                  alt="Season Travels"
                  className="dark:hidden h-11 w-auto max-w-[240px] object-contain object-left"
                />
                {/* Dark Theme Logo */}
                <img
                  src="/images/logo-dark.png"
                  alt="Season Travels"
                  className="hidden dark:block h-11 w-auto max-w-[240px] object-contain object-left"
                />
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                Sign in
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                to access Season Travels Management System
              </p>
            </div>

            {/* Error Banner */}
            {error && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-600 dark:text-red-400 text-xs flex items-center space-x-2 animate-in fade-in">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Seed Status Banner */}
            {seedMessage && (
              <div className="mb-4 p-3 bg-sky-500/10 border border-sky-500/30 rounded-xl text-sky-700 dark:text-sky-400 text-xs text-center font-mono">
                {seedMessage}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address or username"
                    className="w-full bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-sky-500/20 transition"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                </div>
              </div>

              <div>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-sky-500/20 transition"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                </div>
              </div>

              {/* Primary Action Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[#0d84f3] hover:bg-[#0b74d6] text-white font-semibold text-sm rounded-xl shadow-md hover:shadow-lg transition transform active:scale-[0.99] disabled:opacity-50 flex items-center justify-center space-x-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Sign In</span>
                )}
              </button>
            </form>

            {/* Quick Demo Accounts Selection Row */}
            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2.5 flex items-center justify-between">
                <span>Sign in with demo role</span>
                <span className="text-[10px] text-sky-600 dark:text-sky-400 font-mono">1-Click Auto Fill</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fillCredentials('admin@seasontravels.com', 'Password123!')}
                  className="flex items-center space-x-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-sky-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-left transition group"
                >
                  <div className="w-7 h-7 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center text-xs font-bold shrink-0">
                    SA
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate group-hover:text-sky-600 dark:group-hover:text-sky-400">
                      Super Admin
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                      All Companies
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fillCredentials('sweden.admin@seasontravels.com', 'Password123!')}
                  className="flex items-center space-x-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-sky-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-left transition group"
                >
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-bold shrink-0">
                    SE
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                      Sweden HQ
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                      SEK Currency
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fillCredentials('accountant@seasontravels.com', 'Password123!')}
                  className="flex items-center space-x-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-sky-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-left transition group"
                >
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs font-bold shrink-0">
                    AC
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate group-hover:text-amber-600 dark:group-hover:text-amber-400">
                      Accountant
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                      Ledger & P&L
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fillCredentials('staff@seasontravels.com', 'Password123!')}
                  className="flex items-center space-x-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-sky-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-left transition group"
                >
                  <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center text-xs font-bold shrink-0">
                    ST
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate group-hover:text-purple-600 dark:group-hover:text-purple-400">
                      Staff Agent
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                      Sales & Ticketing
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Footer Assistance */}
          <div className="mt-8 pt-4 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-400 dark:text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>Enterprise Access &bull; Multi-Tenant</span>
            <button
              type="button"
              onClick={handleSeedDatabase}
              className="text-sky-600 dark:text-sky-400 hover:underline flex items-center space-x-1"
            >
              <Database className="w-3 h-3" />
              <span>Reset Demo DB</span>
            </button>
          </div>
        </div>

        {/* ================= RIGHT COLUMN: Auto-Sliding Feature Showcase ================= */}
        <div
          className="bg-gradient-to-br from-[#f8fafc] via-[#f1f5f9] to-[#e2e8f0]/50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 p-8 sm:p-10 flex flex-col justify-between border-t md:border-t-0 md:border-l border-slate-200/70 dark:border-slate-800/80 relative overflow-hidden"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          {/* Animated Carousel Track */}
          <div className="my-auto py-4 w-full relative">
            <div
              className="w-full flex transition-transform duration-700 ease-in-out"
              style={{ transform: `translateX(-${activeSlide * 100}%)` }}
            >
              {SLIDES.map((slide) => (
                <div
                  key={slide.id}
                  className="w-full shrink-0 flex flex-col items-center text-center px-1"
                >
                  {/* Visual Multi-Badge Illustration Container */}
                  <div className="relative w-64 h-52 mb-6 flex items-center justify-center">
                    {/* Central Tablet / Mobile Card */}
                    <div
                      className={`w-36 h-48 rounded-2xl bg-gradient-to-tr ${slide.cardGradient} p-3 shadow-2xl text-white flex flex-col justify-between transform -rotate-1 hover:rotate-0 transition-all duration-300`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono opacity-80">
                        <span>{slide.badgeCode}</span>
                        <KeyRound className="w-3.5 h-3.5" />
                      </div>
                      
                      <div className="my-auto text-center space-y-1">
                        <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center mx-auto shadow-inner">
                          {slide.id === 'currency' ? (
                            <Coins className="w-5 h-5 text-white" />
                          ) : slide.id === 'ticketing' ? (
                            <FileText className="w-5 h-5 text-white" />
                          ) : (
                            <Plane className="w-5 h-5 text-white transform -rotate-45" />
                          )}
                        </div>
                        <div className="text-[11px] font-bold tracking-wide">{slide.badgeSub}</div>
                        <div className="text-[9px] text-white/90 font-mono">{slide.badgeCurrency}</div>
                      </div>

                      <div className="p-1.5 rounded-lg bg-black/20 text-[9px] flex items-center justify-between">
                        <span>{slide.badgeFooter}</span>
                        <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                      </div>
                    </div>

                    {/* Floating Badges */}
                    {slide.floatingBadges.map((badge, bIdx) => (
                      <div
                        key={bIdx}
                        className={`absolute ${badge.position} p-2 sm:p-2.5 rounded-2xl bg-white dark:bg-slate-800 shadow-lg border border-slate-100 dark:border-slate-700 flex items-center space-x-2 transform ${badge.rotation} transition-transform`}
                      >
                        <div className={`w-6 h-6 rounded-lg ${badge.bgColor} ${badge.textColor} flex items-center justify-center`}>
                          {badge.icon}
                        </div>
                        <div className="text-left">
                          <div className="text-[10px] font-bold text-slate-800 dark:text-slate-200">{badge.title}</div>
                          <div className="text-[8px] text-slate-400 font-mono">{badge.subtitle}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Feature Description */}
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">
                    {slide.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed mb-5 min-h-[36px]">
                    {slide.description}
                  </p>

                  {/* Feature Tag */}
                  <div className="inline-flex items-center px-4 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-sky-400 transition cursor-default">
                    <span>{slide.tag}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Carousel Pagination Dots */}
          <div className="flex items-center justify-center space-x-1.5 pt-4">
            {SLIDES.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`Go to slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  activeSlide === idx
                    ? 'w-6 bg-[#0d84f3]'
                    : 'w-1.5 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 dark:hover:bg-slate-600'
                }`}
              />
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
