'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { ICompany, IFinancialYear, IUser } from '@/types';
import { fetchApi, getCachedData, getToken, isTokenExpired, prefetchApi, withBasePath } from '@/lib/client-api';

interface AppContextType {
  user: IUser | null;
  companies: ICompany[];
  selectedCompany: ICompany | null;
  financialYears: IFinancialYear[];
  selectedFY: IFinancialYear | null;
  setSelectedCompany: (comp: ICompany) => void;
  setSelectedFY: (fy: IFinancialYear | null) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  isLoading: boolean;
  refreshData: () => Promise<void>;
  itemLogosMap: Record<string, string>;
  refreshItemLogos: (force?: boolean) => Promise<void>;
  logout: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<IUser | null>(null);
  const [companies, setCompanies] = useState<ICompany[]>([]);
  const [selectedCompany, setSelectedCompanyState] = useState<ICompany | null>(null);
  const [financialYears, setFinancialYears] = useState<IFinancialYear[]>([]);
  const [selectedFY, setSelectedFYState] = useState<IFinancialYear | null>(null);
  const [itemLogosMap, setItemLogosMap] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  
  // Theme state defaulting to 'light'
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // Sidebar collapsed state
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  useEffect(() => {
    try {
      const savedSidebar = localStorage.getItem('sidebarCollapsed');
      if (savedSidebar === 'true') {
        setSidebarCollapsed(true);
      }
    } catch (e) {
      // Ignore localStorage errors
    }
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sidebarCollapsed', String(next));
      } catch (e) {
        // Ignore localStorage errors
      }
      return next;
    });
  };

  // Keyboard shortcut Ctrl+B / Cmd+B to toggle sidebar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        const target = e.target as HTMLElement;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') as 'light' | 'dark' | null;
    const initialTheme = savedTheme || 'light';
    setTheme(initialTheme);
    if (initialTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    localStorage.setItem('theme', nextTheme);
    if (nextTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const refreshData = async (silent = false) => {
    const hasCachedUser = typeof window !== 'undefined' && Boolean(localStorage.getItem('cached_user'));
    if (!silent && !user && !hasCachedUser) {
      setIsLoading(true);
    }

    try {
      // If there's no token, or it's expired/malformed, skip the backend call
      // entirely so the backend never sees an unnecessary 401.
      const token = getToken();
      if (!token || isTokenExpired(token)) {
        localStorage.removeItem('token');
        setUser(null);
        localStorage.removeItem('cached_user');
        return;
      }

      const res = await fetchApi('/api/auth/me');
      if (res.success && res.user) {
        setUser(res.user);
        localStorage.setItem('cached_user', JSON.stringify(res.user));

        // Prioritize Sweden (SEK) at the top
        const sortedCompanies = [...(res.companies || [])].sort((a: ICompany, b: ICompany) => {
          const aIsSE = a.code === 'SE' || a.defaultCurrency === 'SEK' || a.country === 'Sweden';
          const bIsSE = b.code === 'SE' || b.defaultCurrency === 'SEK' || b.country === 'Sweden';
          if (aIsSE && !bIsSE) return -1;
          if (!aIsSE && bIsSE) return 1;
          return (a.name || '').localeCompare(b.name || '');
        });
        setCompanies(sortedCompanies);
        localStorage.setItem('cached_companies', JSON.stringify(sortedCompanies));

        if (sortedCompanies.length > 0) {
          const savedCompId = localStorage.getItem('selectedCompanyId');
          const matched = sortedCompanies.find((c: ICompany) => c._id === savedCompId) || sortedCompanies[0];
          setSelectedCompanyState(matched);
          localStorage.setItem('cached_selected_company', JSON.stringify(matched));

          let openFY: IFinancialYear | null = null;
          if (matched._id) {
            const fyRes = await fetchApi(`/api/financial-years?companyId=${matched._id}`);
            if (fyRes.success && fyRes.data) {
              setFinancialYears(fyRes.data);
              localStorage.setItem('cached_fy_list', JSON.stringify(fyRes.data));
              openFY = fyRes.data.find((f: IFinancialYear) => f.status === 'OPEN') || fyRes.data[0] || null;
              if (openFY) {
                localStorage.setItem('cached_selected_fy', JSON.stringify(openFY));
              }
            }
          }
          setSelectedFYState(openFY);
        }
      } else if (res.unauthorized) {
        setUser(null);
        localStorage.removeItem('cached_user');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const loadFinancialYears = async (companyId: string) => {
    const res = await fetchApi(`/api/financial-years?companyId=${companyId}`);
    if (res.success && res.data) {
      setFinancialYears(res.data);
      localStorage.setItem('cached_fy_list', JSON.stringify(res.data));
      const openFY = res.data.find((f: IFinancialYear) => f.status === 'OPEN') || res.data[0] || null;
      setSelectedFYState(openFY);
      if (openFY) {
        localStorage.setItem('cached_selected_fy', JSON.stringify(openFY));
      }
    }
  };

  const setSelectedCompany = async (company: ICompany) => {
    const cachedFYs = company._id ? getCachedData<IFinancialYear[]>(`/api/financial-years?companyId=${company._id}`) : null;
    if (Array.isArray(cachedFYs) && cachedFYs.length > 0) {
      const openFY = cachedFYs.find((f) => f.status === 'OPEN') || cachedFYs[0] || null;
      setFinancialYears(cachedFYs);
      setSelectedFYState(openFY);
      if (openFY) localStorage.setItem('cached_selected_fy', JSON.stringify(openFY));
      localStorage.setItem('cached_fy_list', JSON.stringify(cachedFYs));
    }

    setSelectedCompanyState(company);
    if (company._id) {
      localStorage.setItem('selectedCompanyId', company._id);
      localStorage.setItem('cached_selected_company', JSON.stringify(company));
      const fyRes = await fetchApi(`/api/financial-years?companyId=${company._id}`);
      if (fyRes.success && fyRes.data) {
        const openFY = fyRes.data.find((f: IFinancialYear) => f.status === 'OPEN') || fyRes.data[0] || null;
        if (!cachedFYs || cachedFYs.length === 0 || openFY?._id !== selectedFY?._id) {
          setFinancialYears(fyRes.data);
          setSelectedFYState(openFY);
        }
        localStorage.setItem('cached_fy_list', JSON.stringify(fyRes.data));
        if (openFY) {
          localStorage.setItem('cached_selected_fy', JSON.stringify(openFY));
        }
      }
    }
  };

  const setSelectedFY = (fy: IFinancialYear | null) => {
    setSelectedFYState(fy);
    if (fy) {
      localStorage.setItem('cached_selected_fy', JSON.stringify(fy));
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('selectedCompanyId');
    localStorage.removeItem('cached_user');
    localStorage.removeItem('cached_companies');
    localStorage.removeItem('cached_selected_company');
    localStorage.removeItem('cached_fy_list');
    localStorage.removeItem('cached_selected_fy');
    setUser(null);
    window.location.href = withBasePath('/login');
  };

  useEffect(() => {
    // Immediately hydrate from client local cache on mount
    try {
      const savedUser = localStorage.getItem('cached_user');
      const savedCompanies = localStorage.getItem('cached_companies');
      const savedCompany = localStorage.getItem('cached_selected_company');
      const savedFYs = localStorage.getItem('cached_fy_list');
      const savedFY = localStorage.getItem('cached_selected_fy');

      if (savedUser) setUser(JSON.parse(savedUser));
      if (savedCompanies) setCompanies(JSON.parse(savedCompanies));
      if (savedCompany) {
        const parsedComp = JSON.parse(savedCompany);
        setSelectedCompanyState(parsedComp);
        if (parsedComp?._id) {
          try {
            const rawLogos = localStorage.getItem(`st_item_logos_${parsedComp._id}`);
            if (rawLogos) setItemLogosMap(JSON.parse(rawLogos));
          } catch {}
        }
      }
      if (savedFYs) setFinancialYears(JSON.parse(savedFYs));
      if (savedFY) setSelectedFYState(JSON.parse(savedFY));
      if (savedUser) setIsLoading(false);
    } catch {}

    refreshData(true);
  }, []);

  const compressAndStoreLogos = async (companyId: string, rawMap: Record<string, string>) => {
    if (typeof window === 'undefined' || !companyId || !rawMap) return;
    const urlCache = new Map<string, string>();
    const compactMap: Record<string, string> = {};

    await Promise.all(
      Object.entries(rawMap).map(async ([k, val]) => {
        if (!val) return;
        if (!val.startsWith('data:image') || val.length <= 16000) {
          compactMap[k] = val;
          return;
        }
        if (urlCache.has(val)) {
          compactMap[k] = urlCache.get(val)!;
          return;
        }
        try {
          const thumb = await new Promise<string>((resolve) => {
            const img = new Image();
            img.onload = () => {
              const maxDim = 96;
              const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
              const canvas = document.createElement('canvas');
              canvas.width = Math.max(1, Math.round((img.width || maxDim) * scale));
              canvas.height = Math.max(1, Math.round((img.height || maxDim) * scale));
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const out = canvas.toDataURL('image/png');
                resolve(out.length < val.length ? out : val);
              } else {
                resolve(val);
              }
            };
            img.onerror = () => resolve(val);
            img.src = val;
          });
          urlCache.set(val, thumb);
          compactMap[k] = thumb;
        } catch {
          compactMap[k] = val;
        }
      })
    );

    setItemLogosMap(compactMap);
    try {
      localStorage.setItem(`st_item_logos_${companyId}`, JSON.stringify(compactMap));
    } catch {}
  };

  const refreshItemLogos = async (force = false) => {
    const cid = selectedCompany?._id;
    if (!cid || !getToken()) return;
    try {
      const rawLogos = localStorage.getItem(`st_item_logos_${cid}`);
      if (rawLogos) {
        setItemLogosMap(JSON.parse(rawLogos));
      } else {
        setItemLogosMap({});
      }
    } catch {}

    const url = `/api/items?action=logos&companyId=${cid}`;
    const res = await fetchApi<Record<string, string>>(url, force ? { cache: 'no-store' } : {});
    if (res.success && res.data && typeof res.data === 'object') {
      await compressAndStoreLogos(cid, res.data);
    }
  };

  useEffect(() => {
    if (selectedCompany?._id && user) {
      refreshItemLogos(false);
    }
  }, [selectedCompany?._id, user?._id]);

  // Global handler: on any 401 Unauthorized API response, clear the bad token,
  // reset the user session and redirect to login so the page never stays stuck
  // in a loading state with an invalid/expired token.
  useEffect(() => {
    const handleUnauthorized = () => {
      localStorage.removeItem('token');
      setUser(null);
      setIsLoading(false);
      if (
        typeof window !== 'undefined' &&
        window.location.pathname !== withBasePath('/login')
      ) {
        window.location.href = withBasePath('/login');
      }
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        companies,
        selectedCompany,
        financialYears,
        selectedFY,
        setSelectedCompany,
        setSelectedFY,
        theme,
        toggleTheme,
        sidebarCollapsed,
        toggleSidebar,
        setSidebarCollapsed,
        isLoading,
        refreshData,
        itemLogosMap,
        refreshItemLogos,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
