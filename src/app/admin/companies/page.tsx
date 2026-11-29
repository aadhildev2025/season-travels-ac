'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi } from '@/lib/client-api';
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
  const { user, selectedCompany, companies = [], refreshData } = useApp();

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

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [swiftCode, setSwiftCode] = useState('');
  const [invoicePrefix, setInvoicePrefix] = useState('');
  const [terms, setTerms] = useState('');
  const [footer, setFooter] = useState('');

  // PDF Customization State
  const [pdfPrimaryColor, setPdfPrimaryColor] = useState('#0284c7');
  const [pdfInvoiceTitle, setPdfInvoiceTitle] = useState('TAX INVOICE');
  const [pdfQuotationTitle, setPdfQuotationTitle] = useState('FLIGHT QUOTATION');
  const [pdfInvoiceTerms, setPdfInvoiceTerms] = useState('');
  const [pdfQuotationTerms, setPdfQuotationTerms] = useState('');
  const [pdfFooterNotes, setPdfFooterNotes] = useState('');
  const [pdfShowBankDetails, setPdfShowBankDetails] = useState(true);
  const [pdfShowAirlineLogo, setPdfShowAirlineLogo] = useState(true);
  const [pdfShowPaidStamp, setPdfShowPaidStamp] = useState(true);
  const [pdfCustomLogoUrl, setPdfCustomLogoUrl] = useState('');
  const [pdfSaving, setPdfSaving] = useState(false);
  const [pdfSaved, setPdfSaved] = useState(false);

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
      setTerms(selectedCompany.termsAndConditions || '');
      setFooter(selectedCompany.footerText || '');

      const ps = (selectedCompany as any).pdfSettings || {};
      setPdfPrimaryColor(ps.primaryColor || '#0284c7');
      setPdfInvoiceTitle(ps.invoiceTitle || 'TAX INVOICE');
      setPdfQuotationTitle(ps.quotationTitle || 'FLIGHT QUOTATION');
      setPdfInvoiceTerms(ps.invoiceTerms || selectedCompany.termsAndConditions || '');
      setPdfQuotationTerms(ps.quotationTerms || selectedCompany.termsAndConditions || '');
      setPdfFooterNotes(ps.footerNotes || selectedCompany.footerText || '');
      setPdfShowBankDetails(ps.showBankDetails !== false);
      setPdfShowAirlineLogo(ps.showAirlineLogo !== false);
      setPdfShowPaidStamp(ps.showPaidStamp !== false);
      setPdfCustomLogoUrl(ps.customLogoUrl || '');
    }
  }, [selectedCompany]);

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
          invoiceTerms: pdfInvoiceTerms,
          quotationTerms: pdfQuotationTerms,
          footerNotes: pdfFooterNotes,
          showBankDetails: pdfShowBankDetails,
          showAirlineLogo: pdfShowAirlineLogo,
          showPaidStamp: pdfShowPaidStamp,
          customLogoUrl: pdfCustomLogoUrl,
        },
      }),
    });

    if (res.success) {
      setPdfSaved(true);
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
        termsAndConditions: terms,
        footerText: footer,
      }),
    });

    if (res.success) {
      setSaved(true);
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

        <main className="p-8 space-y-6 flex-1 overflow-y-auto w-full max-w-6xl">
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

              {/* Terms */}
              <div className="glass-card p-6 rounded-2xl space-y-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
                <h2 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
                  Terms & Footer Text
                </h2>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Standard Terms & Conditions</label>
                  <textarea
                    rows={3}
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">PDF Footer Text</label>
                  <input
                    type="text"
                    value={footer}
                    onChange={(e) => setFooter(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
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
          )}

          {/* TAB 4: PDF TEMPLATE CUSTOMIZATION (INVOICE & QUOTATION) */}
          {activeTab === 'pdf' && (
            <form onSubmit={handlePdfSave} className="space-y-6">
              {/* PDF Settings Header Card */}
              <div className="p-6 rounded-2xl bg-gradient-to-r from-sky-500/10 via-indigo-500/5 to-transparent border border-sky-500/20 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center space-x-4">
                  <div className="w-12 h-12 rounded-2xl bg-sky-500 text-white flex items-center justify-center shadow-md">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                      <span>PDF Document Template Customization</span>
                      {selectedCompany && (
                        <CountryFlag country={selectedCompany.country} code={selectedCompany.code} size="sm" />
                      )}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Customize titles, branding colors, terms & conditions, and layout for {selectedCompany?.name || 'Company'} PDFs
                    </p>
                  </div>
                </div>

                {pdfSaved && (
                  <div className="px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center space-x-2 animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>PDF Settings Saved!</span>
                  </div>
                )}
              </div>

              {/* Section 1: Colors & Document Titles */}
              <div className="glass-card p-6 rounded-2xl space-y-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
                <h3 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider flex items-center space-x-2">
                  <Palette className="w-4 h-4" />
                  <span>Branding & Document Titles</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Primary Color */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Theme Accent Color
                    </label>
                    <div className="flex items-center space-x-2">
                      <input
                        type="color"
                        value={pdfPrimaryColor}
                        onChange={(e) => setPdfPrimaryColor(e.target.value)}
                        className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer p-0.5 bg-transparent"
                      />
                      <input
                        type="text"
                        value={pdfPrimaryColor}
                        onChange={(e) => setPdfPrimaryColor(e.target.value)}
                        className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs font-mono font-bold"
                        placeholder="#0284c7"
                      />
                    </div>
                    {/* Quick color swatches */}
                    <div className="flex items-center space-x-1.5 mt-2">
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

                  {/* Invoice Title */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Invoice PDF Title
                    </label>
                    <input
                      type="text"
                      value={pdfInvoiceTitle}
                      onChange={(e) => setPdfInvoiceTitle(e.target.value)}
                      placeholder="e.g. TAX INVOICE, INVOICE, BILL"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">Displayed in top header of invoice PDFs</p>
                  </div>

                  {/* Quotation Title */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Quotation PDF Title
                    </label>
                    <input
                      type="text"
                      value={pdfQuotationTitle}
                      onChange={(e) => setPdfQuotationTitle(e.target.value)}
                      placeholder="e.g. FLIGHT QUOTATION, ESTIMATE"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">Displayed in top header of quotation PDFs</p>
                  </div>
                </div>

                {/* Custom Logo URL */}
                <div className="pt-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Custom Logo URL (Optional Override)
                  </label>
                  <input
                    type="text"
                    value={pdfCustomLogoUrl}
                    onChange={(e) => setPdfCustomLogoUrl(e.target.value)}
                    placeholder="https://... or leave blank to use company default logo"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Section 2: Display Toggles */}
              <div className="glass-card p-6 rounded-2xl space-y-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
                <h3 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
                  Document Elements & Layout Toggles
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Bank Details */}
                  <label className="flex items-start space-x-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 cursor-pointer hover:bg-slate-100/50 dark:hover:bg-slate-900 transition">
                    <input
                      type="checkbox"
                      checked={pdfShowBankDetails}
                      onChange={(e) => setPdfShowBankDetails(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block">Bank Account Details</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Print bank name, account number & IBAN in invoice footer</span>
                    </div>
                  </label>

                  {/* Airline Logos */}
                  <label className="flex items-start space-x-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 cursor-pointer hover:bg-slate-100/50 dark:hover:bg-slate-900 transition">
                    <input
                      type="checkbox"
                      checked={pdfShowAirlineLogo}
                      onChange={(e) => setPdfShowAirlineLogo(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block">Airline Logos</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Render airline logos inside flight itinerary tables</span>
                    </div>
                  </label>

                  {/* Paid Stamp */}
                  <label className="flex items-start space-x-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 cursor-pointer hover:bg-slate-100/50 dark:hover:bg-slate-900 transition">
                    <input
                      type="checkbox"
                      checked={pdfShowPaidStamp}
                      onChange={(e) => setPdfShowPaidStamp(e.target.checked)}
                      className="w-4 h-4 mt-0.5 rounded text-sky-600 border-slate-300 focus:ring-sky-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block">PAID Stamp / Ribbon</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Display green diagonal "PAID" badge when invoice is settled</span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Section 3: Terms & Conditions */}
              <div className="glass-card p-6 rounded-2xl space-y-4 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm">
                <h3 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
                  Terms & Conditions Customization
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Invoice Terms & Conditions
                    </label>
                    <textarea
                      rows={5}
                      value={pdfInvoiceTerms}
                      onChange={(e) => setPdfInvoiceTerms(e.target.value)}
                      placeholder="Enter line-separated terms for Invoices:&#10;* The current schedule can be canceled without prior notice&#10;* Penalties apply for date changes&#10;* Non-refundable air fares"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs font-mono leading-relaxed"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Quotation Terms & Conditions
                    </label>
                    <textarea
                      rows={5}
                      value={pdfQuotationTerms}
                      onChange={(e) => setPdfQuotationTerms(e.target.value)}
                      placeholder="Enter line-separated terms for Quotations:&#10;* Price quoted is subject to seat availability&#10;* Valid until expiry date&#10;* Fares may change prior to ticketing"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs font-mono leading-relaxed"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    PDF Footer Notes / Disclaimers
                  </label>
                  <input
                    type="text"
                    value={pdfFooterNotes}
                    onChange={(e) => setPdfFooterNotes(e.target.value)}
                    placeholder="e.g. Thank you for booking with Season Travels! For 24/7 assistance call +46 737887845"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs"
                  />
                </div>
              </div>

              {/* Save Button */}
              <button
                type="submit"
                disabled={pdfSaving}
                className="w-full py-3 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-lg flex items-center justify-center space-x-2 transition disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{pdfSaving ? 'Saving PDF Settings...' : 'Save PDF Template Customization'}</span>
              </button>
            </form>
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
                      <option value="SUPER_ADMIN">SUPER_ADMIN (Global Super Administrator - Full Access to All Countries)</option>
                      <option value="COMPANY_ADMIN">COMPANY_ADMIN (Branch Manager / Administrator for Selected Countries)</option>
                      <option value="ACCOUNTANT">ACCOUNTANT (Financial Accountant - Invoices, Payments, Expenses & Reports)</option>
                      <option value="STAFF">STAFF (Ticketing & Sales Operator)</option>
                    </select>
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
