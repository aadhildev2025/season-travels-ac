'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { prefetchApi } from '@/lib/client-api';
import {
  LayoutDashboard,
  Plane,
  Receipt,
  Package,
  Users,
  Building,
  Calculator,
  BarChart3,
  Mail,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

interface NavGroup {
  label: string;
  icon: any;
  items: { label: string; href: string }[];
}

// In-memory cache for open group states across page transitions
let cachedOpenGroups: Record<string, boolean> = {};

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { sidebarCollapsed = false, toggleSidebar, selectedCompany, selectedFY } = useApp() || {};

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(cachedOpenGroups);
  const [optimisticHref, setOptimisticHref] = useState<string | null>(null);

  // Clear optimistic href once route changes
  useEffect(() => {
    setOptimisticHref(null);
  }, [pathname]);

  const activePath = optimisticHref || pathname;

  const handleToggleSidebar = () => {
    if (typeof toggleSidebar === 'function') {
      toggleSidebar();
    } else {
      const current = localStorage.getItem('sidebarCollapsed') === 'true';
      localStorage.setItem('sidebarCollapsed', String(!current));
      window.location.reload();
    }
  };

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => {
      const isCurrentlyOpen = prev[label] !== undefined ? prev[label] : false;
      const updated = { ...prev, [label]: !isCurrentlyOpen };
      cachedOpenGroups = updated;
      return updated;
    });
  };

  const navGroups: NavGroup[] = [
    {
      label: 'Air Ticketing',
      icon: Plane,
      items: [
        { label: 'All Tickets', href: '/ticketing/tickets' },
        { label: 'New Ticket', href: '/ticketing/new' },
        { label: 'Airlines Database', href: '/ticketing/airlines' },
      ],
    },
    {
      label: 'Sales',
      icon: Receipt,
      items: [
        { label: 'Quotations', href: '/sales/quotations' },
        { label: 'Invoices', href: '/sales/invoices' },
        { label: 'Payments', href: '/sales/payments' },
        { label: 'Credit Notes', href: '/sales/credit-notes' },
        { label: 'Refund Notes', href: '/sales/refund-notes' },
      ],
    },
    {
      label: 'Item',
      icon: Package,
      items: [
        { label: 'All Items', href: '/items' },
      ],
    },
    {
      label: 'Customers',
      icon: Users,
      items: [
        { label: 'Customer Directory', href: '/customers' },
        { label: 'Account Statements', href: '/customers/statement' },
      ],
    },
    {
      label: 'Vendors',
      icon: Building,
      items: [
        { label: 'Vendor Directory', href: '/vendors' },
        { label: 'Vendor Statements', href: '/vendors/statement' },
      ],
    },
    {
      label: 'Accounting',
      icon: Calculator,
      items: [
        { label: 'Expenses', href: '/accounting/expenses' },
        { label: 'Financial Years', href: '/accounting/financial-years' },
        { label: 'Exchange Rates', href: '/accounting/exchange-rates' },
      ],
    },
    {
      label: 'Reports',
      icon: BarChart3,
      items: [
        { label: 'Financial Hub & P&L', href: '/reports' },
      ],
    },
    {
      label: 'Communication',
      icon: Mail,
      items: [
        { label: 'Customer Newsletter & PDF', href: '/communication/newsletter' },
      ],
    },
    {
      label: 'Administration',
      icon: ShieldCheck,
      items: [
        { label: 'Companies & Settings', href: '/admin/companies' },
        { label: 'Audit Trail Logs', href: '/admin/audit-logs' },
      ],
    },
  ];

  // Background pre-warming of critical routes & API data
  useEffect(() => {
    const warmUp = () => {
      router.prefetch('/');
      router.prefetch('/sales/invoices');
      router.prefetch('/sales/quotations');
      router.prefetch('/customers');
      router.prefetch('/items');
      router.prefetch('/ticketing/tickets');

      const compId = selectedCompany?._id;
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      if (compId) {
        prefetchApi(`/api/reports?companyId=${compId}&type=dashboard${fyQuery}`);
        prefetchApi('/api/invoices?companyId=ALL');
        prefetchApi(`/api/quotations?companyId=${compId}${fyQuery}`);
        prefetchApi(`/api/customers?companyId=${compId}`);
      }
    };

    const timer = setTimeout(warmUp, 1000);
    return () => clearTimeout(timer);
  }, [selectedCompany?._id, selectedFY?._id]);

  // Prefetch specific item data on mouse hover
  const handlePrefetchItem = (href: string) => {
    try {
      router.prefetch(href);
    } catch {}

    const compId = selectedCompany?._id;
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    if (!compId) return;

    if (href.startsWith('/sales/invoices')) {
      prefetchApi('/api/invoices?companyId=ALL');
      prefetchApi(`/api/invoices?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/customers?companyId=${compId}&limit=200`);
    } else if (href.startsWith('/sales/quotations')) {
      prefetchApi(`/api/quotations?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/customers?companyId=${compId}&limit=200`);
    } else if (href.startsWith('/customers')) {
      prefetchApi(`/api/customers?companyId=${compId}`);
    } else if (href.startsWith('/items')) {
      prefetchApi(`/api/items?companyId=${compId}`);
    } else if (href.startsWith('/ticketing/tickets')) {
      prefetchApi(`/api/tickets?companyId=${compId}${fyQuery}`);
    } else if (href.startsWith('/sales/payments')) {
      prefetchApi(`/api/payments?companyId=${compId}${fyQuery}`);
    } else if (href.startsWith('/accounting/expenses')) {
      prefetchApi(`/api/expenses?companyId=${compId}${fyQuery}`);
    } else if (href.startsWith('/reports')) {
      prefetchApi(`/api/reports?companyId=${compId}&type=dashboard${fyQuery}`);
    } else if (href === '/') {
      prefetchApi(`/api/reports?companyId=${compId}&type=dashboard${fyQuery}`);
      prefetchApi('/api/invoices?companyId=ALL');
    }
  };

  // Prefetch API data on group hover for zero-latency load
  const handlePrefetchGroup = (groupLabel: string) => {
    const compId = selectedCompany?._id;
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    if (!compId) return;
    if (groupLabel === 'Sales') {
      prefetchApi('/api/invoices?companyId=ALL');
      prefetchApi(`/api/quotations?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/invoices?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/payments?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/credit-notes?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/refund-notes?companyId=${compId}${fyQuery}`);
    } else if (groupLabel === 'Air Ticketing') {
      prefetchApi(`/api/tickets?companyId=${compId}${fyQuery}`);
      prefetchApi('/api/airlines');
    } else if (groupLabel === 'Customers') {
      prefetchApi(`/api/customers?companyId=${compId}`);
    } else if (groupLabel === 'Vendors') {
      prefetchApi(`/api/vendors?companyId=${compId}`);
    } else if (groupLabel === 'Item') {
      prefetchApi(`/api/items?companyId=${compId}`);
    } else if (groupLabel === 'Accounting') {
      prefetchApi(`/api/expenses?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/financial-years?companyId=${compId}`);
      prefetchApi(`/api/exchange-rates?companyId=${compId}`);
    }
  };

  return (
    <aside
      className={`bg-slate-950 flex flex-col h-screen sticky top-0 z-30 select-none text-slate-100 transition-all duration-300 ease-in-out flex-shrink-0 ${
        sidebarCollapsed
          ? 'w-0 border-r-0 overflow-hidden opacity-0 pointer-events-none'
          : 'w-64 border-r border-slate-800/80 opacity-100'
      }`}
      aria-hidden={sidebarCollapsed}
    >
      {/* Brand Header */}
      <div className="py-4 px-4 flex flex-col items-center justify-center border-b border-slate-800/80 bg-slate-950 min-w-[256px]">
        <button
          type="button"
          onClick={handleToggleSidebar}
          className="w-full flex flex-col items-center justify-center text-center hover:opacity-85 transition group cursor-pointer focus:outline-none"
          title="Click to close sidebar (Ctrl+B)"
        >
          {/* Logo - Always consistent dark background brand logo with white text */}
          <img
            src="/images/logo-dark.png"
            alt="Season Travels"
            className="w-full max-w-[205px] h-auto max-h-10 object-contain mx-auto"
          />

          <div className="w-full flex items-center justify-center space-x-2 mt-2 px-1">
            <div className="h-px flex-1 bg-slate-800" />
            <span className="text-[10px] font-medium tracking-[0.22em] text-slate-400 uppercase whitespace-nowrap">
              Accounting System
            </span>
            <div className="h-px flex-1 bg-slate-800" />
          </div>
        </button>
      </div>

      {/* Main Navigation Scrollable */}
      <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1.5 min-w-[256px]">
        {/* Dashboard Direct Link */}
        <Link
          href="/"
          prefetch={true}
          onMouseEnter={() => handlePrefetchItem('/')}
          onPointerDown={() => {
            setOptimisticHref('/');
            handlePrefetchItem('/');
          }}
          onClick={() => {
            setOptimisticHref('/');
          }}
          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-75 active:scale-[0.98] ${
            activePath === '/'
              ? 'bg-sky-500/10 text-sky-400 font-bold border border-sky-500/20 shadow-sm'
              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/80'
          }`}
        >
          <div className="flex items-center space-x-3">
            <LayoutDashboard className="w-4 h-4 text-sky-400" />
            <span>Dashboard</span>
          </div>
        </Link>

        {/* Collapsible Groups */}
        {navGroups.map((group) => {
          const isGroupActive = group.items.some(
            (item) => activePath === item.href || (item.href !== '/' && activePath.startsWith(item.href.split('?')[0]))
          );
          const isOpen = openGroups[group.label] !== undefined ? openGroups[group.label] : isGroupActive;
          const Icon = group.icon;

          return (
            <div key={group.label} className="pt-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.label)}
                onMouseEnter={() => {
                  group.items.forEach((item) => router.prefetch(item.href));
                  handlePrefetchGroup(group.label);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition ${
                  isGroupActive
                    ? 'text-sky-400 bg-slate-900/60'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  <Icon className="w-4 h-4 text-slate-400" />
                  <span>{group.label}</span>
                </div>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {isOpen && (
                <div className="mt-1 ml-4 pl-3 border-l border-slate-800 space-y-1">
                  {group.items.map((item) => {
                    const isActive = activePath === item.href;

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={true}
                        onMouseEnter={() => handlePrefetchItem(item.href)}
                        onPointerDown={() => {
                          setOptimisticHref(item.href);
                          handlePrefetchItem(item.href);
                        }}
                        onClick={() => {
                          setOptimisticHref(item.href);
                        }}
                        className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-75 active:scale-[0.98] ${
                          isActive
                            ? 'bg-sky-500/15 text-sky-400 font-semibold border border-sky-500/20'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
                        }`}
                      >
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Footer info */}
      <div className="p-4 border-t border-slate-800/80 text-[11px] text-slate-500 text-center font-mono min-w-[256px]">
        Season Travels Platform v1.0
      </div>
    </aside>
  );
}

export default Sidebar;
