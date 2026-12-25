'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { startNavigationProgress } from '@/components/ui/TopProgressBar';
import { fetchApi, hasCachedApiData, withBasePath } from '@/lib/client-api';
import {
  LayoutDashboard,
  Plane,
  Receipt,
  Package,
  Users,
  Building,
  ShoppingBag,
  Calculator,
  BarChart3,
  Mail,
  ShieldCheck,
  Settings,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

interface NavGroup {
  label: string;
  icon: any;
  href?: string;
  items?: { label: string; href: string }[];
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

  // Background idle prefetch of all sidebar routes so clicks feel instant
  useEffect(() => {
    if (!selectedCompany?._id) return;
    const allRoutes = navGroups.flatMap((g) => (g.href ? [g.href] : (g.items || []).map((i) => i.href)));
    let idx = 0;
    const timer = setInterval(() => {
      if (idx >= allRoutes.length) {
        clearInterval(timer);
        return;
      }
      const route = allRoutes[idx++];
      if (route !== pathname) {
        router.prefetch(route);
      }
    }, 200);
    return () => clearInterval(timer);
  }, [selectedCompany?._id]);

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

  const prefetchRoute = (href: string) => {
    router.prefetch(href);
    const compId = selectedCompany?._id;
    if (!compId) return;
    const fyParam = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    const apiMap: Record<string, string> = {
      '/vendors': `/api/vendors?companyId=${compId}&search=`,
      '/purchases/bills': `/api/bills?companyId=${compId}`,
      '/items': `/api/items?companyId=${compId}`,
      '/customers': `/api/customers?companyId=${compId}&search=`,
      '/sales/quotations': `/api/quotations?companyId=${compId}${fyParam}`,
      '/sales/invoices': `/api/invoices?companyId=${compId}${fyParam}`,
    };
    const apiUrl = apiMap[href];
    if (apiUrl && !hasCachedApiData(apiUrl)) {
      void fetchApi(apiUrl);
    }
  };

  const toggleGroup = (label: string, isCurrentlyOpen: boolean, items?: { label: string; href: string }[]) => {
    setOpenGroups(() => {
      // Single-accordion: explicitly set every group so active groups stay closed when switching
      const updated: Record<string, boolean> = {};
      navGroups.forEach((g) => {
        updated[g.label] = g.label === label ? !isCurrentlyOpen : false;
      });
      if (!isCurrentlyOpen) {
        items?.forEach((it) => prefetchRoute(it.href));
      }
      cachedOpenGroups = updated;
      return updated;
    });
  };

  const handleNavigate = (href: string) => {
    setOptimisticHref(href);
    startNavigationProgress();
  };

  const navGroups: NavGroup[] = [
    {
      label: 'Sales',
      icon: Receipt,
      items: [
        { label: 'Quotations', href: '/sales/quotations' },
        { label: 'Invoices', href: '/sales/invoices' },
        { label: 'Payments', href: '/sales/payments' },
        { label: 'Credit Notes', href: '/sales/credit-notes' },
      ],
    },
    {
      label: 'Purchases',
      icon: ShoppingBag,
      items: [
        { label: 'Vendors', href: '/vendors' },
        { label: 'Bills', href: '/purchases/bills' },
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
      label: 'Accounting',
      icon: Calculator,
      items: [
        { label: 'Expenses', href: '/accounting/expenses' },
        { label: 'Chart of Accounts', href: '/accounting/chart-of-accounts' },
        { label: 'Financial Years', href: '/accounting/financial-years' },
        { label: 'Exchange Rates', href: '/accounting/exchange-rates' },
      ],
    },
    {
      label: 'Reports',
      icon: BarChart3,
      href: '/reports',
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
            src={withBasePath('/images/logo-dark.png')}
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
          onPointerDown={() => handleNavigate('/')}
          onClick={() => handleNavigate('/')}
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

        {/* Collapsible Groups & Direct Links */}
        {navGroups.map((group) => {
          const Icon = group.icon;

          if (group.href) {
            const isDirectActive =
              activePath === group.href || activePath.startsWith(group.href.split('?')[0]);
            return (
              <div key={group.label} className="pt-1">
                <Link
                  href={group.href}
                  prefetch={true}
                  onMouseEnter={() => prefetchRoute(group.href!)}
                  onPointerDown={() => handleNavigate(group.href!)}
                  onClick={() => handleNavigate(group.href!)}
                  className={`w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider transition ${
                    isDirectActive
                      ? 'text-sky-400 bg-slate-900/60'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
                  }`}
                >
                  <div className="flex items-center space-x-2.5">
                    <Icon className="w-4 h-4 text-slate-400" />
                    <span>{group.label}</span>
                  </div>
                </Link>
              </div>
            );
          }

          const items = group.items || [];
          const isGroupActive = items.some(
            (item) => activePath === item.href || (item.href !== '/' && activePath.startsWith(item.href.split('?')[0]))
          );
          const isOpen = openGroups[group.label] !== undefined ? openGroups[group.label] : isGroupActive;

          return (
            <div key={group.label} className="pt-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.label, isOpen, items)}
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
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-300 ease-in-out ${
                    isOpen ? 'rotate-0' : '-rotate-90'
                  }`}
                />
              </button>

              {/* Animated dropdown — always rendered, collapsed via CSS grid */}
              <div
                className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
                  isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                }`}
              >
                <div className="overflow-hidden">
                  <div className="mt-1 ml-4 pl-3 border-l border-slate-800 space-y-1 py-1">
                    {items.map((item) => {
                      const isActive = activePath === item.href;

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          prefetch={true}
                          onMouseEnter={() => prefetchRoute(item.href)}
                          onFocus={() => prefetchRoute(item.href)}
                          onPointerDown={() => handleNavigate(item.href)}
                          onClick={() => handleNavigate(item.href)}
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
                </div>
              </div>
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
