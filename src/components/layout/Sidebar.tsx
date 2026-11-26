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

  // Idle background pre-warming of all routes & API data so transitions are instant (0ms)
  useEffect(() => {
    const warmUp = () => {
      router.prefetch('/');
      navGroups.forEach((group) => {
        group.items.forEach((item) => {
          router.prefetch(item.href);
        });
      });

      const compId = selectedCompany?._id;
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      if (compId) {
        prefetchApi(`/api/reports?companyId=${compId}&type=dashboard${fyQuery}`);
        prefetchApi(`/api/quotations?companyId=${compId}${fyQuery}`);
        prefetchApi(`/api/quotations?companyId=${compId}`);
        prefetchApi(`/api/invoices?companyId=${compId}${fyQuery}`);
        prefetchApi(`/api/invoices?companyId=${compId}`);
        prefetchApi(`/api/payments?companyId=${compId}${fyQuery}`);
        prefetchApi(`/api/payments?companyId=${compId}`);
        prefetchApi(`/api/credit-notes?companyId=${compId}${fyQuery}`);
        prefetchApi(`/api/refund-notes?companyId=${compId}${fyQuery}`);
        prefetchApi(`/api/tickets?companyId=${compId}${fyQuery}`);
        prefetchApi(`/api/tickets?companyId=${compId}`);
        prefetchApi('/api/airlines');
        prefetchApi(`/api/customers?companyId=${compId}`);
        prefetchApi(`/api/vendors?companyId=${compId}`);
        prefetchApi(`/api/items?companyId=${compId}`);
        prefetchApi(`/api/expenses?companyId=${compId}${fyQuery}`);
        prefetchApi(`/api/reports?companyId=${compId}&type=pnl${fyQuery}`);
      }
    };

    if (typeof window !== 'undefined') {
      if ('requestIdleCallback' in window) {
        (window as any).requestIdleCallback(warmUp);
      } else {
        setTimeout(warmUp, 50);
      }
    }
  }, [selectedCompany?._id, selectedFY?._id]);

  // Prefetch API data on group hover for zero-latency load
  const handlePrefetchGroup = (groupLabel: string) => {
    const compId = selectedCompany?._id;
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    if (!compId) return;
    if (groupLabel === 'Sales') {
      prefetchApi(`/api/quotations?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/quotations?companyId=${compId}`);
      prefetchApi(`/api/invoices?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/invoices?companyId=${compId}`);
      prefetchApi(`/api/payments?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/payments?companyId=${compId}`);
      prefetchApi(`/api/credit-notes?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/refund-notes?companyId=${compId}${fyQuery}`);
    } else if (groupLabel === 'Air Ticketing') {
      prefetchApi(`/api/tickets?companyId=${compId}${fyQuery}`);
      prefetchApi(`/api/tickets?companyId=${compId}`);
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
      className={`bg-white dark:bg-slate-950 flex flex-col h-screen sticky top-0 z-30 select-none text-slate-800 dark:text-slate-100 transition-all duration-300 ease-in-out flex-shrink-0 ${
        sidebarCollapsed
          ? 'w-0 border-r-0 overflow-hidden opacity-0 pointer-events-none'
          : 'w-64 border-r border-slate-200 dark:border-slate-800/80 opacity-100'
      }`}
      aria-hidden={sidebarCollapsed}
    >
      {/* Brand Header */}
      <div className="py-4 px-4 flex flex-col items-center justify-center border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-950 min-w-[256px]">
        <button
          type="button"
          onClick={handleToggleSidebar}
          className="w-full flex flex-col items-center justify-center text-center hover:opacity-85 transition group cursor-pointer focus:outline-none"
          title="Click to close sidebar (Ctrl+B)"
        >
          {/* Light Theme Logo */}
          <img
            src="/images/logo.png"
            alt="Season Travels"
            className="dark:hidden w-full max-w-[205px] h-auto max-h-10 object-contain mx-auto"
          />
          {/* Dark Theme Logo */}
          <img
            src="/images/logo-dark.png"
            alt="Season Travels"
            className="hidden dark:block w-full max-w-[205px] h-auto max-h-10 object-contain mx-auto"
          />

          <div className="w-full flex items-center justify-center space-x-2 mt-2 px-1">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-[10px] font-medium tracking-[0.22em] text-slate-500 dark:text-slate-400 uppercase whitespace-nowrap">
              Accounting System
            </span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>
        </button>
      </div>

      {/* Main Navigation Scrollable */}
      <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1.5 min-w-[256px]">
        {/* Dashboard Direct Link */}
        <Link
          href="/"
          prefetch={true}
          onPointerDown={() => {
            setOptimisticHref('/');
            router.prefetch('/');
          }}
          onClick={() => {
            setOptimisticHref('/');
          }}
          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-75 active:scale-[0.98] ${
            activePath === '/'
              ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold border border-sky-500/20 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900/80'
          }`}
        >
          <div className="flex items-center space-x-3">
            <LayoutDashboard className="w-4 h-4 text-sky-500 dark:text-sky-400" />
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
                    ? 'text-sky-600 dark:text-sky-400 bg-sky-50/80 dark:bg-slate-900/60'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900/50'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  <Icon className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                  <span>{group.label}</span>
                </div>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                )}
              </button>

              {isOpen && (
                <div className="mt-1 ml-4 pl-3 border-l border-slate-200 dark:border-slate-800 space-y-1">
                  {group.items.map((item) => {
                    const isActive = activePath === item.href;

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={true}
                        onPointerDown={() => {
                          setOptimisticHref(item.href);
                          router.prefetch(item.href);
                        }}
                        onClick={() => {
                          setOptimisticHref(item.href);
                        }}
                        className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-75 active:scale-[0.98] ${
                          isActive
                            ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 font-semibold border border-sky-500/20'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900/60'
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
      <div className="p-4 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-400 dark:text-slate-500 text-center font-mono min-w-[256px]">
        Season Travels Platform v1.0
      </div>
    </aside>
  );
}

export default Sidebar;
