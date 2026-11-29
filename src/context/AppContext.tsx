'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { ICompany, IFinancialYear, IUser } from '@/types';
import { fetchApi } from '@/lib/client-api';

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
  logout: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<IUser | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cached_user');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return null;
  });

  const [companies, setCompanies] = useState<ICompany[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cached_companies');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  const [selectedCompany, setSelectedCompanyState] = useState<ICompany | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cached_selected_company');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return null;
  });

  const [financialYears, setFinancialYears] = useState<IFinancialYear[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cached_fy_list');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  const [selectedFY, setSelectedFYState] = useState<IFinancialYear | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('cached_selected_fy');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return null;
  });

  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('token');
      const savedUser = localStorage.getItem('cached_user');
      if (token && savedUser) return false;
    }
    return true;
  });
  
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

  const refreshData = async () => {
    if (!user) {
      setIsLoading(true);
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
    } else {
      setUser(null);
      localStorage.removeItem('cached_user');
    }
    setIsLoading(false);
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
    setSelectedCompanyState(company);
    if (company._id) {
      localStorage.setItem('selectedCompanyId', company._id);
      localStorage.setItem('cached_selected_company', JSON.stringify(company));
      const fyRes = await fetchApi(`/api/financial-years?companyId=${company._id}`);
      let openFY: IFinancialYear | null = null;
      if (fyRes.success && fyRes.data) {
        setFinancialYears(fyRes.data);
        localStorage.setItem('cached_fy_list', JSON.stringify(fyRes.data));
        openFY = fyRes.data.find((f: IFinancialYear) => f.status === 'OPEN') || fyRes.data[0] || null;
        if (openFY) {
          localStorage.setItem('cached_selected_fy', JSON.stringify(openFY));
        }
      }
      setSelectedFYState(openFY);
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
    window.location.href = '/login';
  };

  useEffect(() => {
    refreshData();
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
