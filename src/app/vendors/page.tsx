'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Plus, Building, Search, X, FileText, Edit2, Trash2, CheckCircle2, GripVertical } from 'lucide-react';
import Link from 'next/link';

export default function VendorsPage() {
  const { selectedCompany } = useApp();

  const getVendorsUrl = (searchTerm: string = '') => {
    if (!selectedCompany?._id) return '';
    return `/api/vendors?companyId=${selectedCompany._id}&search=${encodeURIComponent(searchTerm)}`;
  };

  const [vendors, setVendors] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached = getCachedData(`/api/vendors?companyId=${selectedCompany._id}&search=`) ||
                     getCachedData(`/api/vendors?companyId=${selectedCompany._id}`);
      return cached?.vendors || (Array.isArray(cached) ? cached : []);
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return !hasCachedApiData(`/api/vendors?companyId=${selectedCompany._id}&search=`) &&
             !hasCachedApiData(`/api/vendors?companyId=${selectedCompany._id}`);
    }
    return true;
  });
  const [search, setSearch] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<any | null>(null);

  // Vendor fields: Only Vendor Name, Display Name, Email, Phone
  const [vendorName, setVendorName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [organizationNumber, setOrganizationNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notification, setNotification] = useState<string | null>(null);
  const [draggedVendorId, setDraggedVendorId] = useState<string | null>(null);
  const [dragOverVendorId, setDragOverVendorId] = useState<string | null>(null);

  const getVendorOrderKey = () => `season_travels_vendor_order_${selectedCompany?._id || 'all'}`;

  const applySavedVendorOrder = (list: any[]) => {
    try {
      const raw = localStorage.getItem(getVendorOrderKey());
      if (!raw) return list;
      const savedIds: string[] = JSON.parse(raw);
      if (!Array.isArray(savedIds) || savedIds.length === 0) return list;
      const orderMap = new Map(savedIds.map((id, idx) => [id, idx]));
      return [...list].sort((a, b) => {
        const idxA = a._id && orderMap.has(a._id) ? orderMap.get(a._id)! : Number.MAX_SAFE_INTEGER;
        const idxB = b._id && orderMap.has(b._id) ? orderMap.get(b._id)! : Number.MAX_SAFE_INTEGER;
        return idxA - idxB;
      });
    } catch {
      return list;
    }
  };

  const handleDropVendor = (targetId: string) => {
    if (!draggedVendorId || draggedVendorId === targetId) {
      setDraggedVendorId(null);
      setDragOverVendorId(null);
      return;
    }
    setVendors((prev) => {
      const fromIdx = prev.findIndex((v) => v._id === draggedVendorId);
      const toIdx = prev.findIndex((v) => v._id === targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      try {
        localStorage.setItem(getVendorOrderKey(), JSON.stringify(next.map((v) => v._id).filter(Boolean)));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    setDraggedVendorId(null);
    setDragOverVendorId(null);
  };

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  const loadVendors = async () => {
    const url = getVendorsUrl(search);
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      const list = res.data?.vendors || (Array.isArray(res.data) ? res.data : (res.vendors || []));
      setVendors(applySavedVendorOrder(list));
    }
    setLoading(false);
  };

  useEffect(() => {
    const onNavReset = (e: any) => {
      if (!e?.detail || e.detail === '/vendors') {
        setCreateModalOpen(false);
        setEditModalOpen(false);
        setEditingVendor(null);
      }
    };
    window.addEventListener('sidebar-nav-reset', onNavReset);
    return () => window.removeEventListener('sidebar-nav-reset', onNavReset);
  }, []);

  useEffect(() => {
    loadVendors();
  }, [selectedCompany?._id, search]);

  const handleOpenCreate = () => {
    setVendorName('');
    setDisplayName('');
    setEmail('');
    setPhone('');
    setOrganizationNumber('');
    setError('');
    setCreateModalOpen(true);
  };

  const handleOpenEdit = (v: any) => {
    setEditingVendor(v);
    setVendorName(v.vendorName || v.name || '');
    setDisplayName(v.displayName || v.vendorName || v.name || '');
    setEmail(v.email || '');
    setPhone(v.phone || '');
    setOrganizationNumber(v.organizationNumber || '');
    setError('');
    setEditModalOpen(true);
  };

  const handleVendorNameChange = (val: string) => {
    setVendorName(val);
    // Automatically match Display Name if Display Name is empty or matches previous vendorName
    if (!displayName || displayName === vendorName) {
      setDisplayName(val);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCompany?._id) return;

    if (!vendorName.trim()) {
      setError('Vendor Name is required');
      return;
    }

    setSaving(true);
    const res = await fetchApi('/api/vendors', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        vendorName: vendorName.trim(),
        displayName: (displayName.trim() || vendorName.trim()),
        email: email.trim(),
        phone: phone.trim(),
        organizationNumber: organizationNumber.trim(),
      }),
    });

    if (res.success) {
      setCreateModalOpen(false);
      setVendorName('');
      setDisplayName('');
      setEmail('');
      setPhone('');
      setOrganizationNumber('');
      showNotification('Vendor registered successfully');
      loadVendors();
    } else {
      setError(res.error || 'Failed to register vendor');
    }
    setSaving(false);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!editingVendor?._id) return;

    if (!vendorName.trim()) {
      setError('Vendor Name is required');
      return;
    }

    setSaving(true);
    const res = await fetchApi('/api/vendors', {
      method: 'PUT',
      body: JSON.stringify({
        _id: editingVendor._id,
        vendorName: vendorName.trim(),
        displayName: (displayName.trim() || vendorName.trim()),
        email: email.trim(),
        phone: phone.trim(),
        organizationNumber: organizationNumber.trim(),
      }),
    });

    if (res.success) {
      setEditModalOpen(false);
      setEditingVendor(null);
      showNotification('Vendor updated successfully');
      loadVendors();
    } else {
      setError(res.error || 'Failed to update vendor');
    }
    setSaving(false);
  };

  const handleDelete = async (v: any) => {
    const vName = v.displayName || v.vendorName || v.name;
    if (!confirm(`Are you sure you want to delete vendor "${vName}" (${v.vendorId})?`)) return;

    setDeletingId(v._id);
    const res = await fetchApi(`/api/vendors?id=${v._id}`, { method: 'DELETE' });
    if (res.success) {
      showNotification(`Vendor ${vName} deleted successfully`);
      loadVendors();
    } else {
      alert(res.error || 'Failed to delete vendor');
    }
    setDeletingId(null);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
          {notification && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold rounded-xl flex items-center space-x-2 animate-in fade-in duration-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>{notification}</span>
            </div>
          )}

          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Building className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <span>Vendor Directory</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Airlines, suppliers, ticket consolidators, and vendor statements
              </p>
            </div>

            <button
              onClick={handleOpenCreate}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Register Vendor</span>
            </button>
          </div>

          <div className="glass-panel p-4 rounded-xl flex items-center space-x-4">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search by Vendor Name, Display Name, Vendor ID, Email, Phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-sky-500 shadow-sm"
              />
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
            </div>
          </div>

          {!createModalOpen && !editModalOpen && (
          <div className="glass-card rounded-2xl overflow-hidden shadow-sm">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4 w-8"></th>
                  <th className="p-4">Vendor Name</th>
                  <th className="p-4">Org. Number</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Phone</th>
                  <th className="p-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">Loading vendors...</td>
                  </tr>
                ) : vendors.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 italic">No vendors registered yet.</td>
                  </tr>
                ) : (
                  vendors.map((v) => {
                    const vName = v.vendorName || v.name || '-';
                    const dName = v.displayName || vName;
                    const vId = v._id || '';
                    const isDragged = Boolean(vId) && draggedVendorId === vId;
                    const isDragOver = Boolean(vId) && dragOverVendorId === vId && draggedVendorId !== vId;

                    return (
                      <tr
                        key={v._id}
                        draggable={!search && Boolean(vId)}
                        onDragStart={() => vId && setDraggedVendorId(vId)}
                        onDragOver={(e) => {
                          if (search || !vId) return;
                          e.preventDefault();
                          if (dragOverVendorId !== vId) setDragOverVendorId(vId);
                        }}
                        onDrop={(e) => {
                          if (search || !vId) return;
                          e.preventDefault();
                          handleDropVendor(vId);
                        }}
                        onDragEnd={() => {
                          setDraggedVendorId(null);
                          setDragOverVendorId(null);
                        }}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition ${
                          isDragged ? 'opacity-40 bg-sky-50/50 dark:bg-sky-950/30' : ''
                        } ${isDragOver ? 'border-t-2 border-t-sky-500 bg-sky-50/40 dark:bg-sky-950/20' : ''}`}
                      >
                        <td className="pl-3 pr-1 py-4 text-slate-400">
                          {!search && (
                            <span title="Drag to reorder" className="cursor-grab active:cursor-grabbing inline-flex items-center justify-center hover:text-sky-500">
                              <GripVertical className="w-4 h-4" />
                            </span>
                          )}
                        </td>
                        <td className="p-4 font-semibold text-slate-900 dark:text-slate-100">{vName}</td>
                        <td className="p-4 font-mono text-slate-600 dark:text-slate-300">
                          {v.organizationNumber || <span className="text-slate-400 italic">-</span>}
                        </td>
                        <td className="p-4 text-slate-600 dark:text-slate-300">
                          {v.email ? (
                            <a href={`mailto:${v.email}`} className="hover:text-sky-500 hover:underline">
                              {v.email}
                            </a>
                          ) : (
                            <span className="text-slate-400 italic">-</span>
                          )}
                        </td>
                        <td className="p-4 text-slate-600 dark:text-slate-400">
                          {v.phone || <span className="text-slate-400 italic">-</span>}
                        </td>
                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center space-x-1.5">
                            <Link
                              href={`/vendors/statement?vendorId=${v.vendorId}`}
                              className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-purple-600 dark:text-purple-400 text-[10px] font-semibold rounded-lg transition inline-flex items-center space-x-1 border border-slate-200 dark:border-slate-700"
                              title="View Vendor Statement"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Statement</span>
                            </Link>

                            <button
                              type="button"
                              onClick={() => handleOpenEdit(v)}
                              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-sky-500 rounded-lg transition"
                              title="Edit Vendor"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDelete(v)}
                              disabled={deletingId === v._id}
                              className="p-1 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-400 hover:text-rose-500 rounded-lg transition disabled:opacity-50"
                              title="Delete Vendor"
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
          )}

          {/* Inline Register New Vendor Form */}
          {createModalOpen && (
            <div className="glass-card rounded-2xl p-6 max-w-2xl space-y-4 shadow-sm">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Register New Vendor</h3>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer flex items-center space-x-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Back to Vendors</span>
                </button>
              </div>

                {error && (
                  <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">
                    {error}
                  </div>
                )}

                <form onSubmit={handleCreate} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Vendor Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Amadeus Scandinavia / Emirates Direct"
                        value={vendorName}
                        onChange={(e) => handleVendorNameChange(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Organization Number (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 556123-4567"
                        value={organizationNumber}
                        onChange={(e) => setOrganizationNumber(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Email (Optional)
                      </label>
                      <input
                        type="email"
                        placeholder="tickets@vendor.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Phone (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="+46 8 500 1200"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setCreateModalOpen(false)}
                      className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-6 py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 transition cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Registering...' : 'Register Vendor'}
                    </button>
                  </div>
                </form>
            </div>
          )}

          {/* Inline Edit Vendor Form */}
          {editModalOpen && editingVendor && (
            <div className="glass-card rounded-2xl p-6 max-w-2xl space-y-4 shadow-sm">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Edit Vendor ({editingVendor.vendorId})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditModalOpen(false);
                    setEditingVendor(null);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer flex items-center space-x-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Back to Vendors</span>
                </button>
              </div>

                {error && (
                  <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">
                    {error}
                  </div>
                )}

                <form onSubmit={handleUpdate} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Vendor Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Vendor Legal Name"
                      value={vendorName}
                      onChange={(e) => setVendorName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Organization Number (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 556123-4567"
                      value={organizationNumber}
                      onChange={(e) => setOrganizationNumber(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Email (Optional)
                      </label>
                      <input
                        type="email"
                        placeholder="tickets@vendor.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Phone (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="+46 8 500 1200"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditModalOpen(false);
                        setEditingVendor(null);
                      }}
                      className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-6 py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 transition cursor-pointer disabled:opacity-50"
                    >
                      {saving ? 'Updating...' : 'Update Vendor'}
                    </button>
                  </div>
                </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
