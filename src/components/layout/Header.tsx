'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { Calendar, Search, LogOut, Sun, Moon, ChevronDown, Check, UserCog } from 'lucide-react';
import { fetchApi, prefetchApi, withBasePath } from '@/lib/client-api';

export function Header() {
  const {
    user,
    companies,
    selectedCompany,
    setSelectedCompany,
    financialYears,
    selectedFY,
    setSelectedFY,
    theme,
    toggleTheme,
    sidebarCollapsed,
    toggleSidebar,
    logout,
  } = useApp();

  const pathname = usePathname();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const handleToggleSidebar = () => {
    if (typeof toggleSidebar === 'function') {
      toggleSidebar();
    } else {
      const current = localStorage.getItem('sidebarCollapsed') === 'true';
      localStorage.setItem('sidebarCollapsed', String(!current));
      window.location.reload();
    }
  };

  // Custom Dropdown State
  const [companyDropdownOpen, setCompanyDropdownOpen] = useState(false);
  const [fyDropdownOpen, setFyDropdownOpen] = useState(false);
  const companyRef = useRef<HTMLDivElement>(null);
  const fyRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (companyRef.current && !companyRef.current.contains(event.target as Node)) {
        setCompanyDropdownOpen(false);
      }
      if (fyRef.current && !fyRef.current.contains(event.target as Node)) {
        setFyDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const prefetchCompanyData = (compId?: string) => {
    if (!compId || compId === selectedCompany?._id) return;
    prefetchApi(`/api/financial-years?companyId=${compId}`);
    const routeApiMap: Record<string, string> = {
      '/': `/api/reports?type=overview&companyId=${compId}`,
      '/vendors': `/api/vendors?companyId=${compId}&search=`,
      '/purchases/bills': `/api/bills?companyId=${compId}`,
      '/items': `/api/items?companyId=${compId}`,
      '/customers': `/api/customers?companyId=${compId}&search=`,
      '/sales/quotations': `/api/quotations?companyId=${compId}`,
      '/sales/invoices': `/api/invoices?companyId=${compId}`,
      '/ticketing/tickets': `/api/tickets?companyId=${compId}`,
    };
    const url = routeApiMap[pathname];
    if (url) prefetchApi(url);
  };

  const handleSelectCompany = (comp: any) => {
    setSelectedCompany(comp);
    setCompanyDropdownOpen(false);
  };

  const handleSelectFY = (fy: any | null) => {
    setSelectedFY(fy);
    setFyDropdownOpen(false);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || !selectedCompany?._id) return;

    setIsSearching(true);
    const [invRes, tkRes, qtRes, custRes] = await Promise.all([
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}&search=${encodeURIComponent(searchQuery)}`),
      fetchApi(`/api/tickets?companyId=${selectedCompany._id}&search=${encodeURIComponent(searchQuery)}`),
      fetchApi(`/api/quotations?companyId=${selectedCompany._id}&search=${encodeURIComponent(searchQuery)}`),
      fetchApi(`/api/customers?companyId=${selectedCompany._id}&search=${encodeURIComponent(searchQuery)}`),
    ]);

    const results = [
      ...(invRes.data || []).map((i: any) => ({
        type: 'Invoice',
        label: i.invoiceNumber,
        sub: `Customer: ${i.customerId} | ${i.currency} ${i.totalAmount}`,
        url: '/sales/invoices',
      })),
      ...(tkRes.data || []).map((t: any) => ({
        type: 'Ticket',
        label: t.ticketNumber,
        sub: `PNR: ${t.pnr} | ${t.passengerName}`,
        url: '/ticketing/tickets',
      })),
      ...(qtRes.data || []).map((q: any) => ({
        type: 'Quotation',
        label: q.quotationNumber,
        sub: `${q.customerEmail}`,
        url: '/sales/quotations',
      })),
      ...(custRes.data?.customers || []).map((c: any) => ({
        type: 'Customer',
        label: c.fullName,
        sub: `${c.email} | ${c.mobile}`,
        url: '/customers',
      })),
    ];

    setSearchResults(results);
    setIsSearching(false);
  };

  return (
    <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-6 flex items-center justify-between gap-4 sticky top-0 z-40 transition-colors duration-200">
      {/* Left side: Brand Logo (when sidebar closed) & Search */}
      <div className="flex items-center space-x-3 flex-1 min-w-0">
        {sidebarCollapsed && (
          <button
            type="button"
            onClick={handleToggleSidebar}
            className="flex items-center justify-center p-1 rounded-lg hover:opacity-80 transition group focus:outline-none"
            title="Open sidebar (Ctrl+B)"
            aria-label="Open sidebar"
          >
            {/* Light Theme Logo */}
            <img
              src={withBasePath('/images/logo.png')}
              alt="Season Travels"
              className="dark:hidden h-8 sm:h-9 w-auto max-w-[175px] object-contain"
            />
            {/* Dark Theme Logo */}
            <img
              src={withBasePath('/images/logo-dark.png')}
              alt="Season Travels"
              className="hidden dark:block h-8 sm:h-9 w-auto max-w-[175px] object-contain"
            />
          </button>
        )}

        {/* Global Search Bar */}
        <div className="relative w-full max-w-sm min-w-[160px]">
          <form onSubmit={handleSearch} className="relative">
            <input
              type="text"
              placeholder="Search Tickets, PNR, Invoices, Customers..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value) setSearchResults(null);
              }}
              className="w-full bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-sky-500 transition"
            />
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
          </form>

          {/* Global Search Results Popup */}
          {searchResults && (
            <div className="absolute top-11 left-0 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden z-50 max-h-96 overflow-y-auto">
              <div className="p-2 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 flex justify-between">
                <span>Search Results ({searchResults.length})</span>
                <button onClick={() => setSearchResults(null)} className="hover:text-slate-900 dark:hover:text-white">
                  Close
                </button>
              </div>
              {searchResults.length === 0 ? (
                <div className="p-4 text-center text-slate-400 text-sm">No records matching "{searchQuery}"</div>
              ) : (
                searchResults.map((item, idx) => (
                  <a
                    key={idx}
                    href={item.url}
                    onClick={() => setSearchResults(null)}
                    className="block p-3 hover:bg-slate-50 dark:hover:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800/50 transition"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sky-600 dark:text-sky-400 text-sm">{item.label}</span>
                      <span className="text-[10px] font-mono uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded font-semibold">
                        {item.type}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.sub}</div>
                  </a>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Tools: Company Switcher with Country Flags, FY Selector, Theme Toggle & Profile */}
      <div className="flex items-center space-x-2.5 shrink-0">
        {/* Modern Company Switcher with Country Flags */}
        <div ref={companyRef} className="relative">
          <button
            type="button"
            onMouseEnter={() => companies.forEach((c) => prefetchCompanyData(c._id))}
            onClick={() => {
              const nextOpen = !companyDropdownOpen;
              setCompanyDropdownOpen(nextOpen);
              setFyDropdownOpen(false);
              if (nextOpen) {
                companies.forEach((c) => prefetchCompanyData(c._id));
              }
            }}
            className="flex items-center space-x-2 bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-950/80 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl shadow-sm transition text-left cursor-pointer whitespace-nowrap shrink-0"
          >
            <CountryFlag country={selectedCompany?.country} code={selectedCompany?.code} size="md" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate max-w-[140px] xl:max-w-[200px]">
              {selectedCompany?.name || 'Select Branch'}
            </span>
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
              {selectedCompany?.defaultCurrency || 'CUR'}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                companyDropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* Company Dropdown Menu */}
          {companyDropdownOpen && (
            <div className="absolute top-12 right-0 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-2 z-50 backdrop-blur-md animate-in fade-in zoom-in-95 duration-150 space-y-1">
              <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                <span>Regional Branches</span>
                <span className="font-mono">{companies.length} Active</span>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1 pt-1">
                {companies
                  .slice()
                  .sort((a, b) => {
                    const aIsSE = a.code === 'SE' || a.defaultCurrency === 'SEK' || a.country === 'Sweden';
                    const bIsSE = b.code === 'SE' || b.defaultCurrency === 'SEK' || b.country === 'Sweden';
                    if (aIsSE && !bIsSE) return -1;
                    if (!aIsSE && bIsSE) return 1;
                    return (a.name || '').localeCompare(b.name || '');
                  })
                  .map((comp) => {
                    const isSelected = comp._id === selectedCompany?._id;
                    const isPrimary = comp.code === 'SE' || comp.defaultCurrency === 'SEK' || comp.country === 'Sweden';
                    return (
                      <button
                        key={comp._id}
                        type="button"
                        onMouseEnter={() => prefetchCompanyData(comp._id)}
                        onClick={() => handleSelectCompany(comp)}
                        className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition ${
                          isSelected
                            ? 'bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 font-semibold border border-sky-500/20 shadow-sm'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center space-x-3 min-w-0">
                          <CountryFlag country={comp.country} code={comp.code} size="lg" />
                          <div className="truncate">
                            <div className="flex items-center space-x-1.5">
                              <span className="text-xs font-bold truncate text-slate-900 dark:text-slate-100">{comp.name}</span>
                              {isPrimary && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                  Primary / HQ
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                              {comp.country} • Currency: {comp.defaultCurrency}
                            </div>
                          </div>
                        </div>
                        {isSelected ? (
                          <Check className="w-4 h-4 text-emerald-500 flex-shrink-0 ml-2" />
                        ) : (
                          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                            {comp.defaultCurrency}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {/* Modern Financial Year Switcher */}
        <div ref={fyRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setFyDropdownOpen(!fyDropdownOpen);
              setCompanyDropdownOpen(false);
            }}
            className="flex items-center space-x-2 bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-950/80 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-xl shadow-sm transition text-left cursor-pointer whitespace-nowrap shrink-0"
          >
            <Calendar className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
              {selectedFY ? `FY ${selectedFY.yearLabel}` : 'All FY'}
            </span>
            {selectedFY && (
              <span
                className={`w-2 h-2 rounded-full ${
                  selectedFY.status === 'OPEN' ? 'bg-emerald-500' : 'bg-red-400'
                }`}
              />
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                fyDropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* FY Dropdown Menu */}
          {fyDropdownOpen && (
            <div className="absolute top-12 right-0 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-2 z-50 backdrop-blur-md animate-in fade-in zoom-in-95 duration-150 space-y-1">
              <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800/80">
                Financial Period
              </div>
              <div className="max-h-60 overflow-y-auto space-y-1 pt-1">
                <button
                  type="button"
                  onClick={() => handleSelectFY(null)}
                  className={`w-full flex items-center justify-between p-2 rounded-xl text-left text-xs transition ${
                    !selectedFY
                      ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/20'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>All Financial Years</span>
                  {!selectedFY && <Check className="w-4 h-4 text-emerald-500" />}
                </button>

                {financialYears.map((fy) => {
                  const isSelected = selectedFY?._id === fy._id;
                  return (
                    <button
                      key={fy._id}
                      type="button"
                      onClick={() => handleSelectFY(fy)}
                      className={`w-full flex items-center justify-between p-2 rounded-xl text-left text-xs transition ${
                        isSelected
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-500/20'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-slate-100">FY {fy.yearLabel}</div>
                        <div className="text-[10px] text-slate-400">
                          {fy.startDate?.split('T')[0]} → {fy.endDate?.split('T')[0]}
                        </div>
                      </div>
                      <div className="flex items-center space-x-1.5">
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                            fy.status === 'OPEN'
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                              : 'bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-400'
                          }`}
                        >
                          {fy.status === 'CLOSED' ? 'Closed 🔒' : 'Open'}
                        </span>
                        {isSelected && <Check className="w-4 h-4 text-emerald-500" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Theme Switcher Button - ICON ONLY */}
        <button
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Theme`}
          title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Theme`}
          className="p-2.5 bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition shadow-sm flex items-center justify-center cursor-pointer"
        >
          {theme === 'light' ? (
            <Sun className="w-4 h-4 text-amber-500 transition-transform duration-200 hover:rotate-45" />
          ) : (
            <Moon className="w-4 h-4 text-sky-400 transition-transform duration-200 hover:-rotate-12" />
          )}
        </button>

        {/* User Badge & Logout */}
        {user && (
          <div className="flex items-center space-x-2.5 pl-3 border-l border-slate-200 dark:border-slate-800 shrink-0">
            <Link
              href="/admin/companies?tab=profile"
              className="text-right hidden md:block hover:opacity-85 transition group cursor-pointer whitespace-nowrap"
              title="Click to change your name & account settings"
            >
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition flex items-center justify-end space-x-1.5 whitespace-nowrap">
                <span>{user.name}</span>
                <UserCog className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-500 transition-colors shrink-0" />
              </div>
              <div className="text-[10px] text-sky-600 dark:text-sky-400 font-mono font-semibold">{user.role}</div>
            </Link>
            <button
              onClick={logout}
              title="Logout"
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-500 hover:text-red-500 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

export default Header;
