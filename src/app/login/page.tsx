'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import {
  ShieldAlert,
  Sparkles,
  Database,
  Plane,
  ShieldCheck,
  Globe2,
  Receipt,
  Users,
  Building2,
  Lock,
  Mail,
  Loader2,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import { fetchApi } from '@/lib/client-api';

export default function LoginPage() {
  const router = useRouter();
  const { refreshData } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [seedMessage, setSeedMessage] = useState('');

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
            {/* Top Bar: Brand Logo */}
            <div className="flex items-center mb-6">
              <img
                src="/images/logo.png"
                alt="Season Travels"
                className="w-full max-w-[280px] sm:max-w-[320px] h-auto max-h-16 object-contain"
              />
            </div>

            {/* Header Titles */}
            <div className="mt-8 mb-6">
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

              {/* Primary Action Button (Matches Zoho's vibrant blue 'Next' button) */}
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

            {/* Quick Demo Accounts Selection Row (Matches Zoho's 'Sign in using' row) */}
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

        {/* ================= RIGHT COLUMN: Hero Feature Graphic ================= */}
        <div className="bg-gradient-to-br from-[#f8fafc] via-[#f1f5f9] to-[#e2e8f0]/50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 p-8 sm:p-10 flex flex-col justify-between border-t md:border-t-0 md:border-l border-slate-200/70 dark:border-slate-800/80 relative">
          
          {/* Top Decorative Floating Badges Graphic */}
          <div className="my-auto py-6 flex flex-col items-center text-center">
            {/* Visual Multi-Badge Illustration Container */}
            <div className="relative w-64 h-52 mb-6 flex items-center justify-center">
              {/* Central Tablet / Mobile Card */}
              <div className="w-36 h-48 rounded-2xl bg-gradient-to-tr from-[#0284c7] to-[#0ea5e9] p-3 shadow-2xl shadow-sky-500/20 text-white flex flex-col justify-between transform -rotate-1 hover:rotate-0 transition-transform duration-300">
                <div className="flex items-center justify-between text-[10px] font-mono opacity-80">
                  <span>STA CLOUD</span>
                  <KeyRound className="w-3.5 h-3.5" />
                </div>
                
                <div className="my-auto text-center space-y-1">
                  <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center mx-auto shadow-inner">
                    <Plane className="w-5 h-5 text-white transform -rotate-45" />
                  </div>
                  <div className="text-[11px] font-bold tracking-wide">Season Travels</div>
                  <div className="text-[9px] text-sky-100 font-mono">SEK &bull; EUR &bull; DKK</div>
                </div>

                <div className="p-1.5 rounded-lg bg-black/20 text-[9px] flex items-center justify-between">
                  <span>2FA Verified</span>
                  <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                </div>
              </div>

              {/* Floating Badge 1: Airline Ticketing (Top Left) */}
              <div className="absolute top-2 -left-2 p-2.5 rounded-2xl bg-white dark:bg-slate-800 shadow-lg border border-slate-100 dark:border-slate-700 flex items-center space-x-2 transform -rotate-6 hover:rotate-0 transition-transform">
                <div className="w-6 h-6 rounded-lg bg-sky-500/10 text-sky-600 flex items-center justify-center">
                  <Plane className="w-3.5 h-3.5" />
                </div>
                <div className="text-left">
                  <div className="text-[10px] font-bold text-slate-800 dark:text-slate-200">Air Ticketing</div>
                  <div className="text-[8px] text-slate-400 font-mono">IATA & PNR</div>
                </div>
              </div>

              {/* Floating Badge 2: Multi-Branch Currency (Top Right) */}
              <div className="absolute top-4 -right-2 p-2.5 rounded-2xl bg-white dark:bg-slate-800 shadow-lg border border-slate-100 dark:border-slate-700 flex items-center space-x-2 transform rotate-6 hover:rotate-0 transition-transform">
                <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                  <Globe2 className="w-3.5 h-3.5" />
                </div>
                <div className="text-left">
                  <div className="text-[10px] font-bold text-slate-800 dark:text-slate-200">Multi-Branch</div>
                  <div className="text-[8px] text-slate-400 font-mono">4 Regions</div>
                </div>
              </div>

              {/* Floating Badge 3: Accounting & Ledgers (Bottom Left) */}
              <div className="absolute bottom-2 -left-1 p-2 rounded-2xl bg-white dark:bg-slate-800 shadow-lg border border-slate-100 dark:border-slate-700 flex items-center space-x-2 transform rotate-3 hover:rotate-0 transition-transform">
                <div className="w-6 h-6 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <Receipt className="w-3.5 h-3.5" />
                </div>
                <div className="text-left">
                  <div className="text-[10px] font-bold text-slate-800 dark:text-slate-200">Accounting</div>
                  <div className="text-[8px] text-slate-400 font-mono">P&L & Invoicing</div>
                </div>
              </div>

              {/* Floating Badge 4: Security Shield (Bottom Right) */}
              <div className="absolute bottom-3 -right-3 p-2 rounded-2xl bg-white dark:bg-slate-800 shadow-lg border border-slate-100 dark:border-slate-700 flex items-center space-x-2 transform -rotate-3 hover:rotate-0 transition-transform">
                <div className="w-6 h-6 rounded-lg bg-purple-500/10 text-purple-600 flex items-center justify-center">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </div>
                <div className="text-left">
                  <div className="text-[10px] font-bold text-slate-800 dark:text-slate-200">Role RBAC</div>
                  <div className="text-[8px] text-slate-400 font-mono">Audit Logged</div>
                </div>
              </div>
            </div>

            {/* Feature Description (Matching Zoho's bottom copy) */}
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">
              Enterprise Multi-Branch Platform
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed mb-5">
              Consolidated flight ticketing, automated customer quotations, vendor reconciliations, and P&L financial ledgers in one secure cloud.
            </p>

            {/* Learn More Action Button */}
            <div className="inline-flex items-center px-4 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-sky-400 transition cursor-default">
              <span>Season Travels Sweden HQ &bull; Global Operations</span>
            </div>
          </div>

          {/* Carousel Pagination Dots (Matching Zoho's pagination indicator) */}
          <div className="flex items-center justify-center space-x-1.5 pt-4">
            <div className="w-6 h-1 rounded-full bg-[#0d84f3]" />
            <div className="w-1.5 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
            <div className="w-1.5 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
          </div>
        </div>

      </div>
    </div>
  );
}
