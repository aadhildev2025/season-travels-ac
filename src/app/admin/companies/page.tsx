'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi, clearApiCache, withBasePath } from '@/lib/client-api';
import { deleteAttachmentFiles } from '@/lib/file-upload';
import { syncBranchToOneCom } from '@/lib/onecom-sync';
import {
  Building2,
  Save,
  Check,
  User,
  Shield,
  Key,
  Mail,
  Lock,
  Plus,
  Users,
  Globe,
  Edit2,
  Trash2,
  Power,
  X,
  Search,
  UserPlus,
  CheckCircle2,
  FileText,
  Palette,
} from 'lucide-react';

export default function CompaniesPage() {
  const { user, selectedCompany, setSelectedCompany, companies = [], refreshData } = useApp();

  // Tab State: 'profile', 'users', 'company', or 'pdf'
  const [activeTab, setActiveTab] = useState<'profile' | 'users' | 'company' | 'pdf'>('company');

  // User Profile Form State
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileUsername, setProfileUsername] = useState(user?.username || '');
  const [profileEmail, setProfileEmail] = useState(user?.email || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // User Management State (Super Admin)
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState('');

  // User Modal State (Add / Edit User)
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [modalName, setModalName] = useState('');
  const [modalUsername, setModalUsername] = useState('');
  const [modalEmail, setModalEmail] = useState('');
  const [modalPassword, setModalPassword] = useState('');
  const [modalRole, setModalRole] = useState<'SUPER_ADMIN' | 'COMPANY_ADMIN' | 'ACCOUNTANT' | 'STAFF'>('STAFF');
  const [modalAssignedCompanies, setModalAssignedCompanies] = useState<string[]>([]);
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSuccess, setModalSuccess] = useState<string | null>(null);

  // Company Form State
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [clearingTestData, setClearingTestData] = useState(false);
  const [syncingOneCom, setSyncingOneCom] = useState(false);
  const [oneComSyncMsg, setOneComSyncMsg] = useState<string | null>(null);
  const [clearTestMsg, setClearTestMsg] = useState<string | null>(null);
  const [attachmentCleanupYear, setAttachmentCleanupYear] = useState<string>(() =>
    String(new Date().getFullYear())
  );
  const [clearingAttachments, setClearingAttachments] = useState(false);
  const [clearAttMsg, setClearAttMsg] = useState<string | null>(null);

  const handleClearAttachmentsByYear = async (scope: 'current' | 'all' = 'current') => {
    const targetCompanyId = scope === 'current' && selectedCompany?._id ? selectedCompany._id : 'ALL';
    const targetLabel =
      scope === 'current' && selectedCompany?.name
        ? `the ${selectedCompany.name} branch`
        : 'ALL branches';
    const yearLabel = attachmentCleanupYear === 'ALL' ? 'ALL years' : `year ${attachmentCleanupYear}`;

    if (
      !confirm(
        `Are you sure you want to permanently remove ALL uploaded attachments (JPG, PNG, PDF) from Invoices and Vendor Bills for ${yearLabel} in ${targetLabel}?`
      )
    ) {
      return;
    }

    setClearingAttachments(true);
    setClearAttMsg(null);
    try {
      const res = await fetchApi('/api/admin/clear-attachments', {
        method: 'POST',
        body: JSON.stringify({
          year: attachmentCleanupYear,
          companyId: targetCompanyId,
        }),
      });
      if (res.success && res.data) {
        const urls: string[] = Array.isArray(res.data.deletedUrls) ? res.data.deletedUrls : [];
        let filesDeleted = 0;
        if (urls.length > 0) {
          filesDeleted = await deleteAttachmentFiles(urls);
        }
        clearApiCache();
        setClearAttMsg(
          `✓ Removed attachments from ${res.data.clearedInvoices || 0} invoice(s) and ${res.data.clearedBills || 0} bill(s) for ${yearLabel}${
            filesDeleted > 0 ? ` (${filesDeleted} file(s) deleted from One.com)` : ''
          }.`
        );
      } else {
        alert(res.error || 'Failed to remove attachments');
      }
    } catch (err: any) {
      alert(err?.message || 'Failed to remove attachments');
    } finally {
      setClearingAttachments(false);
    }
  };

  const handleClearTestData = async (scope: 'current' | 'all' = 'all') => {
    const targetCompanyId = scope === 'current' && selectedCompany?._id ? selectedCompany._id : 'ALL';
    const targetLabel =
      scope === 'current' && selectedCompany?.name
        ? `the ${selectedCompany.name} branch`
        : 'ALL branches';

    if (
      !confirm(
        `Are you sure you want to permanently clear Quotations, Invoices, Vendor Bills, Payments, Refund Notes, Credit Notes, Expenses, and Tickets in ${targetLabel}? Customers, Vendors, Items, Users, and Settings will NOT be deleted.`
      )
    ) {
      return;
    }
    setClearingTestData(true);
    setClearTestMsg(null);
    clearApiCache();
    try {
      const res = await fetchApi('/api/admin/clear-test-data', {
        method: 'POST',
        body: JSON.stringify({ companyId: targetCompanyId }),
      });
      if (res.success) {
        clearApiCache();
        setClearTestMsg(
          `✓ All Quotations, Invoices, Bills, Refund Notes, Credit Notes, Payments, and Expenses have been cleared for ${targetLabel}.`
        );
      } else {
        alert(res.error || 'Failed to clear test data');
      }
    } catch (err: any) {
      alert(err?.message || 'Failed to clear test data');
    } finally {
      setClearingTestData(false);
    }
  };

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [swiftCode, setSwiftCode] = useState('');
  const [invoicePrefix, setInvoicePrefix] = useState('');
  const [startInvoiceNum, setStartInvoiceNum] = useState<string>('1001');
  const [startQuoteNum, setStartQuoteNum] = useState<string>('1001');
  const [startBillNum, setStartBillNum] = useState<string>('1001');
  const [startCreditNoteNum, setStartCreditNoteNum] = useState<string>('1001');
  const [startPaymentNum, setStartPaymentNum] = useState<string>('1001');
  const [startExpenseNum, setStartExpenseNum] = useState<string>('1001');
  const [startTicketNum, setStartTicketNum] = useState<string>('1001');
  const [terms, setTerms] = useState('');
  const [footer, setFooter] = useState('');

  // PDF Customization State
  const [pdfPrimaryColor, setPdfPrimaryColor] = useState('#0284c7');
  const [pdfInvoiceTitle, setPdfInvoiceTitle] = useState('INVOICE');
  const [pdfQuotationTitle, setPdfQuotationTitle] = useState('FLIGHT QUOTATION');
  const [pdfBillTitle, setPdfBillTitle] = useState('VENDOR BILL');
  const [pdfCreditNoteTitle, setPdfCreditNoteTitle] = useState('CREDIT NOTE');
  const [pdfInvoiceTerms, setPdfInvoiceTerms] = useState('');
  const [pdfQuotationTerms, setPdfQuotationTerms] = useState('');
  const [pdfBillTerms, setPdfBillTerms] = useState('');
  const [pdfCreditNoteTerms, setPdfCreditNoteTerms] = useState('');
  const [pdfFooterNotes, setPdfFooterNotes] = useState('');
  const [pdfFooterMode, setPdfFooterMode] = useState<'DEFAULT' | 'IMAGES' | 'TEXT' | 'IMAGES_TEXT'>('DEFAULT');
  const [pdfFooterImages, setPdfFooterImages] = useState<string[]>([]);
  const [pdfFooterText, setPdfFooterText] = useState('');
  const [pdfShowBankDetails, setPdfShowBankDetails] = useState(true);
  const [pdfShowAirlineLogo, setPdfShowAirlineLogo] = useState(true);
  const [pdfShowPaidStamp, setPdfShowPaidStamp] = useState(true);
  const [pdfCustomLogoUrl, setPdfCustomLogoUrl] = useState('');
  const [pdfLetterheadUrl, setPdfLetterheadUrl] = useState('');
  const [pdfLetterheadGallery, setPdfLetterheadGallery] = useState<string[]>([]);
  const [pdfUseLetterhead, setPdfUseLetterhead] = useState(false);
  const [pdfContentTopMargin, setPdfContentTopMargin] = useState(58);
  const [pdfContentBottomMargin, setPdfContentBottomMargin] = useState(30);
  const [pdfSaving, setPdfSaving] = useState(false);
  const [pdfSaved, setPdfSaved] = useState(false);
  // Logo drag position state (percentage of canvas width/height)
  // Standard A4 margin: 14mm / 210mm = 6.67%, top: 12mm / 297mm = 4.04%, width: 56mm / 210mm = 26.67%
  const [logoX, setLogoX] = useState(6.67);   // % from left
  const [logoY, setLogoY] = useState(4.04);   // % from top
  const [logoWidth, setLogoWidth] = useState(26.67); // % of canvas width
  const [isDraggingLogo, setIsDraggingLogo] = useState(false);
  const [dragStart, setDragStart] = useState<{mx:number;my:number;lx:number;ly:number} | null>(null);
  const [blockOffsets, setBlockOffsets] = useState<Record<string, { x: number; y: number }>>({});
  const [draggingBlock, setDraggingBlock] = useState<{ id: string; mx: number; my: number; bx: number; by: number } | null>(null);
  const [pdfPreviewMode, setPdfPreviewMode] = useState<'invoice' | 'quotation' | 'bill' | 'creditNote'>('invoice');
  const pdfCanvasRef = React.useRef<HTMLDivElement>(null);
  const footerCanvasRef = React.useRef<HTMLDivElement>(null);

  type FooterItemType = {
    id: string;
    type: 'IMAGE' | 'TEXT';
    src?: string;
    text?: string;
    x: number;
    y: number;
    height?: number;
    fontSize?: number;
    bold?: boolean;
    color?: string;
    align?: 'left' | 'center' | 'right';
  };
  type FooterTemplateConfig = {
    mode: 'DEFAULT' | 'CUSTOM';
    items: FooterItemType[];
  };
  type FooterTemplatesMap = {
    sales: FooterTemplateConfig;
    bill: FooterTemplateConfig;
    creditNote: FooterTemplateConfig;
  };

  const defaultFooterTemplates: FooterTemplatesMap = {
    sales: { mode: 'DEFAULT', items: [] },
    bill: { mode: 'DEFAULT', items: [] },
    creditNote: { mode: 'DEFAULT', items: [] },
  };
  const [footerTemplates, setFooterTemplates] = useState<FooterTemplatesMap>(defaultFooterTemplates);
  const [draggingFooterItem, setDraggingFooterItem] = useState<{
    id: string;
    mx: number;
    my: number;
    ix: number;
    iy: number;
  } | null>(null);

  const activeFooterKey: 'sales' | 'bill' | 'creditNote' =
    pdfPreviewMode === 'invoice' || pdfPreviewMode === 'quotation'
      ? 'sales'
      : pdfPreviewMode === 'bill'
      ? 'bill'
      : 'creditNote';

  const activeFooterTpl = footerTemplates[activeFooterKey];

  const updateActiveFooterTpl = (updater: (prev: FooterTemplateConfig) => FooterTemplateConfig) => {
    setFooterTemplates((prev) => ({
      ...prev,
      [activeFooterKey]: updater(prev[activeFooterKey]),
    }));
  };

  useEffect(() => {
    if (!draggingBlock && !isDraggingLogo) return;
    const onMove = (e: MouseEvent) => {
      if (draggingBlock) {
        const dx = e.clientX - draggingBlock.mx;
        const dy = e.clientY - draggingBlock.my;
        setBlockOffsets((prev) => ({
          ...prev,
          [draggingBlock.id]: { x: draggingBlock.bx + dx, y: draggingBlock.by + dy },
        }));
        return;
      }
      if (isDraggingLogo && dragStart && pdfCanvasRef.current && !pdfUseLetterhead) {
        const rect = pdfCanvasRef.current.getBoundingClientRect();
        const dx = ((e.clientX - dragStart.mx) / rect.width) * 100;
        const dy = ((e.clientY - dragStart.my) / rect.height) * 100;
        setLogoX(Math.max(0, Math.min(100 - logoWidth, Math.round((dragStart.lx + dx) * 10) / 10)));
        setLogoY(Math.max(0, Math.min(20, Math.round((dragStart.ly + dy) * 10) / 10)));
      }
    };
    const onUp = () => {
      setIsDraggingLogo(false);
      setDragStart(null);
      setDraggingBlock(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingBlock, isDraggingLogo, dragStart, logoWidth, pdfUseLetterhead]);

  useEffect(() => {
    if (!draggingFooterItem) return;
    const onMove = (e: MouseEvent) => {
      const rect = footerCanvasRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const dxPct = ((e.clientX - draggingFooterItem.mx) / rect.width) * 100;
      const dyPct = ((e.clientY - draggingFooterItem.my) / rect.height) * 100;
      const nextX = Math.max(0, Math.min(92, Math.round((draggingFooterItem.ix + dxPct) * 10) / 10));
      const nextY = Math.max(0, Math.min(82, Math.round((draggingFooterItem.iy + dyPct) * 10) / 10));
      updateActiveFooterTpl((tpl) => ({
        ...tpl,
        items: tpl.items.map((it) => (it.id === draggingFooterItem.id ? { ...it, x: nextX, y: nextY } : it)),
      }));
    };
    const onUp = () => setDraggingFooterItem(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [draggingFooterItem, activeFooterKey]);

  const startBlockDrag = (id: string, e: React.MouseEvent) => {
    const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;
    e.preventDefault();
    e.stopPropagation();
    const cur = blockOffsets[id] || { x: 0, y: 0 };
    setDraggingBlock({ id, mx: e.clientX, my: e.clientY, bx: cur.x, by: cur.y });
  };

  const getBlockProps = (id: string, label: string) => {
    const off = blockOffsets[id] || { x: 0, y: 0 };
    const isActive = draggingBlock?.id === id;
    return {
      onMouseDown: (e: React.MouseEvent) => startBlockDrag(id, e),
      style: { transform: `translate(${off.x}px, ${off.y}px)` },
      className: `group relative rounded-lg transition-shadow cursor-move border ${
        isActive
          ? 'border-sky-500 ring-2 ring-sky-500/20 bg-sky-50/20 z-30'
          : 'border-transparent hover:border-dashed hover:border-sky-400/70'
      }`,
      'data-drag-label': label,
    };
  };

  // Auto-switch to profile or users tab if URL contains ?tab=...
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam === 'profile') {
        setActiveTab('profile');
      } else if (tabParam === 'users') {
        setActiveTab('users');
      }
    }
  }, []);

  // Sync profile name and username when user loads
  useEffect(() => {
    if (user?.name) {
      setProfileName(user.name);
    }
    if (user?.username) {
      setProfileUsername(user.username);
    }
    if (user?.email) {
      setProfileEmail(user.email);
    }
  }, [user]);

  // Load all users for Super Admin
  const loadUsers = async () => {
    if (user?.role !== 'SUPER_ADMIN') return;
    setLoadingUsers(true);
    const res = await fetchApi('/api/admin/users');
    if (res.success && res.data) {
      setAllUsers(res.data);
    }
    setLoadingUsers(false);
  };

  useEffect(() => {
    if (user?.role === 'SUPER_ADMIN') {
      loadUsers();
    }
  }, [user?.role]);

  // User Modal Actions
  const openAddUserModal = () => {
    setEditingUserId(null);
    setModalName('');
    setModalUsername('');
    setModalEmail('');
    setModalPassword('');
    setModalRole('STAFF');
    // Default to currently selected company or first company
    const defaultCompId = selectedCompany?._id || (companies[0]?._id as string | undefined);
    setModalAssignedCompanies(defaultCompId ? [defaultCompId] : []);
    setModalError(null);
    setModalSuccess(null);
    setUserModalOpen(true);
  };

  const openEditUserModal = (targetUser: any) => {
    setEditingUserId(targetUser._id);
    setModalName(targetUser.name || '');
    setModalUsername(targetUser.username || '');
    setModalEmail(targetUser.email || '');
    setModalPassword('');
    setModalRole(targetUser.role || 'STAFF');
    setModalAssignedCompanies(targetUser.assignedCompanies || []);
    setModalError(null);
    setModalSuccess(null);
    setUserModalOpen(true);
  };

  const handleSaveUserModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setModalSaving(true);

    if (!modalName.trim()) {
      setModalError('Full Name is required.');
      setModalSaving(false);
      return;
    }
    if (!modalUsername.trim()) {
      setModalError('Username is required.');
      setModalSaving(false);
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(modalUsername.trim())) {
      setModalError('Username can only contain letters, numbers, dots, hyphens, and underscores.');
      setModalSaving(false);
      return;
    }
    if (!modalEmail.trim()) {
      setModalError('Email Address is required.');
      setModalSaving(false);
      return;
    }
    if (!editingUserId && (!modalPassword || modalPassword.length < 6)) {
      setModalError('Password must be at least 6 characters.');
      setModalSaving(false);
      return;
    }
    if (modalRole !== 'SUPER_ADMIN' && modalAssignedCompanies.length === 0) {
      setModalError('Please select at least one country for accounting system access.');
      setModalSaving(false);
      return;
    }

    const payload: any = {
      name: modalName.trim(),
      username: modalUsername.trim().toLowerCase(),
      email: modalEmail.trim().toLowerCase(),
      role: modalRole,
      assignedCompanies: modalRole === 'SUPER_ADMIN' ? ['*'] : modalAssignedCompanies,
    };

    if (editingUserId) {
      payload.userId = editingUserId;
      if (modalPassword && modalPassword.trim()) {
        payload.newPassword = modalPassword.trim();
      }
    } else {
      payload.password = modalPassword;
    }

    const res = await fetchApi('/api/admin/users', {
      method: editingUserId ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    });

    if (res.success) {
      setUserModalOpen(false);
      await loadUsers();
    } else {
      setModalError(res.error || 'Failed to save user account.');
    }
    setModalSaving(false);
  };

  const handleToggleUserStatus = async (targetUser: any) => {
    const res = await fetchApi('/api/admin/users', {
      method: 'PATCH',
      body: JSON.stringify({
        userId: targetUser._id,
        isActive: !targetUser.isActive,
      }),
    });
    if (res.success) {
      loadUsers();
    } else {
      alert(res.error || 'Failed to update user status');
    }
  };

  const handleDeleteUser = async (userId: string, email: string) => {
    if (!window.confirm(`Are you sure you want to permanently delete user account ${email}?`)) {
      return;
    }
    const res = await fetchApi(`/api/admin/users?userId=${userId}`, { method: 'DELETE' });
    if (res.success) {
      loadUsers();
    } else {
      alert(res.error || 'Failed to delete user');
    }
  };

  const renderRoleBadge = (role: string) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/25 whitespace-nowrap">
            <Shield className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
            <span>Super Admin</span>
          </span>
        );
      case 'COMPANY_ADMIN':
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25 whitespace-nowrap">
            <Building2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>Company Admin</span>
          </span>
        );
      case 'ACCOUNTANT':
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 whitespace-nowrap">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Accountant</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-500/25 whitespace-nowrap">
            <User className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Staff</span>
          </span>
        );
    }
  };

  const renderCountryBadges = (targetUser: any) => {
    if (
      targetUser.role === 'SUPER_ADMIN' ||
      (targetUser.assignedCompanies && targetUser.assignedCompanies.includes('*'))
    ) {
      return (
        <span className="inline-flex items-center space-x-1.5 text-xs font-semibold text-purple-600 dark:text-purple-400 whitespace-nowrap">
          <Globe className="w-3.5 h-3.5 text-purple-500 shrink-0" />
          <span>All Countries (Global Access)</span>
        </span>
      );
    }

    const validComps = (targetUser.assignedCompanies || [])
      .map((compId: string) => companies.find((c: any) => c._id === compId))
      .filter(Boolean);

    if (validComps.length === 0) {
      return <span className="text-xs text-slate-400 italic">No country assigned</span>;
    }

    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {validComps.map((comp: any, index: number) => (
          <span
            key={comp._id}
            className="inline-flex items-center space-x-1.5 whitespace-nowrap"
            title={comp.name}
          >
            <CountryFlag country={comp.country} code={comp.code} size="sm" />
            <span className="font-medium text-slate-800 dark:text-slate-200">{comp.country}</span>
            {index < validComps.length - 1 && (
              <span className="text-slate-300 dark:text-slate-600 ml-1.5 select-none font-bold">•</span>
            )}
          </span>
        ))}
      </div>
    );
  };

  const filteredUsers = allUsers.filter((u) => {
    if (!userSearch.trim()) return true;
    const term = userSearch.toLowerCase();
    return (
      (u.name || '').toLowerCase().includes(term) ||
      (u.username || '').toLowerCase().includes(term) ||
      (u.email || '').toLowerCase().includes(term) ||
      (u.role || '').toLowerCase().includes(term)
    );
  });

  const renderUsersTable = () => (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
      <table className="w-full text-left text-xs border-collapse">
        <thead className="bg-slate-50 dark:bg-slate-900/80 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
          <tr>
            <th className="px-5 py-3.5 w-[28%] min-w-[220px]">User & Login ID</th>
            <th className="px-4 py-3.5 w-[16%] min-w-[140px]">Security Role</th>
            <th className="px-4 py-3.5 w-[36%] min-w-[260px]">Country Accounting Access</th>
            <th className="px-4 py-3.5 w-[10%] min-w-[90px]">Status</th>
            <th className="px-5 py-3.5 w-[10%] min-w-[100px] text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {loadingUsers ? (
            <tr>
              <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                Loading team users...
              </td>
            </tr>
          ) : filteredUsers.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                No users found. Click &quot;Add New User&quot; to create one.
              </td>
            </tr>
          ) : (
            filteredUsers.map((u) => {
              const isCurrentUser = user?._id === u._id || user?.email === u.email;
              return (
                <tr key={u._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition">
                  {/* User & Email */}
                  <td className="px-5 py-3.5 align-middle">
                    <div className="flex items-center space-x-3">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500/20 to-sky-600/10 text-sky-600 dark:text-sky-400 border border-sky-500/25 flex items-center justify-center font-bold text-xs shrink-0">
                        {(u.name || 'U').substring(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center space-x-1.5 truncate">
                          <span className="truncate">{u.name}</span>
                          {u.username && (
                            <span className="text-[10px] font-mono font-semibold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 px-1.5 py-0.5 rounded border border-sky-200 dark:border-sky-800/80 shrink-0">
                              @{u.username}
                            </span>
                          )}
                          {isCurrentUser && (
                            <span className="text-[9px] font-bold uppercase bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25 px-1.5 py-0.5 rounded shrink-0">
                              You
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">{u.email}</div>
                      </div>
                    </div>
                  </td>

                  {/* Security Role */}
                  <td className="px-4 py-3.5 align-middle">
                    {renderRoleBadge(u.role)}
                  </td>

                  {/* Country Accounting Access */}
                  <td className="px-4 py-3.5 align-middle">
                    {renderCountryBadges(u)}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3.5 align-middle">
                    {u.isActive ? (
                      <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                        <span>Active</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-500/10 text-slate-500 dark:text-slate-400 border border-slate-500/25 whitespace-nowrap">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
                        <span>Inactive</span>
                      </span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="px-5 py-3.5 align-middle text-right">
                    <div className="inline-flex items-center justify-end space-x-1">
                      <button
                        type="button"
                        onClick={() => openEditUserModal(u)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:border-sky-300 dark:hover:border-sky-700/60 hover:bg-sky-50 dark:hover:bg-sky-950/40 transition cursor-pointer"
                        title="Edit User & Country Access"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleUserStatus(u)}
                        disabled={isCurrentUser}
                        className={`p-1.5 rounded-lg border transition ${
                          isCurrentUser
                            ? 'opacity-30 cursor-not-allowed border-transparent text-slate-300 dark:text-slate-700'
                            : u.isActive
                            ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:border-amber-300 dark:hover:border-amber-700/60 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-300 dark:hover:border-emerald-700/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer'
                        }`}
                        title={u.isActive ? 'Deactivate User' : 'Activate User'}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u._id, u.email)}
                        disabled={isCurrentUser}
                        className={`p-1.5 rounded-lg border transition ${
                          isCurrentUser
                            ? 'opacity-30 cursor-not-allowed border-transparent text-slate-300 dark:text-slate-700'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-700/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer'
                        }`}
                        title={isCurrentUser ? 'Cannot delete self' : 'Delete User'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );

  // Sync company details when selected company loads
  useEffect(() => {
    if (selectedCompany) {
      setName(selectedCompany.name || '');
      setEmail(selectedCompany.email || '');
      setPhone(selectedCompany.phone || '');
      setAddress(selectedCompany.address || '');
      setBankName(selectedCompany.bankDetails?.bankName || '');
      setAccountNumber(selectedCompany.bankDetails?.accountNumber || '');
      setSwiftCode(selectedCompany.bankDetails?.swiftCode || '');
      setInvoicePrefix(selectedCompany.prefixes?.invoice || 'INV');
      const sn = (selectedCompany as any).startingNumbers || {};
      setStartInvoiceNum(String(sn.invoice ?? 1001));
      setStartQuoteNum(String(sn.quotation ?? 1001));
      setStartBillNum(String(sn.bill ?? 1001));
      setStartCreditNoteNum(String(sn.creditNote ?? 1001));
      setStartPaymentNum(String(sn.payment ?? 1001));
      setStartExpenseNum(String(sn.expense ?? 1001));
      setStartTicketNum(String(sn.ticket ?? 1001));
      setTerms(selectedCompany.termsAndConditions || '');
      setFooter(selectedCompany.footerText || '');

      const ps = (selectedCompany as any).pdfSettings || {};
      setPdfPrimaryColor(ps.primaryColor || '#0284c7');
      const loadedTitle = ps.invoiceTitle;
      setPdfInvoiceTitle(!loadedTitle || loadedTitle === 'TAX INVOICE' ? 'INVOICE' : loadedTitle);
      setPdfQuotationTitle(ps.quotationTitle || 'FLIGHT QUOTATION');
      setPdfBillTitle(ps.billTitle || 'VENDOR BILL');
      setPdfCreditNoteTitle(ps.creditNoteTitle || 'CREDIT NOTE');
      setPdfInvoiceTerms(ps.invoiceTerms || '');
      setPdfQuotationTerms(ps.quotationTerms || '');
      setPdfBillTerms(ps.billTerms || '');
      setPdfCreditNoteTerms(ps.creditNoteTerms || '');
      setPdfFooterNotes(ps.footerNotes || selectedCompany.footerText || '');
      setPdfFooterMode(ps.footerMode || 'DEFAULT');
      setPdfFooterImages(Array.isArray(ps.footerImages) ? ps.footerImages : []);
      setPdfFooterText(ps.footerText || ps.footerNotes || '');
      const savedTpls = ps.footerTemplates || {};
      setFooterTemplates({
        sales: savedTpls.sales?.items ? savedTpls.sales : { mode: savedTpls.sales?.mode || 'DEFAULT', items: [] },
        bill: savedTpls.bill?.items ? savedTpls.bill : { mode: savedTpls.bill?.mode || 'DEFAULT', items: [] },
        creditNote: savedTpls.creditNote?.items
          ? savedTpls.creditNote
          : { mode: savedTpls.creditNote?.mode || 'DEFAULT', items: [] },
      });
      setPdfShowBankDetails(ps.showBankDetails !== false);
      setPdfShowAirlineLogo(ps.showAirlineLogo !== false);
      setPdfShowPaidStamp(ps.showPaidStamp !== false);
      setPdfCustomLogoUrl(ps.customLogoUrl || '');
      const rawX = typeof ps.logoX === 'number' ? ps.logoX : 6.67;
      setLogoX(rawX <= 3.8 ? 6.67 : rawX);
      const rawY = typeof ps.logoY === 'number' ? ps.logoY : 4.04;
      setLogoY(rawY <= 3.0 ? 4.04 : rawY);
      setLogoWidth(typeof ps.logoWidth === 'number' && ps.logoWidth > 0 ? ps.logoWidth : 26.67);
      // Letterhead gallery
      const gallery: string[] = Array.isArray(ps.letterheadGallery) ? ps.letterheadGallery : (ps.letterheadUrl ? [ps.letterheadUrl] : []);
      setPdfLetterheadGallery(gallery);
      setPdfLetterheadUrl(ps.letterheadUrl || '');
      setPdfUseLetterhead(!!ps.useLetterhead);
      setBlockOffsets(ps.blockOffsets && typeof ps.blockOffsets === 'object' ? ps.blockOffsets : {});
    }
  }, [selectedCompany]);

  // Upload and compress A4 letterhead image (JPG / PNG) — adds to gallery
  const handleA4ImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) {
        alert(`"${file.name}" is not a valid image file. Please upload JPG or PNG.`);
        return;
      }

      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        if (!dataUrl) return;

        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxW = 1240;
          const scale = Math.min(1, maxW / img.width);
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);

          const ctx = canvas.getContext('2d');
          const finalUrl = ctx
            ? (ctx.drawImage(img, 0, 0, canvas.width, canvas.height),
               canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.88))
            : dataUrl;

          // Add to gallery (avoid duplicates)
          setPdfLetterheadGallery((prev) => {
            if (prev.includes(finalUrl)) return prev;
            return [...prev, finalUrl];
          });
          // Auto-select if none active
          setPdfLetterheadUrl((prev) => prev || finalUrl);
          setPdfUseLetterhead(true);
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });

    // Reset input so same file can be re-uploaded
    e.target.value = '';
  };

  // Select a gallery image as the active letterhead
  const handleSelectLetterhead = (url: string) => {
    setPdfLetterheadUrl(url);
    setPdfUseLetterhead(true);
  };

  // Delete a specific image from the gallery
  const handleDeleteGalleryImage = (url: string) => {
    setPdfLetterheadGallery((prev) => prev.filter((u) => u !== url));
    if (pdfLetterheadUrl === url) {
      const remaining = pdfLetterheadGallery.filter((u) => u !== url);
      setPdfLetterheadUrl(remaining[0] || '');
      if (!remaining.length) setPdfUseLetterhead(false);
    }
  };

  const handleRemoveLetterhead = () => {
    setPdfLetterheadUrl('');
    setPdfUseLetterhead(false);
  };

  // Save PDF Customization
  const handlePdfSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?._id) return;

    setPdfSaving(true);
    const res = await fetchApi('/api/companies', {
      method: 'PUT',
      body: JSON.stringify({
        _id: selectedCompany._id,
        pdfSettings: {
          primaryColor: pdfPrimaryColor,
          invoiceTitle: pdfInvoiceTitle,
          quotationTitle: pdfQuotationTitle,
          billTitle: pdfBillTitle,
          creditNoteTitle: pdfCreditNoteTitle,
          invoiceTerms: pdfInvoiceTerms,
          quotationTerms: pdfQuotationTerms,
          billTerms: pdfBillTerms,
          creditNoteTerms: pdfCreditNoteTerms,
          footerNotes: pdfFooterNotes,
          footerMode: pdfFooterMode,
          footerImages: pdfFooterImages,
          footerText: pdfFooterText,
          footerTemplates,
          showBankDetails: pdfShowBankDetails,
          showAirlineLogo: pdfShowAirlineLogo,
          showPaidStamp: pdfShowPaidStamp,
          customLogoUrl: pdfCustomLogoUrl,
          logoX,
          logoY,
          logoWidth,
          letterheadUrl: pdfLetterheadUrl,
          letterheadGallery: pdfLetterheadGallery,
          useLetterhead: pdfUseLetterhead,
          contentTopMargin: pdfContentTopMargin,
          contentBottomMargin: pdfContentBottomMargin,
          blockOffsets,
        },
      }),
    });

    if (res.success) {
      setPdfSaved(true);
      // Immediately sync context & localStorage with the returned updated company
      if (res.data) {
        setSelectedCompany(res.data);
        try {
          localStorage.setItem('cached_selected_company', JSON.stringify(res.data));
          const cachedCompanies = JSON.parse(localStorage.getItem('cached_companies') || '[]');
          const updatedCompanies = cachedCompanies.map((c: any) =>
            c._id === res.data._id ? res.data : c
          );
          localStorage.setItem('cached_companies', JSON.stringify(updatedCompanies));
        } catch {}
      }
      await refreshData();
      setTimeout(() => setPdfSaved(false), 3000);
    } else {
      alert(`Error saving PDF customization: ${res.error}`);
    }
    setPdfSaving(false);
  };

  // Save User Profile (Change Name / Password)
  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim()) {
      alert('Please enter a valid display name.');
      return;
    }
    if (!profileEmail.trim()) {
      alert('Please enter a valid email address.');
      return;
    }
    if (newPassword && newPassword !== confirmPassword) {
      alert('New passwords do not match. Please re-enter.');
      return;
    }

    setProfileSaving(true);
    setProfileError(null);

    const res = await fetchApi('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({
        name: profileName.trim(),
        username: profileUsername.trim().toLowerCase() || undefined,
        email: profileEmail.trim().toLowerCase() || undefined,
        password: newPassword.trim() || undefined,
      }),
    });

    if (res.success) {
      setProfileSaved(true);
      setNewPassword('');
      setConfirmPassword('');
      await refreshData();
      setTimeout(() => setProfileSaved(false), 3000);
    } else {
      setProfileError(res.error || 'Failed to update user profile');
      alert(`Error updating profile: ${res.error}`);
    }
    setProfileSaving(false);
  };

  // Save Company Branding & Settings
  const handleCompanySave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?._id) return;

    setSaving(true);
    const res = await fetchApi('/api/companies', {
      method: 'PUT',
      body: JSON.stringify({
        _id: selectedCompany._id,
        name,
        email,
        phone,
        address,
        bankDetails: {
          bankName,
          accountNumber,
          swiftCode,
        },
        prefixes: {
          ...selectedCompany.prefixes,
          invoice: invoicePrefix,
        },
        startingNumbers: {
          ...(selectedCompany as any).startingNumbers,
          invoice: startInvoiceNum.trim() === '' ? 0 : Math.max(0, Number(startInvoiceNum)),
          quotation: startQuoteNum.trim() === '' ? 0 : Math.max(0, Number(startQuoteNum)),
          bill: startBillNum.trim() === '' ? 0 : Math.max(0, Number(startBillNum)),
          creditNote: startCreditNoteNum.trim() === '' ? 0 : Math.max(0, Number(startCreditNoteNum)),
          payment: startPaymentNum.trim() === '' ? 0 : Math.max(0, Number(startPaymentNum)),
          expense: startExpenseNum.trim() === '' ? 0 : Math.max(0, Number(startExpenseNum)),
          ticket: startTicketNum.trim() === '' ? 0 : Math.max(0, Number(startTicketNum)),
        },
        termsAndConditions: terms,
        footerText: footer,
      }),
    });

    if (res.success) {
      setSaved(true);
      if (res.data) {
        setSelectedCompany(res.data);
        try {
          localStorage.setItem('cached_selected_company', JSON.stringify(res.data));
          const cachedCompanies = JSON.parse(localStorage.getItem('cached_companies') || '[]');
          const updatedCompanies = cachedCompanies.map((c: any) =>
            c._id === res.data._id ? res.data : c
          );
          localStorage.setItem('cached_companies', JSON.stringify(updatedCompanies));
        } catch {}
      }
      await refreshData();
      setTimeout(() => setSaved(false), 3000);
    } else {
      alert(`Error saving settings: ${res.error}`);
    }
    setSaving(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto w-full max-w-6xl">
          {/* Header Title */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                {activeTab === 'profile' ? (
                  <>
                    <User className="w-5 h-5 text-sky-500" />
                    <span>User Profile & Account Settings</span>
                  </>
                ) : activeTab === 'users' ? (
                  <>
                    <Users className="w-5 h-5 text-purple-500" />
                    <span>Team Users & Country Accounting Access</span>
                  </>
                ) : (
                  <>
                    <CountryFlag country={selectedCompany?.country} code={selectedCompany?.code} size="md" />
                    <span>Company Settings & Branding</span>
                  </>
                )}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {activeTab === 'profile'
                  ? 'Update your administrator display name, account credentials, and password.'
                  : activeTab === 'users'
                  ? 'Super Admin control: add user accounts, assign roles, and designate which country accounting systems they can access.'
                  : `Configure company address, bank account details, invoice prefixes, terms & conditions for ${selectedCompany?.name}`}
              </p>
            </div>

            {/* Quick Action: Add User for Super Admin */}
            {user?.role === 'SUPER_ADMIN' && (
              <button
                type="button"
                onClick={openAddUserModal}
                className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-md flex items-center space-x-1.5 transition self-start sm:self-auto cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>+ Add New User</span>
              </button>
            )}

            {/* Saved Indicators */}
            {profileSaved && (
              <div className="px-3 py-1.5 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-semibold rounded-xl flex items-center space-x-1 self-start sm:self-auto">
                <Check className="w-4 h-4" />
                <span>Profile Name Updated!</span>
              </div>
            )}
            {saved && (
              <div className="px-3 py-1.5 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-semibold rounded-xl flex items-center space-x-1 self-start sm:self-auto">
                <Check className="w-4 h-4" />
                <span>Company Settings Saved!</span>
              </div>
            )}
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center space-x-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                activeTab === 'profile'
                  ? 'bg-sky-500 text-white shadow-md shadow-sky-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <User className="w-4 h-4" />
              <span>User Profile & Account</span>
            </button>

            {user?.role === 'SUPER_ADMIN' && (
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                  activeTab === 'users'
                    ? 'bg-sky-500 text-white shadow-md shadow-sky-500/20'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Team & User Access</span>
                <span className="text-[9px] font-bold uppercase bg-amber-400/20 text-amber-600 dark:text-amber-400 px-1.5 py-0.5 rounded ml-1">
                  Super Admin
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('company')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                activeTab === 'company'
                  ? 'bg-sky-500 text-white shadow-md shadow-sky-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Company Branding & Settings</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pdf')}
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                activeTab === 'pdf'
                  ? 'bg-sky-500 text-white shadow-md shadow-sky-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>PDF Templates & Customization</span>
            </button>
          </div>

          {/* TAB 1: USER PROFILE SETTINGS (CHANGE NAME & CREDENTIALS) */}
          {activeTab === 'profile' && (
            <form onSubmit={handleProfileSave} className="space-y-6">
              {/* User Identity Banner Card */}
              <div className="p-6 rounded-2xl bg-gradient-to-r from-sky-500/10 via-sky-500/5 to-transparent border border-sky-500/20 flex items-center space-x-4">
                <div className="w-14 h-14 rounded-2xl bg-sky-500 text-white flex items-center justify-center font-black text-xl shadow-md">
                  {profileName.trim() ? profileName.trim().substring(0, 2).toUpperCase() : 'US'}
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {profileName || 'Administrator'}
                  </h2>
                  <div className="flex items-center space-x-2 mt-1">
                    <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                      {user?.role || 'SUPER_ADMIN'}
                    </span>
                    {(profileUsername || user?.username) && (
                      <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-sky-600 dark:text-sky-400 border border-slate-200 dark:border-slate-700">
                        @{profileUsername || user?.username}
                      </span>
                    )}
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {profileEmail || user?.email}
                    </span>
                  </div>
                </div>
              </div>

              {/* Profile Details Card */}
              <div className="glass-card p-6 rounded-2xl space-y-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
                <h3 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider flex items-center space-x-2">
                  <User className="w-4 h-4" />
                  <span>Personal Profile Details</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Display Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      placeholder="e.g. Aadhil, Global Administrator, etc."
                      className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition"
                    />
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                      Shown at top header & on generated documents.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Username (Login ID) <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={profileUsername}
                        onChange={(e) => setProfileUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                        placeholder="e.g. admin"
                        className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs font-mono font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition pl-9"
                      />
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                      Used for quick sign in alongside password.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        required
                        value={profileEmail}
                        onChange={(e) => setProfileEmail(e.target.value)}
                        placeholder="e.g. admin@seasontravels.com"
                        className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition pl-9"
                      />
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                      Login identity and account notifications.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Security Role
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        disabled
                        value={user?.role || 'SUPER_ADMIN'}
                        className="w-full bg-slate-100 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-500 dark:text-slate-400 font-mono font-semibold cursor-not-allowed pl-9"
                      />
                      <Shield className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Security & Password Card (Optional) */}
              <div className="glass-card p-6 rounded-2xl space-y-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
                <h3 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider flex items-center space-x-2">
                  <Key className="w-4 h-4" />
                  <span>Security & Password (Optional)</span>
                </h3>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Leave password fields blank if you only want to change your display name.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 pl-9"
                      />
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 pl-9"
                      />
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    </div>
                  </div>
                </div>
              </div>

              {profileError && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
                  {profileError}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={profileSaving}
                className="w-full py-3 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-lg flex items-center justify-center space-x-2 transition disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{profileSaving ? 'Saving Profile Changes...' : 'Save Profile Name & Changes'}</span>
              </button>

              {/* Embedded Team User Accounts & Country Access (Super Admin) */}
              {user?.role === 'SUPER_ADMIN' && (
                <div className="glass-card p-6 rounded-2xl space-y-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm mt-8">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div>
                      <h3 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider flex items-center space-x-2">
                        <Users className="w-4 h-4" />
                        <span>Team Users & Country Accounting Access</span>
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Super Admin control: add user accounts and designate which countries&apos; accounting systems they can access.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={openAddUserModal}
                      className="px-3.5 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-md flex items-center space-x-1.5 transition self-start sm:self-auto cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>+ Add New User</span>
                    </button>
                  </div>

                  {renderUsersTable()}
                </div>
              )}
            </form>
          )}

          {/* TAB 2: DEDICATED USER MANAGEMENT FOR SUPER ADMIN */}
          {activeTab === 'users' && user?.role === 'SUPER_ADMIN' && (
            <div className="space-y-6">
              {/* Top Bar with Search & Add Button */}
              <div className="glass-card p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search users by name, email, or role..."
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-2 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>

                <button
                  type="button"
                  onClick={openAddUserModal}
                  className="px-4 py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-lg flex items-center justify-center space-x-2 transition cursor-pointer self-start sm:self-auto"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>+ Add New User</span>
                </button>
              </div>

              {/* Users Table */}
              <div className="glass-card p-6 rounded-2xl space-y-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                      <Shield className="w-4 h-4 text-sky-500" />
                      <span>System User Accounts & Country Authorizations</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Users only see transactions, invoices, and accounting registers for their authorized countries.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400">
                    {filteredUsers.length} Users
                  </span>
                </div>

                {renderUsersTable()}
              </div>
            </div>
          )}

          {/* TAB 2: COMPANY BRANDING & SETTINGS */}
          {activeTab === 'company' && (
            <div className="space-y-6">
            <form onSubmit={handleCompanySave} className="space-y-6">
              {/* General Info Card */}
              <div className="glass-card p-6 rounded-2xl space-y-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
                <h2 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
                  General Information & Branding
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Company Name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Invoice Prefix (e.g. SE-INV)</label>
                    <input
                      type="text"
                      required
                      value={invoicePrefix}
                      onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                      className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-sky-600 dark:text-sky-400 font-mono font-bold uppercase focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Company Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Company Phone</label>
                    <input
                      type="text"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="md:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-3">
                      Starting Document Numbers ({selectedCompany?.name})
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Invoice Start #</label>
                        <input
                          type="number"
                          min={0}
                          value={startInvoiceNum}
                          onChange={(e) => setStartInvoiceNum(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Quote Start #</label>
                        <input
                          type="number"
                          min={0}
                          value={startQuoteNum}
                          onChange={(e) => setStartQuoteNum(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Vendor Bill Start #</label>
                        <input
                          type="number"
                          min={0}
                          value={startBillNum}
                          onChange={(e) => setStartBillNum(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Credit Note Start #</label>
                        <input
                          type="number"
                          min={0}
                          value={startCreditNoteNum}
                          onChange={(e) => setStartCreditNoteNum(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Payment Start #</label>
                        <input
                          type="number"
                          min={0}
                          value={startPaymentNum}
                          onChange={(e) => setStartPaymentNum(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Expense Start #</label>
                        <input
                          type="number"
                          min={0}
                          value={startExpenseNum}
                          onChange={(e) => setStartExpenseNum(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Ticket Start #</label>
                        <input
                          type="number"
                          min={0}
                          value={startTicketNum}
                          onChange={(e) => setStartTicketNum(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs font-mono font-bold text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Registered Address</label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              </div>

              {/* Bank Details */}
              <div className="glass-card p-6 rounded-2xl space-y-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
                <h2 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
                  Bank & Payment Details (Printed on Invoices)
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Bank Name</label>
                    <input
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Account Number</label>
                    <input
                      type="text"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">SWIFT / IBAN Code</label>
                    <input
                      type="text"
                      value={swiftCode}
                      onChange={(e) => setSwiftCode(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-lg flex items-center justify-center space-x-2 transition disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving Changes...' : 'Save Company Branding & Settings'}</span>
              </button>
            </form>

            {['SUPER_ADMIN', 'COMPANY_ADMIN'].includes(user?.role || '') && (
              <div className="glass-card p-6 rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-amber-800 dark:text-amber-300 flex items-center space-x-2">
                      <Trash2 className="w-4 h-4" />
                      <span>Remove All Attachments by Year</span>
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Select a year to delete all JPG, PNG, and PDF attachments from Invoices and Vendor Bills (including files stored on One.com).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={attachmentCleanupYear}
                      onChange={(e) => setAttachmentCleanupYear(e.target.value)}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                    >
                      {(() => {
                        const cur = new Date().getFullYear();
                        const yrs = [cur, cur + 1, cur + 2]
                          .filter((y) => y >= 2026)
                          .map((y) => String(y));
                        return yrs.map((y) => (
                          <option key={y} value={y}>
                            Year {y}
                          </option>
                        ));
                      })()}
                      <option value="ALL">All Years</option>
                    </select>

                    {selectedCompany?._id && (
                      <button
                        type="button"
                        disabled={clearingAttachments}
                        onClick={() => handleClearAttachmentsByYear('current')}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center space-x-2 shadow-sm transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {clearingAttachments
                            ? 'Removing...'
                            : `Remove (${selectedCompany.code || selectedCompany.name})`}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={clearingAttachments}
                      onClick={() => handleClearAttachmentsByYear('all')}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center space-x-2 shadow-sm transition cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{clearingAttachments ? 'Removing...' : 'Remove All Branches'}</span>
                    </button>
                  </div>
                </div>
                {clearAttMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {clearAttMsg}
                  </div>
                )}
              </div>
            )}

            {['SUPER_ADMIN', 'COMPANY_ADMIN'].includes(user?.role || '') && selectedCompany?._id && (
              <div className="glass-card p-6 rounded-2xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/40 dark:bg-sky-950/20 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-sky-700 dark:text-sky-400 flex items-center space-x-2">
                      <Globe className="w-4 h-4" />
                      <span>One.com PHP Data Storage &amp; Backup</span>
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Save a fast JSON snapshot of {selectedCompany.name} data directly on One.com using PHP for instant startup loading and one-click backup download.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={syncingOneCom}
                      onClick={async () => {
                        setSyncingOneCom(true);
                        setOneComSyncMsg(null);
                        const res = await syncBranchToOneCom(selectedCompany._id || '');
                        setSyncingOneCom(false);
                        if (res.success) {
                          setOneComSyncMsg(`✓ Synced ${res.count} data collections to One.com PHP storage.`);
                        } else {
                          setOneComSyncMsg(`⚠ ${res.error || 'Sync failed'}`);
                        }
                      }}
                      className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center space-x-2 shadow-sm transition cursor-pointer shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{syncingOneCom ? 'Syncing...' : 'Sync Data to One.com'}</span>
                    </button>
                    <a
                      href={withBasePath(`/data-sync.php?action=download&companyId=${encodeURIComponent(selectedCompany._id || '')}`)}
                      download
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center space-x-2 shadow-sm transition cursor-pointer shrink-0"
                    >
                      <span>Download Backup (.json)</span>
                    </a>
                  </div>
                </div>
                {oneComSyncMsg && (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {oneComSyncMsg}
                  </div>
                )}
              </div>
            )}

            {['SUPER_ADMIN', 'COMPANY_ADMIN'].includes(user?.role || '') && (
              <div className="glass-card p-6 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center space-x-2">
                      <Trash2 className="w-4 h-4" />
                      <span>Test Data Reset</span>
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Clear all Quotations, Invoices, Vendor Bills, Payments, Refund Notes, Credit Notes, Expenses, and Tickets. Customers, Vendors, Items, Users, and Settings are preserved.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {selectedCompany?._id && (
                      <button
                        type="button"
                        disabled={clearingTestData}
                        onClick={() => handleClearTestData('current')}
                        className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center space-x-2 shadow-sm transition cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{clearingTestData ? 'Clearing...' : `Clear ${selectedCompany.name || 'This Branch'}`}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={clearingTestData}
                      onClick={() => handleClearTestData('all')}
                      className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center space-x-2 shadow-sm transition cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{clearingTestData ? 'Clearing...' : 'Clear All Branches'}</span>
                    </button>
                  </div>
                </div>
                {clearTestMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {clearTestMsg}
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          {/* TAB 4: PDF TEMPLATE CUSTOMIZATION — WYSIWYG VISUAL EDITOR */}
          {activeTab === 'pdf' && (
            <div className="space-y-6">
              {/* Studio Header Bar */}
              <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center space-x-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-sky-500 text-white flex items-center justify-center shadow-md">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                      <span>PDF Document Template Customization</span>
                      {selectedCompany && (
                        <CountryFlag country={selectedCompany.country} code={selectedCompany.code} size="sm" />
                      )}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Upload your edited A4 image with Header &amp; Footer, or position logo &amp; inner content for {selectedCompany?.name || 'Season Travels'} PDFs.
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-3">
                  {pdfSaved && (
                    <div className="px-3.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center space-x-1.5 animate-in fade-in">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Saved!</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handlePdfSave}
                    disabled={pdfSaving}
                    className="px-5 py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-md flex items-center space-x-2 transition disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{pdfSaving ? 'Saving...' : 'Save Template'}</span>
                  </button>
                </div>
              </div>

              {/* Two-Column Workspace: Left Controls | Right Live A4 Canvas */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                {/* LEFT COLUMN: Controls (5 cols) */}
                <div className="lg:col-span-5 space-y-4">
                  {/* Preview Mode Selector */}
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Document Preview Mode
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: 'invoice', label: 'Invoice' },
                        { id: 'quotation', label: 'Flight Quotation' },
                        { id: 'bill', label: 'Vendor Bill' },
                        { id: 'creditNote', label: 'Credit Note' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPdfPreviewMode(m.id as any)}
                          className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer ${
                            pdfPreviewMode === m.id
                              ? 'bg-sky-500 text-white shadow-md'
                              : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{m.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 🌟 FEATURE: PRE-EDITED A4 IMAGE TEMPLATE UPLOAD (HEADER & FOOTER) */}
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-white via-sky-50/20 to-indigo-50/20 dark:from-slate-950 dark:via-sky-950/20 dark:to-slate-900 border-2 border-sky-500/30 dark:border-sky-500/20 shadow-md space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider flex items-center space-x-2">
                        <FileText className="w-4 h-4 text-sky-500" />
                        <span>A4 Letterhead Template (Header &amp; Footer)</span>
                      </h3>
                      {pdfLetterheadGallery.length > 0 && (
                        <span className="text-[10px] text-slate-400 font-mono">
                          {pdfLetterheadGallery.length} image{pdfLetterheadGallery.length > 1 ? 's' : ''} in library
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      Upload your edited A4 image (JPG or PNG) where your <strong>Header and Footer are already included</strong>. Only the inner invoice/quote/bill text will be printed on top. Upload multiple versions and select which one to use.
                    </p>

                    {/* Upload Button */}
                    <label className="flex flex-col items-center justify-center border-2 border-dashed border-sky-300 dark:border-sky-800 hover:border-sky-500 rounded-2xl p-4 cursor-pointer bg-white/70 dark:bg-slate-900/60 transition group">
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/jpg"
                        multiple
                        onChange={handleA4ImageUpload}
                        className="hidden"
                      />
                      <div className="w-10 h-10 rounded-full bg-sky-100 dark:bg-sky-900/50 text-sky-600 dark:text-sky-400 flex items-center justify-center group-hover:scale-110 transition mb-2">
                        <Plus className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Upload A4 Template Image(s)
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">
                        JPG or PNG — you can upload multiple at once
                      </span>
                    </label>

                    {/* Gallery: show all uploaded images */}
                    {pdfLetterheadGallery.length > 0 && (
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                          Your Template Library — click to select active
                        </span>
                        <div className="grid grid-cols-2 gap-3">
                          {pdfLetterheadGallery.map((url, idx) => {
                            const isSelected = pdfLetterheadUrl === url && pdfUseLetterhead;
                            return (
                              <div
                                key={idx}
                                className={`relative group rounded-xl overflow-hidden border-2 cursor-pointer transition-all ${
                                  isSelected
                                    ? 'border-sky-500 ring-2 ring-sky-400/40'
                                    : 'border-slate-200 dark:border-slate-700 hover:border-sky-400'
                                }`}
                                onClick={() => handleSelectLetterhead(url)}
                              >
                                {/* Thumbnail */}
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={url}
                                  alt={`Template ${idx + 1}`}
                                  className="w-full h-28 object-cover object-top"
                                />

                                {/* Active badge */}
                                {isSelected && (
                                  <div className="absolute top-1.5 left-1.5 bg-sky-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full flex items-center space-x-1">
                                    <Check className="w-2.5 h-2.5" />
                                    <span>ACTIVE</span>
                                  </div>
                                )}

                                {/* Delete button */}
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); handleDeleteGalleryImage(url); }}
                                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition hover:bg-red-600"
                                  title="Remove this image"
                                >
                                  <X className="w-3 h-3" />
                                </button>

                                {/* Label */}
                                <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent px-2 py-1.5">
                                  <span className="text-[10px] text-white font-semibold">
                                    {isSelected ? '✓ Selected' : `Template ${idx + 1}`}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Use letterhead toggle */}
                        <div className="p-3 rounded-xl bg-sky-100/60 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex items-center justify-between mt-1">
                          <div className="flex items-center space-x-2.5">
                            <input
                              type="checkbox"
                              id="useLetterheadToggle"
                              checked={pdfUseLetterhead}
                              onChange={(e) => setPdfUseLetterhead(e.target.checked)}
                              className="w-4 h-4 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
                            />
                            <label htmlFor="useLetterheadToggle" className="text-xs font-bold text-sky-900 dark:text-sky-200 cursor-pointer">
                              Use Selected Template as PDF Background
                            </label>
                          </div>
                          {pdfUseLetterhead && pdfLetterheadUrl && (
                            <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">Active</span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Inner Content Positioning Sliders (Top & Bottom Margins) */}
                    {pdfUseLetterhead && (
                      <div className="space-y-3.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                            Inner Content Placement
                          </span>
                          <span className="text-[10px] text-sky-600 dark:text-sky-400 font-mono font-bold">
                            Top: {pdfContentTopMargin}mm | Bottom: {pdfContentBottomMargin}mm
                          </span>
                        </div>

                        <div>
                          <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
                            <span>Inner Content Top Margin (Y Start)</span>
                            <span className="font-mono font-bold">{pdfContentTopMargin} mm</span>
                          </div>
                          <input
                            type="range"
                            min={30}
                            max={110}
                            step={1}
                            value={pdfContentTopMargin}
                            onChange={(e) => setPdfContentTopMargin(Number(e.target.value))}
                            className="w-full accent-sky-500 cursor-pointer"
                          />
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Adjust this to move the inner invoice/quote content below your image&apos;s header.
                          </p>
                        </div>

                        <div>
                          <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
                            <span>Inner Content Bottom Margin</span>
                            <span className="font-mono font-bold">{pdfContentBottomMargin} mm</span>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={60}
                            step={1}
                            value={pdfContentBottomMargin}
                            onChange={(e) => setPdfContentBottomMargin(Number(e.target.value))}
                            className="w-full accent-sky-500 cursor-pointer"
                          />
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Prevents invoice text from overlapping your image&apos;s footer.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Standard Logo Drag & Positioning Controls (Only relevant if not using A4 background) */}
                  {!pdfUseLetterhead && (
                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider flex items-center space-x-1.5">
                          <span>Logo Position &amp; Size</span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setLogoX(6.67);
                            setLogoY(4.04);
                            setLogoWidth(26.67);
                          }}
                          className="text-[10px] text-slate-400 hover:text-sky-500 font-semibold underline cursor-pointer"
                        >
                          Reset Position
                        </button>
                      </div>

                      <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/40 text-[11px] text-sky-700 dark:text-sky-300">
                        💡 <strong>Interactive:</strong> Click and drag the logo directly on the paper canvas on the right to position it!
                      </div>

                      {/* Presets */}
                      <div>
                        <span className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                          Quick Alignment Presets
                        </span>
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setLogoX(6.67);
                              setLogoY(4.04);
                            }}
                            className="py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            Left (Default)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLogoX(Math.round((100 - logoWidth) / 2));
                              setLogoY(4.04);
                            }}
                            className="py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            Center
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLogoX(Math.round(100 - logoWidth - 6.67));
                              setLogoY(4.04);
                            }}
                            className="py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                          >
                            Right
                          </button>
                        </div>
                      </div>

                      {/* Sliders */}
                      <div className="space-y-3">
                        <div>
                          <div className="flex justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            <span>Horizontal (X)</span>
                            <span className="font-mono">{logoX.toFixed(1)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={75}
                            step={0.5}
                            value={logoX}
                            onChange={(e) => setLogoX(Number(e.target.value))}
                            className="w-full accent-sky-500 cursor-pointer"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            <span>Vertical (Y)</span>
                            <span className="font-mono">{logoY.toFixed(1)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={15}
                            step={0.2}
                            value={logoY}
                            onChange={(e) => setLogoY(Number(e.target.value))}
                            className="w-full accent-sky-500 cursor-pointer"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            <span>Logo Width</span>
                            <span className="font-mono">{logoWidth.toFixed(0)}%</span>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={55}
                            step={1}
                            value={logoWidth}
                            onChange={(e) => setLogoWidth(Number(e.target.value))}
                            className="w-full accent-sky-500 cursor-pointer"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                          Custom Logo URL Override (Optional)
                        </label>
                        <input
                          type="text"
                          value={pdfCustomLogoUrl}
                          onChange={(e) => setPdfCustomLogoUrl(e.target.value)}
                          placeholder="https://... or leave blank for default"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}

                  {/* Branding Color & Document Titles */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                    <h3 className="text-xs font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider flex items-center space-x-1.5">
                      <Palette className="w-3.5 h-3.5" />
                      <span>Branding &amp; Header Titles</span>
                    </h3>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Theme Accent Color
                      </label>
                      <div className="flex items-center space-x-2">
                        <input
                          type="color"
                          value={pdfPrimaryColor}
                          onChange={(e) => setPdfPrimaryColor(e.target.value)}
                          className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer p-0.5 bg-transparent shrink-0"
                        />
                        <input
                          type="text"
                          value={pdfPrimaryColor}
                          onChange={(e) => setPdfPrimaryColor(e.target.value)}
                          className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono font-bold"
                          placeholder="#0284c7"
                        />
                      </div>
                      <div className="flex items-center space-x-2 mt-2">
                        {['#0284c7', '#059669', '#4f46e5', '#d97706', '#dc2626', '#0f172a'].map((clr) => (
                          <button
                            key={clr}
                            type="button"
                            onClick={() => setPdfPrimaryColor(clr)}
                            style={{ backgroundColor: clr }}
                            className={`w-5 h-5 rounded-full border-2 transition cursor-pointer ${
                              pdfPrimaryColor === clr ? 'border-white ring-2 ring-sky-500 scale-110' : 'border-transparent'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                          Invoice Title
                        </label>
                        <input
                          type="text"
                          value={pdfInvoiceTitle}
                          onChange={(e) => setPdfInvoiceTitle(e.target.value)}
                          placeholder="INVOICE"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                          Quotation Title
                        </label>
                        <input
                          type="text"
                          value={pdfQuotationTitle}
                          onChange={(e) => setPdfQuotationTitle(e.target.value)}
                          placeholder="FLIGHT QUOTATION"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                          Vendor Bill Title
                        </label>
                        <input
                          type="text"
                          value={pdfBillTitle}
                          onChange={(e) => setPdfBillTitle(e.target.value)}
                          placeholder="VENDOR BILL"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                          Credit Note Title
                        </label>
                        <input
                          type="text"
                          value={pdfCreditNoteTitle}
                          onChange={(e) => setPdfCreditNoteTitle(e.target.value)}
                          placeholder="CREDIT NOTE"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-bold"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Document Elements Toggles */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <h3 className="text-xs font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider mb-2">
                      Document Elements
                    </h3>
                    <div className="space-y-2">
                      <label className="flex items-center space-x-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer transition">
                        <input
                          type="checkbox"
                          checked={pdfShowPaidStamp}
                          onChange={(e) => setPdfShowPaidStamp(e.target.checked)}
                          className="w-4 h-4 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
                        />
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Green Diagonal &quot;PAID&quot; Ribbon Stamp
                        </span>
                      </label>

                      <label className="flex items-center space-x-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer transition">
                        <input
                          type="checkbox"
                          checked={pdfShowAirlineLogo}
                          onChange={(e) => setPdfShowAirlineLogo(e.target.checked)}
                          className="w-4 h-4 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
                        />
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Airline Logos in Itinerary Table
                        </span>
                      </label>

                      <label className="flex items-center space-x-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer transition">
                        <input
                          type="checkbox"
                          checked={pdfShowBankDetails}
                          onChange={(e) => setPdfShowBankDetails(e.target.checked)}
                          className="w-4 h-4 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
                        />
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Bank Details in Document Footer
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Terms & Conditions Customization */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <h3 className="text-xs font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
                      Terms &amp; Conditions
                    </h3>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Invoice Terms &amp; Conditions
                      </label>
                      <textarea
                        rows={4}
                        value={pdfInvoiceTerms}
                        onChange={(e) => setPdfInvoiceTerms(e.target.value)}
                        placeholder="* Payment due within 14 days\n* Non-refundable air fares"
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono leading-relaxed"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Quotation Terms &amp; Conditions
                      </label>
                      <textarea
                        rows={4}
                        value={pdfQuotationTerms}
                        onChange={(e) => setPdfQuotationTerms(e.target.value)}
                        placeholder="* Subject to seat availability\n* Valid until expiry date"
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono leading-relaxed"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Vendor Bill Terms &amp; Conditions
                      </label>
                      <textarea
                        rows={3}
                        value={pdfBillTerms}
                        onChange={(e) => setPdfBillTerms(e.target.value)}
                        placeholder="Optional terms for Vendor Bills..."
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono leading-relaxed"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                        Credit Note Terms &amp; Conditions
                      </label>
                      <textarea
                        rows={3}
                        value={pdfCreditNoteTerms}
                        onChange={(e) => setPdfCreditNoteTerms(e.target.value)}
                        placeholder="Optional terms for Credit Notes..."
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono leading-relaxed"
                      />
                    </div>
                  </div>

                  {/* Footer Customization (Drag & Drop Logos & Text) */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
                        Footer Builder
                      </h3>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                        {activeFooterKey === 'sales'
                          ? 'Invoice & Quote (Shared)'
                          : activeFooterKey === 'bill'
                          ? 'Vendor Bill (Separate)'
                          : 'Credit Note (Separate)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateActiveFooterTpl((t) => ({ ...t, mode: 'DEFAULT' }))}
                        className={`py-2 px-2.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                          activeFooterTpl.mode === 'DEFAULT'
                            ? 'bg-sky-500 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        Default Branded
                      </button>
                      <button
                        type="button"
                        onClick={() => updateActiveFooterTpl((t) => ({ ...t, mode: 'CUSTOM' }))}
                        className={`py-2 px-2.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                          activeFooterTpl.mode === 'CUSTOM'
                            ? 'bg-sky-500 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        Custom Drag &amp; Drop
                      </button>
                    </div>

                    {activeFooterTpl.mode === 'CUSTOM' && (
                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex items-center justify-center py-2 px-2.5 border-2 border-dashed border-sky-400/60 rounded-xl text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-50/50 dark:hover:bg-sky-950/20 cursor-pointer transition">
                            <span>+ Add Logo / Image</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              multiple
                              className="hidden"
                              onChange={(e) => {
                                const files = e.target.files;
                                if (!files) return;
                                Array.from(files).forEach((file, fIdx) => {
                                  const reader = new FileReader();
                                  reader.onload = (ev) => {
                                    const src = ev.target?.result as string;
                                    if (!src) return;
                                    const img = new Image();
                                    img.onload = () => {
                                      const maxH = 120;
                                      const scale = Math.min(1, maxH / img.height);
                                      const canvas = document.createElement('canvas');
                                      canvas.width = Math.round(img.width * scale);
                                      canvas.height = Math.round(img.height * scale);
                                      const ctx = canvas.getContext('2d');
                                      if (ctx) {
                                        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                                        const dataUrl = canvas.toDataURL('image/png');
                                        updateActiveFooterTpl((t) => ({
                                          ...t,
                                          mode: 'CUSTOM',
                                          items: [
                                            ...t.items,
                                            {
                                              id: `fimg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                              type: 'IMAGE',
                                              src: dataUrl,
                                              x: Math.min(82, 4 + (t.items.length + fIdx) * 20),
                                              y: 20,
                                              height: 9,
                                            },
                                          ],
                                        }));
                                      }
                                    };
                                    img.src = src;
                                  };
                                  reader.readAsDataURL(file);
                                });
                                e.target.value = '';
                              }}
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              updateActiveFooterTpl((t) => ({
                                ...t,
                                mode: 'CUSTOM',
                                items: [
                                  ...t.items,
                                  {
                                    id: `ftxt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                                    type: 'TEXT',
                                    text: 'WWW.SEASONTRAVELS.COM',
                                    x: 50,
                                    y: 30,
                                    fontSize: 8.5,
                                    bold: true,
                                    color: '#1e293b',
                                    align: 'center',
                                  },
                                ],
                              }))
                            }
                            className="py-2 px-2.5 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition"
                          >
                            + Add Text
                          </button>
                        </div>

                        {activeFooterTpl.items.length === 0 ? (
                          <div className="text-[11px] text-slate-400 italic text-center py-2">
                            Add logos or text above, then drag them anywhere inside the footer box on the right.
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                            {activeFooterTpl.items.map((item, idx) => (
                              <div
                                key={item.id}
                                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-[11px]"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-700 dark:text-slate-200">
                                    {item.type === 'IMAGE' ? `Logo #${idx + 1}` : `Text #${idx + 1}`}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-[10px] text-slate-400">
                                      X:{Math.round(item.x)}% Y:{Math.round(item.y)}%
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateActiveFooterTpl((t) => ({
                                          ...t,
                                          items: t.items.filter((x) => x.id !== item.id),
                                        }))
                                      }
                                      className="text-rose-500 hover:text-rose-600 font-bold px-1 cursor-pointer"
                                      title="Remove item"
                                    >
                                      ×
                                    </button>
                                  </div>
                                </div>

                                {item.type === 'IMAGE' ? (
                                  <div className="flex items-center gap-3">
                                    {item.src && (
                                      <img src={item.src} alt="Logo" className="h-6 w-auto object-contain bg-white rounded border border-slate-200 p-0.5" />
                                    )}
                                    <div className="flex-1 flex items-center gap-2">
                                      <span className="text-[10px] text-slate-500">Size:</span>
                                      <input
                                        type="range"
                                        min={5}
                                        max={16}
                                        step={0.5}
                                        value={item.height || 9}
                                        onChange={(e) => {
                                          const h = Number(e.target.value);
                                          updateActiveFooterTpl((t) => ({
                                            ...t,
                                            items: t.items.map((x) => (x.id === item.id ? { ...x, height: h } : x)),
                                          }));
                                        }}
                                        className="flex-1"
                                      />
                                      <span className="font-mono text-[10px] w-8 text-right">{item.height || 9}mm</span>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    <textarea
                                      rows={2}
                                      value={item.text || ''}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        updateActiveFooterTpl((t) => ({
                                          ...t,
                                          items: t.items.map((x) => (x.id === item.id ? { ...x, text: val } : x)),
                                        }));
                                      }}
                                      className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 text-xs font-mono"
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                      <select
                                        value={item.align || 'center'}
                                        onChange={(e) => {
                                          const align = e.target.value as any;
                                          updateActiveFooterTpl((t) => ({
                                            ...t,
                                            items: t.items.map((x) => (x.id === item.id ? { ...x, align } : x)),
                                          }));
                                        }}
                                        className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1 text-[10px]"
                                      >
                                        <option value="left">Left</option>
                                        <option value="center">Center</option>
                                        <option value="right">Right</option>
                                      </select>
                                      <input
                                        type="number"
                                        min={6}
                                        max={14}
                                        step={0.5}
                                        value={item.fontSize || 8.5}
                                        onChange={(e) => {
                                          const fontSize = Number(e.target.value) || 8.5;
                                          updateActiveFooterTpl((t) => ({
                                            ...t,
                                            items: t.items.map((x) => (x.id === item.id ? { ...x, fontSize } : x)),
                                          }));
                                        }}
                                        className="w-14 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1 text-[10px] font-mono"
                                        title="Font size (pt)"
                                      />
                                      <label className="flex items-center space-x-1 cursor-pointer text-[10px]">
                                        <input
                                          type="checkbox"
                                          checked={!!item.bold}
                                          onChange={(e) => {
                                            const bold = e.target.checked;
                                            updateActiveFooterTpl((t) => ({
                                              ...t,
                                              items: t.items.map((x) => (x.id === item.id ? { ...x, bold } : x)),
                                            }));
                                          }}
                                        />
                                        <span>Bold</span>
                                      </label>
                                      <input
                                        type="color"
                                        value={item.color || '#1e293b'}
                                        onChange={(e) => {
                                          const color = e.target.value;
                                          updateActiveFooterTpl((t) => ({
                                            ...t,
                                            items: t.items.map((x) => (x.id === item.id ? { ...x, color } : x)),
                                          }));
                                        }}
                                        className="w-6 h-6 rounded border border-slate-200 cursor-pointer p-0"
                                        title="Text color"
                                      />
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* RIGHT COLUMN: Interactive WYSIWYG A4 Canvas (7 cols) */}
                <div className="lg:col-span-7">
                  <div className="bg-slate-200/70 dark:bg-slate-900/80 rounded-3xl p-4 sm:p-6 border border-slate-300 dark:border-slate-800 shadow-inner overflow-x-auto">
                    <div className="flex items-center justify-between mb-3 max-w-[720px] mx-auto px-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Drag any section to reposition • Click text to edit directly
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setBlockOffsets({});
                          setLogoX(6.67);
                          setLogoY(4.04);
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                      >
                        Reset Positions
                      </button>
                    </div>
                    {/* A4 Sheet Container */}
                    <div
                      ref={pdfCanvasRef}
                      className="relative bg-white text-slate-900 shadow-2xl rounded-sm border border-slate-300 mx-auto select-none overflow-hidden transition-all"
                      style={{
                        width: '100%',
                        maxWidth: '720px',
                        minHeight: '1020px',
                      }}
                    >
                      {/* 🌟 Background A4 Letterhead Image (Covering the whole page) */}
                      {pdfUseLetterhead && pdfLetterheadUrl && (
                        <img
                          src={pdfLetterheadUrl}
                          alt="A4 Letterhead Background"
                          className="absolute inset-0 w-full h-full object-fill pointer-events-none z-0"
                          draggable={false}
                        />
                      )}

                      {/* Green Diagonal "Paid" Ribbon Stamp (matching image 3) */}
                      {pdfPreviewMode === 'invoice' && pdfShowPaidStamp && (
                        <div className="absolute top-0 left-0 w-36 h-36 overflow-hidden pointer-events-none z-20">
                          <div className="bg-emerald-500 text-white font-bold text-xs uppercase tracking-widest py-1.5 text-center transform -rotate-45 -translate-x-10 translate-y-7 shadow-md w-48">
                            Paid
                          </div>
                        </div>
                      )}

                      {/* DRAGGABLE LOGO BOX (Only shown when not using custom A4 letterhead) */}
                      {!pdfUseLetterhead && (
                        <div
                          className={`absolute z-20 cursor-move border-2 rounded transition-shadow ${
                            isDraggingLogo
                              ? 'border-sky-500 ring-4 ring-sky-500/20 shadow-xl bg-sky-50/10'
                              : 'border-dashed border-sky-400/60 hover:border-sky-500 hover:shadow-md'
                          }`}
                          style={{
                            left: `${logoX}%`,
                            top: `${logoY}%`,
                            width: `${logoWidth}%`,
                          }}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            if (!pdfCanvasRef.current) return;
                            setIsDraggingLogo(true);
                            setDragStart({ mx: e.clientX, my: e.clientY, lx: logoX, ly: logoY });
                          }}
                        >
                          <div className="relative w-full" style={{ aspectRatio: '56 / 9.1' }}>
                            {pdfCustomLogoUrl ? (
                              <img
                                src={pdfCustomLogoUrl}
                                alt="Company Logo"
                                className="w-full h-full object-contain pointer-events-none"
                                draggable={false}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-sky-50 border border-sky-100 rounded px-2">
                                <span className="text-[10px] font-black text-sky-800 tracking-wider">
                                  SEASON TRAVELS
                                </span>
                              </div>
                            )}

                            {/* Hover drag indicator tag */}
                            <div className="absolute -top-6 left-0 bg-sky-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap flex items-center space-x-1 opacity-90">
                              <span>✥ Drag Logo</span>
                              <span className="opacity-70 font-mono">({logoX.toFixed(0)}%, {logoY.toFixed(0)}%)</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* 🌟 INNER CONTENT WRAPPER: Moves dynamically based on pdfContentTopMargin & pdfContentBottomMargin */}
                      <div
                        className="relative z-10 font-sans text-xs space-y-6 transition-all"
                        style={{
                          paddingTop: pdfUseLetterhead ? `${(pdfContentTopMargin / 297) * 100}%` : '5.5rem',
                          paddingBottom: pdfUseLetterhead ? `${(pdfContentBottomMargin / 297) * 100}%` : '2rem',
                          paddingLeft: '2.5rem',
                          paddingRight: '2.5rem',
                        }}
                      >
                        {/* Header Row: Company Address (Left) & Order/Balance Due (Right) */}
                        <div className="flex justify-between items-start border-b border-slate-200 pb-5 gap-6">
                          {/* Company Details (Only shown if NOT using custom letterhead) */}
                          <div {...getBlockProps('companyHeader', 'Company Header')} className={`${getBlockProps('companyHeader', 'Company Header').className} text-slate-600 space-y-1 max-w-[55%] p-1.5 -m-1.5`}>
                            <span className="hidden group-hover:inline-flex items-center absolute -top-5 left-0 bg-sky-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">✥ Drag Company Info</span>
                            {!pdfUseLetterhead ? (
                              <>
                                <input
                                  type="text"
                                  value={name}
                                  onChange={(e) => setName(e.target.value)}
                                  className="font-bold text-slate-900 text-sm bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none w-full"
                                />
                                <input
                                  type="text"
                                  value={address}
                                  onChange={(e) => setAddress(e.target.value)}
                                  placeholder="Company Address"
                                  className="text-slate-600 text-xs bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none w-full"
                                />
                                <div>Njalsgade 21F, 2 Copenhagen S 2300</div>
                                <input
                                  type="text"
                                  value={email}
                                  onChange={(e) => setEmail(e.target.value)}
                                  placeholder="Email"
                                  className="font-mono text-slate-500 text-xs bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none w-full"
                                />
                                <input
                                  type="text"
                                  value={phone}
                                  onChange={(e) => setPhone(e.target.value)}
                                  placeholder="Phone"
                                  className="font-mono text-slate-500 text-xs bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none w-full"
                                />
                              </>
                            ) : (
                              <div className="text-[11px] text-slate-400 font-mono italic">
                                [ Header loaded from your A4 background image ]
                              </div>
                            )}
                          </div>

                          {/* Order / Quote Number & Balance Due */}
                          <div {...getBlockProps('docTitle', 'Title & Balance')} className={`${getBlockProps('docTitle', 'Title & Balance').className} text-right space-y-1 p-1.5 -m-1.5`}>
                            <span className="hidden group-hover:inline-flex items-center absolute -top-5 right-0 bg-sky-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">✥ Drag Title</span>
                            <div className="flex items-center justify-end space-x-1 font-mono font-bold text-slate-900 text-sm">
                              <input
                                type="text"
                                value={
                                  pdfPreviewMode === 'invoice'
                                    ? pdfInvoiceTitle
                                    : pdfPreviewMode === 'quotation'
                                    ? pdfQuotationTitle
                                    : pdfPreviewMode === 'bill'
                                    ? pdfBillTitle
                                    : pdfCreditNoteTitle
                                }
                                onChange={(e) => {
                                  if (pdfPreviewMode === 'invoice') setPdfInvoiceTitle(e.target.value);
                                  else if (pdfPreviewMode === 'quotation') setPdfQuotationTitle(e.target.value);
                                  else if (pdfPreviewMode === 'bill') setPdfBillTitle(e.target.value);
                                  else setPdfCreditNoteTitle(e.target.value);
                                }}
                                className="text-right font-mono font-bold text-slate-900 text-sm bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none w-44"
                              />
                              <span>
                                {pdfPreviewMode === 'invoice'
                                  ? 'SV1001'
                                  : pdfPreviewMode === 'quotation'
                                  ? 'QT1001'
                                  : pdfPreviewMode === 'bill'
                                  ? 'BILL1001'
                                  : 'SVCN1001'}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold text-slate-500 pt-1">Balance Due</div>
                            <div className="text-base font-black font-mono" style={{ color: pdfPrimaryColor }}>
                              SEK 0.00
                            </div>
                          </div>
                        </div>

                        {/* Bill To & Meta Section (Matches Image 3) */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border-b border-slate-200 pb-5">
                          {/* Left: Customer Info */}
                          <div {...getBlockProps('customerInfo', 'Customer Info')} className={`${getBlockProps('customerInfo', 'Customer Info').className} space-y-1 p-1.5 -m-1.5`}>
                            <span className="hidden group-hover:inline-flex items-center absolute -top-5 left-0 bg-sky-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">✥ Drag Customer Info</span>
                            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                              {pdfPreviewMode === 'invoice'
                              ? 'Bill To'
                              : pdfPreviewMode === 'quotation'
                              ? 'Quotation For'
                              : pdfPreviewMode === 'bill'
                              ? 'Bill From'
                              : 'Credit To'}
                            </div>
                            <div className="font-bold text-sm" style={{ color: pdfPrimaryColor }}>
                              Mesfn Merhawit
                            </div>
                            <div className="text-slate-600 font-mono">merhawit.were@gmail.com</div>
                            <div className="text-slate-600 font-mono">+46-762764552</div>

                            <div className="pt-2.5">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                                SUBJECT :
                              </span>
                              <span className="font-bold text-slate-800 text-xs">
                                Stockholm till Zürich - SAS AIR
                              </span>
                            </div>
                          </div>

                          {/* Right: Meta (DATE, BOOKING RF [PNR], SALES PERSON) */}
                          <div {...getBlockProps('metaInfo', 'Meta Details')} className={`${getBlockProps('metaInfo', 'Meta Details').className} space-y-2 text-right font-mono p-1.5 -m-1.5`}>
                            <span className="hidden group-hover:inline-flex items-center absolute -top-5 right-0 bg-sky-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">✥ Drag Meta</span>
                            <div className="flex justify-between sm:justify-end sm:space-x-4">
                              <span className="text-slate-500">DATE :</span>
                              <span className="font-bold text-slate-900">2026-11-28</span>
                            </div>
                            <div className="flex justify-between sm:justify-end sm:space-x-4">
                              <span className="text-slate-500">BOOKING RF. :</span>
                              <span className="font-bold text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded font-mono">
                                YMFMSY
                              </span>
                            </div>
                            <div className="flex justify-between sm:justify-end sm:space-x-4">
                              <span className="text-slate-500">SALES PERSON :</span>
                              <span className="font-bold text-slate-900">Sheron</span>
                            </div>
                            {pdfPreviewMode === 'quotation' && (
                              <div className="flex justify-between sm:justify-end sm:space-x-4">
                                <span className="text-slate-500">FARE VALIDITY :</span>
                                <span className="font-bold text-slate-900">12 HOURS</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Flight Items Table */}
                        <div {...getBlockProps('itemsTable', 'Items Table')} className={`${getBlockProps('itemsTable', 'Items Table').className} space-y-2 p-1.5 -m-1.5`}>
                          <span className="hidden group-hover:inline-flex items-center absolute -top-5 left-0 bg-sky-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">✥ Drag Items Table</span>
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-300 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                <th className="pb-2">ITEM &amp; DESCRIPTION</th>
                                {pdfShowAirlineLogo && <th className="pb-2">AIRLINE</th>}
                                <th className="pb-2">FLIGHT</th>
                                <th className="pb-2">DATE</th>
                                <th className="pb-2">BAGGAGE</th>
                                <th className="pb-2 text-right">RATE</th>
                                <th className="pb-2 text-right">AMOUNT</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              <tr>
                                <td className="py-2.5 font-semibold text-slate-900">
                                  <div>SK ADULT TICKET</div>
                                  <div className="text-[11px] text-slate-500 font-mono">
                                    ARN - ZRH (Direct Flight)
                                  </div>
                                </td>
                                {pdfShowAirlineLogo && (
                                  <td className="py-2.5">
                                    <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-mono text-[10px] font-bold">
                                      SK
                                    </span>
                                  </td>
                                )}
                                <td className="py-2.5 font-mono">SK 1205</td>
                                <td className="py-2.5 font-mono">2026-12-05</td>
                                <td className="py-2.5 font-mono text-slate-600">8+20 KG</td>
                                <td className="py-2.5 text-right font-mono">SEK 3,500.00</td>
                                <td className="py-2.5 text-right font-mono font-bold">SEK 3,500.00</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* Summary & Totals */}
                        <div {...getBlockProps('summaryBlock', 'Summary & Totals')} className={`${getBlockProps('summaryBlock', 'Summary & Totals').className} border-t border-slate-200 pt-4 flex flex-col sm:flex-row justify-between items-start gap-4 p-1.5 -m-1.5`}>
                          <span className="hidden group-hover:inline-flex items-center absolute -top-5 left-0 bg-sky-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">✥ Drag Summary</span>
                          <div className="text-xs text-slate-500 space-y-1">
                            <span className="font-semibold text-slate-700 block">Payment Notes:</span>
                            <div>Please reference booking reference <strong>YMFMSY</strong> with your payment.</div>
                          </div>

                          <div className="w-full sm:w-64 space-y-2 font-mono text-xs">
                            <div className="flex justify-between text-slate-600">
                              <span>Sub Total</span>
                              <span>SEK 3,500.00</span>
                            </div>
                            <div className="flex justify-between text-slate-600">
                              <span>VAT (0%)</span>
                              <span>SEK 0.00</span>
                            </div>
                            <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2 text-sm">
                              <span>Total</span>
                              <span>SEK 3,500.00</span>
                            </div>
                            <div className="flex justify-between text-emerald-600 font-semibold">
                              <span>Payments Received</span>
                              <span>(-) SEK 3,500.00</span>
                            </div>
                            <div
                              className="flex justify-between font-black border-t-2 pt-2 text-sm"
                              style={{ borderColor: pdfPrimaryColor, color: pdfPrimaryColor }}
                            >
                              <span>Balance Due</span>
                              <span>SEK 0.00</span>
                            </div>
                          </div>
                        </div>

                        {/* Bank Details Section */}
                        {pdfShowBankDetails && (
                          <div {...getBlockProps('bankDetails', 'Bank Details')} className={`${getBlockProps('bankDetails', 'Bank Details').className} border-t border-slate-200 pt-3 text-xs space-y-1 p-1.5 -m-1.5`}>
                            <span className="hidden group-hover:inline-flex items-center absolute -top-5 left-0 bg-sky-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">✥ Drag Bank Details</span>
                            <span className="font-bold text-slate-900 block text-[11px] uppercase tracking-wider">
                              Bank Account &amp; Payment Details
                            </span>
                            <div className="text-slate-600 grid grid-cols-2 gap-2 font-mono text-[11px]">
                              <div className="flex items-center space-x-1">
                                <span>Bank:</span>
                                <input
                                  type="text"
                                  value={bankName}
                                  onChange={(e) => setBankName(e.target.value)}
                                  placeholder="SEB / Handelsbanken"
                                  className="bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none flex-1 min-w-0"
                                />
                              </div>
                              <div className="flex items-center space-x-1">
                                <span>Account:</span>
                                <input
                                  type="text"
                                  value={accountNumber}
                                  onChange={(e) => setAccountNumber(e.target.value)}
                                  placeholder="5421-9876543"
                                  className="bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none flex-1 min-w-0"
                                />
                              </div>
                              <div className="flex items-center space-x-1">
                                <span>IBAN:</span>
                                <input
                                  type="text"
                                  value={swiftCode}
                                  onChange={(e) => setSwiftCode(e.target.value)}
                                  placeholder="SE12 5000 0000 0542 1987 6543"
                                  className="bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none flex-1 min-w-0"
                                />
                              </div>
                              <div>BIC/SWIFT: ESSESESS</div>
                            </div>
                          </div>
                        )}

                        {/* Terms & Conditions Section */}
                        <div {...getBlockProps('termsBlock', 'Terms & Conditions')} className={`${getBlockProps('termsBlock', 'Terms & Conditions').className} border-t border-slate-200 pt-3 text-xs space-y-1.5 p-1.5 -m-1.5`}>
                          <span className="hidden group-hover:inline-flex items-center absolute -top-5 left-0 bg-sky-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">✥ Drag Terms</span>
                          <span className="font-bold text-slate-900 block text-[11px] uppercase tracking-wider">
                            Terms &amp; Conditions
                          </span>
                          <textarea
                            rows={3}
                            value={
                              pdfPreviewMode === 'invoice'
                                ? pdfInvoiceTerms
                                : pdfPreviewMode === 'quotation'
                                ? pdfQuotationTerms
                                : pdfPreviewMode === 'bill'
                                ? pdfBillTerms
                                : pdfCreditNoteTerms
                            }
                            onChange={(e) => {
                              if (pdfPreviewMode === 'invoice') setPdfInvoiceTerms(e.target.value);
                              else if (pdfPreviewMode === 'quotation') setPdfQuotationTerms(e.target.value);
                              else if (pdfPreviewMode === 'bill') setPdfBillTerms(e.target.value);
                              else setPdfCreditNoteTerms(e.target.value);
                            }}
                            placeholder={
                              pdfPreviewMode === 'invoice'
                                ? '* Payment due within 14 days of invoice date.\n* All flight tickets are non-refundable unless specified.'
                                : pdfPreviewMode === 'quotation'
                                ? '* Price quoted is subject to seat availability.\n* Valid until specified expiry date.'
                                : 'Optional terms & conditions...'
                            }
                            className="w-full text-[11px] text-slate-500 font-mono leading-relaxed bg-transparent border border-transparent hover:border-slate-300 focus:border-sky-500 rounded p-1 focus:outline-none resize-y"
                          />
                        </div>

                        {/* Footer Preview (Interactive Drag & Drop Canvas) */}
                        {!pdfUseLetterhead ? (
                          <div className="border-t border-slate-200 pt-2">
                            {activeFooterTpl.mode === 'CUSTOM' ? (
                              <div
                                ref={footerCanvasRef}
                                className="relative w-full h-16 bg-slate-50/60 border border-dashed border-sky-300 rounded-lg overflow-hidden select-none"
                              >
                                {activeFooterTpl.items.length === 0 && (
                                  <div className="absolute inset-0 flex items-center justify-center text-[10px] text-slate-400">
                                    Add logos or text on the left and drag them here
                                  </div>
                                )}
                                {activeFooterTpl.items.map((item) => (
                                  <div
                                    key={item.id}
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setDraggingFooterItem({
                                        id: item.id,
                                        mx: e.clientX,
                                        my: e.clientY,
                                        ix: item.x,
                                        iy: item.y,
                                      });
                                    }}
                                    style={{
                                      left: `${item.x}%`,
                                      top: `${item.y}%`,
                                      transform:
                                        item.type === 'TEXT' && item.align === 'center'
                                          ? 'translateX(-50%)'
                                          : item.type === 'TEXT' && item.align === 'right'
                                          ? 'translateX(-100%)'
                                          : undefined,
                                    }}
                                    className="absolute cursor-move hover:ring-1 hover:ring-sky-500 rounded px-1 py-0.5"
                                    title="Drag to position"
                                  >
                                    {item.type === 'IMAGE' && item.src ? (
                                      <img
                                        src={item.src}
                                        alt="Footer Logo"
                                        style={{ height: `${Math.max(16, (item.height || 9) * 3.2)}px` }}
                                        className="w-auto object-contain pointer-events-none"
                                      />
                                    ) : (
                                      <div
                                        style={{
                                          fontSize: `${Math.max(9, (item.fontSize || 8.5) * 1.15)}px`,
                                          fontWeight: item.bold ? 700 : 400,
                                          color: item.color || '#1e293b',
                                          textAlign: item.align || 'center',
                                        }}
                                        className="whitespace-pre leading-tight pointer-events-none"
                                      >
                                        {item.text}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="py-2 text-center text-[10px] text-slate-400">
                                {activeFooterKey === 'sales'
                                  ? 'Default Branded Footer (Swish • Visa • Mastercard • Handelsbanken • IATA)'
                                  : 'WWW.SEASONTRAVELS.COM'}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="border-t border-slate-100/40 pt-2 text-center text-slate-400/60 text-[10px] italic">
                            [ Footer loaded from your A4 background image ]
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
          {/* ADD / EDIT USER MODAL (SUPER ADMIN) */}
          {userModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
              <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
                {/* Modal Header */}
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                      <UserPlus className="w-5 h-5 text-sky-500" />
                      <span>{editingUserId ? 'Edit User & Country Access' : 'Add New User Account'}</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {editingUserId
                        ? 'Update user role, credentials, and accounting system access per country.'
                        : 'Create credentials and designate which country accounting systems this user can access.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setUserModalOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Form */}
                <form onSubmit={handleSaveUserModal} className="space-y-4">
                  {modalError && (
                    <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-600 dark:text-red-400 font-medium">
                      {modalError}
                    </div>
                  )}

                  {/* Name, Username & Email */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={modalName}
                        onChange={(e) => setModalName(e.target.value)}
                        placeholder="e.g. Erik Lindqvist"
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Username (Login ID) *
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          value={modalUsername}
                          onChange={(e) => setModalUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                          placeholder="e.g. erik.lindqvist"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 pl-9"
                        />
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">Unique login handle (e.g. @erik.lindqvist)</p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Email Address *
                      </label>
                      <div className="relative">
                        <input
                          type="email"
                          required
                          value={modalEmail}
                          onChange={(e) => setModalEmail(e.target.value)}
                          placeholder="e.g. erik@seasontravels.com"
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 pl-9"
                        />
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">Notification & backup account email</p>
                    </div>
                  </div>

                  {/* Password */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {editingUserId ? 'Reset Password (Leave blank to keep unchanged)' : 'Initial Password *'}
                    </label>
                    <div className="relative">
                      <input
                        type="password"
                        value={modalPassword}
                        onChange={(e) => setModalPassword(e.target.value)}
                        placeholder={editingUserId ? 'Enter new password or leave blank' : 'Minimum 6 characters'}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 pl-9"
                      />
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    </div>
                  </div>

                  {/* Security Role Selection */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Security Role & Permission Tier *
                    </label>
                    <select
                      value={modalRole}
                      onChange={(e) => setModalRole(e.target.value as any)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    >
                      <option value="STAFF">STAFF (Ticketing &amp; Sales Operator)</option>
                      <option value="SUPER_ADMIN">SUPER_ADMIN (Global Super Administrator - Full Access to All Countries)</option>
                    </select>
                    {modalRole !== 'SUPER_ADMIN' && (
                      <div className="mt-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
                        <div className="font-bold">Staff Access Permissions:</div>
                        <div>• Quotes: Full Access (Create, Edit, Delete)</div>
                        <div>• Receipts (Invoices): Edit Only (Cannot Delete)</div>
                        <div>• Vendor Bills &amp; Credit Notes: Cannot Delete</div>
                      </div>
                    )}
                  </div>

                  {/* Country Selection for Accounting System */}
                  <div className="pt-2">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <label className="block text-xs font-bold text-slate-900 dark:text-white">
                          Country Accounting System Access *
                        </label>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Select which country branches this user can access accounting transactions for:
                        </p>
                      </div>

                      {modalRole !== 'SUPER_ADMIN' && (
                        <div className="flex items-center space-x-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setModalAssignedCompanies(companies.map((c: any) => c._id).filter(Boolean) as string[])}
                            className="text-sky-600 dark:text-sky-400 hover:underline font-semibold cursor-pointer"
                          >
                            Select All
                          </button>
                          <span className="text-slate-300 dark:text-slate-700">•</span>
                          <button
                            type="button"
                            onClick={() => setModalAssignedCompanies([])}
                            className="text-slate-500 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>

                    {modalRole === 'SUPER_ADMIN' ? (
                      <div className="p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs text-purple-700 dark:text-purple-300 flex items-center space-x-2.5">
                        <Globe className="w-5 h-5 text-purple-500 flex-shrink-0" />
                        <div>
                          <div className="font-bold">Global Access Granted Automatically</div>
                          <div className="text-[11px] opacity-80 mt-0.5">
                            Super Administrators automatically possess full multi-country permissions across Sweden, Denmark, Italy, Sri Lanka and all accounting records.
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {companies.map((comp: any) => {
                          const isSelected = modalAssignedCompanies.includes(comp._id);
                          return (
                            <button
                              type="button"
                              key={comp._id}
                              onClick={() => {
                                setModalAssignedCompanies((prev) =>
                                  prev.includes(comp._id)
                                    ? prev.filter((id) => id !== comp._id)
                                    : [...prev, comp._id]
                                );
                              }}
                              className={`flex items-center space-x-3 p-3 rounded-xl border text-left transition cursor-pointer ${
                                isSelected
                                  ? 'bg-sky-500/10 border-sky-500/40 text-sky-950 dark:text-sky-200 font-semibold shadow-xs'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                              }`}
                            >
                              <CountryFlag country={comp.country} code={comp.code} size="md" />
                              <div className="flex-1 min-w-0">
                                <div className="text-xs font-bold truncate">{comp.name}</div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                  {comp.country} • Currency: {comp.defaultCurrency}
                                </div>
                              </div>
                              <div
                                className={`w-4 h-4 rounded-md border flex items-center justify-center transition ${
                                  isSelected
                                    ? 'bg-sky-500 border-sky-500 text-white'
                                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800'
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Modal Action Buttons */}
                  <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setUserModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={modalSaving}
                      className="px-5 py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-lg flex items-center space-x-2 transition disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {modalSaving
                          ? 'Saving User...'
                          : editingUserId
                          ? 'Save Changes'
                          : 'Create User Account'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
