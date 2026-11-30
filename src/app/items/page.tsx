'use client';

import React, { useEffect, useState, useRef, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData, clearApiCache } from '@/lib/client-api';
import { detectAirlineFromItemName, findAirlineByIata, DetectedAirline, AIRLINE_DIRECTORY, getAirlineLogoUrl } from '@/lib/countries';
import { IItem } from '@/types';
import {
  Package,
  Plus,
  Search,
  Image as ImageIcon,
  Upload,
  Link as LinkIcon,
  X,
  Edit2,
  Trash2,
  AlertCircle,
  Save,
  Check,
  RefreshCw,
  Plane,
  DollarSign,
  Sparkles,
} from 'lucide-react';

function ItemsContent() {
  const { selectedCompany } = useApp();
  const searchParams = useSearchParams();
  const currency = selectedCompany?.defaultCurrency || 'SEK';

  const getItemsUrl = () => {
    const query = selectedCompany?._id ? `?companyId=${selectedCompany._id}` : '';
    return `/api/items${query}`;
  };

  const [isMounted, setIsMounted] = useState(false);
  const [items, setItems] = useState<IItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState('');

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<IItem | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [baggage, setBaggage] = useState('');
  const [price, setPrice] = useState<string>('');
  const [imageUrl, setImageUrl] = useState('');
  const [customImageChosen, setCustomImageChosen] = useState(false);
  const [showAirlinePicker, setShowAirlinePicker] = useState(false);
  const [airlineSearch, setAirlineSearch] = useState('');
  const [manualAirlineCode, setManualAirlineCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // File upload ref
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Live detection of Airline IATA code as user types Item Name
  const detectedAirline = useMemo<DetectedAirline | null>(() => {
    return detectAirlineFromItemName(name);
  }, [name]);

  // When detected airline changes, auto-set default logo if user has not uploaded a custom picture or manually selected
  useEffect(() => {
    if (manualAirlineCode) return;
    if (detectedAirline && !customImageChosen) {
      setImageUrl(detectedAirline.logoUrl);
    } else if (!detectedAirline && !customImageChosen && !editingItem) {
      setImageUrl('');
    }
  }, [detectedAirline, customImageChosen, editingItem, manualAirlineCode]);

  const filteredAirlineDirectory = useMemo(() => {
    if (!airlineSearch.trim()) return AIRLINE_DIRECTORY.slice(0, 36);
    const s = airlineSearch.toLowerCase();
    return AIRLINE_DIRECTORY.filter(
      (al) =>
        al.name.toLowerCase().includes(s) ||
        al.iata.toLowerCase().includes(s) ||
        al.country?.toLowerCase().includes(s) ||
        al.aliases?.some((a) => a.toLowerCase().includes(s))
    );
  }, [airlineSearch]);

  const loadItems = async () => {
    const url = getItemsUrl();
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi<IItem[]>(url);
    if (res.success && Array.isArray(res.data)) {
      setItems(res.data);
    } else {
      setItems([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    setIsMounted(true);
    const query = selectedCompany?._id ? `?companyId=${selectedCompany._id}` : '';
    const cached = getCachedData(`/api/items${query}`);
    if (Array.isArray(cached) && cached.length > 0) {
      setItems(cached);
      setLoading(false);
    }
    loadItems();
  }, [selectedCompany?._id]);

  // Open modal if URL has ?new=true
  useEffect(() => {
    if (searchParams.get('new') === 'true') {
      handleOpenCreate();
    }
  }, [searchParams]);

  const handleOpenCreate = () => {
    setEditingItem(null);
    setName('');
    setDescription('');
    setBaggage('');
    setPrice('');
    setImageUrl('');
    setCustomImageChosen(false);
    setShowAirlinePicker(false);
    setAirlineSearch('');
    setManualAirlineCode('');
    setError('');
    setModalOpen(true);
  };

  const handleOpenEdit = (item: IItem) => {
    setEditingItem(item);
    setName(item.name);
    setDescription(item.description || '');
    setBaggage(item.baggage || '');
    setPrice(item.price !== undefined && item.price !== null && item.price > 0 ? String(item.price) : '');
    setImageUrl(item.imageUrl || '');
    setCustomImageChosen(!!item.imageUrl && !detectAirlineFromItemName(item.name));
    setShowAirlinePicker(false);
    setAirlineSearch('');
    setManualAirlineCode(item.airlineCode || '');
    setError('');
    setModalOpen(true);
  };

  // Handle local file upload & base64 conversion
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, SVG, WebP)');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('Image file size should be less than 2MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setCustomImageChosen(true);
        setError('');
      }
    };
    reader.onerror = () => {
      setError('Failed to read image file');
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const upperName = name.trim().toUpperCase();
    if (!upperName) {
      setError('Item name is required.');
      return;
    }

    setError('');
    setSaving(true);

    try {
      const detected = detectAirlineFromItemName(upperName);
      const chosenAirline = manualAirlineCode ? findAirlineByIata(manualAirlineCode) : detected;
      const finalImageUrl = imageUrl.trim() || (chosenAirline ? chosenAirline.logoUrl : '');
      const finalAirlineCode = manualAirlineCode || (chosenAirline ? chosenAirline.iata : (editingItem?.airlineCode || ''));
      const parsedPrice = price.trim() !== '' && !isNaN(Number(price)) ? Number(price) : 0;

      if (editingItem && editingItem._id) {
        // Update existing item
        const res = await fetchApi<IItem>('/api/items', {
          method: 'PUT',
          body: JSON.stringify({
            _id: editingItem._id,
            name: upperName,
            price: parsedPrice,
            airlineCode: finalAirlineCode,
            imageUrl: finalImageUrl,
            description: description.trim(),
            baggage: baggage.trim(),
          }),
        });

        if (res.success) {
          clearApiCache();
          setModalOpen(false);
          loadItems();
        } else {
          setError(res.error || 'Failed to update item.');
        }
      } else {
        // Create new item
        const res = await fetchApi<IItem>('/api/items', {
          method: 'POST',
          body: JSON.stringify({
            name: upperName,
            price: parsedPrice,
            airlineCode: finalAirlineCode,
            imageUrl: finalImageUrl,
            description: description.trim(),
            baggage: baggage.trim(),
            companyId: selectedCompany?._id,
          }),
        });

        if (res.success) {
          clearApiCache();
          setModalOpen(false);
          loadItems();
        } else {
          setError(res.error || 'Failed to create item.');
        }
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred while saving.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    // 1. Instantly close confirmation modal
    setDeleteConfirmId(null);
    // 2. Instantly remove from items list (0ms optimistic UI update)
    setItems((prev) => prev.filter((item) => item._id !== id));

    setDeleting(true);
    try {
      clearApiCache();
      await fetchApi(`/api/items?id=${id}`, {
        method: 'DELETE',
      });
      clearApiCache();
      loadItems();
    } catch (err) {
      console.error('Delete item error:', err);
    } finally {
      setDeleting(false);
    }
  };

  // Filter items based on search input
  const filteredItems = items.filter((item) =>
    item.name.toLowerCase().includes(search.toLowerCase()) ||
    (item.airlineCode && item.airlineCode.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-8 space-y-6 flex-1 overflow-y-auto">
          {/* Top Bar Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Package className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Item Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Manage flight tickets, travel packages, and catalog items with auto airline logo detection & pricing
              </p>
            </div>

            <button
              onClick={handleOpenCreate}
              className="flex items-center space-x-2 px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold rounded-xl text-xs shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Item</span>
            </button>
          </div>

          {/* Search, Filter & View Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search items by name, IATA code (e.g. QR ADULT, EK, ticket)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-9 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center space-x-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium bg-slate-100 dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
                Total: <strong className="text-slate-900 dark:text-white">{filteredItems.length}</strong> items
              </span>
              <button
                onClick={loadItems}
                title="Refresh list"
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isMounted && loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Items Display: Clean Table View Only */}
          {loading ? (
            <div className="flex flex-col items-center justify-center p-16 space-y-3">
              <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-slate-500">Loading catalog items...</p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="text-center py-16 px-4 bg-white dark:bg-slate-950 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
              <div className="w-14 h-14 rounded-2xl bg-sky-500/10 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto mb-3">
                <Package className="w-7 h-7" />
              </div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {search ? 'No items match your search' : 'No items added yet'}
              </h3>
              {search && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                  No items found with name containing "{search}". Try another keyword.
                </p>
              )}
              {!search && (
                <button
                  onClick={handleOpenCreate}
                  className="mt-4 inline-flex items-center space-x-2 px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white rounded-xl text-xs font-medium shadow-sm transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Item</span>
                </button>
              )}
            </div>
          ) : (
            <div className="glass-card rounded-2xl overflow-hidden shadow-sm">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-4">Item Name</th>
                    <th className="p-4">Detected Airline</th>
                    <th className="p-4">Price</th>
                    <th className="p-4">Date Added</th>
                    <th className="p-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                  {filteredItems.map((item) => {
                    const itemAirline = detectAirlineFromItemName(item.name) || (item.airlineCode ? findAirlineByIata(item.airlineCode) : null);
                    const displayLogo = item.imageUrl || (itemAirline ? itemAirline.logoUrl : '');

                    return (
                      <tr key={item._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                        <td className="p-4">
                          <div className="flex items-center space-x-3">
                            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0 p-1">
                              {displayLogo ? (
                                <img
                                  src={displayLogo}
                                  alt={item.name}
                                  className="w-full h-full object-contain"
                                  onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                                />
                              ) : (
                                <Package className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 dark:text-white block">
                                {item.name}
                              </span>
                              {(item.description || item.baggage) && (
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  {item.description && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                                      {item.description}
                                    </span>
                                  )}
                                  {item.baggage && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 font-mono font-bold">
                                      BAGGAGE **{item.baggage.replace(/^BAGGAGE\s*\*\*/i, '').replace(/\*\*$/i, '').trim()}**
                                    </span>
                                  )}
                                </div>
                              )}
                              {itemAirline && (
                                <span className="text-[10px] text-slate-400 font-mono block">
                                  IATA: {itemAirline.iata}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="p-4">
                          {itemAirline ? (
                            <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800">
                              <Plane className="w-3 h-3" />
                              <span>{itemAirline.name}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">None (Standard Item)</span>
                          )}
                        </td>

                        <td className="p-4 font-mono font-medium text-slate-900 dark:text-white">
                          {item.price !== undefined && item.price !== null && Number(item.price) > 0 ? (
                            <span>
                              {currency} {Number(item.price).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-600 font-normal">-</span>
                          )}
                        </td>

                        <td className="p-4 font-mono text-slate-500 dark:text-slate-400">
                          {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-'}
                        </td>

                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center space-x-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(item)}
                              className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-sky-500 rounded-lg transition"
                              title="Edit Item"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(item._id!)}
                              className="p-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-400 hover:text-rose-500 rounded-lg transition"
                              title="Delete Item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>

      {/* Add / Edit Item Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {editingItem ? 'Edit Item' : 'Add New Item'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Enter item name and optional price. IATA codes auto-detect airline logos.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Error Banner */}
            {error && (
              <div className="mx-6 mt-4 p-3 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs rounded-xl flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Modal Form */}
            <form onSubmit={handleSave} className="p-6 space-y-4">
              {/* 1. Item Name Input with Auto-detection */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Item Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="E.G. QR ADULT, EK CHILD, TICKET, VISA SERVICE..."
                  value={name}
                  onChange={(e) => setName(e.target.value.toUpperCase())}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition font-medium uppercase"
                />

                {/* Quick Presets for CHILD and INFANT */}
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <span className="text-[11px] text-slate-400 font-medium">Quick presets:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setName('CHILD');
                      setDescription('2-11 YEARS');
                      setBaggage('7+40KG');
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold hover:bg-sky-100 dark:hover:bg-sky-900/60 transition cursor-pointer"
                  >
                    👶 CHILD (2-11 YRS, 7+40KG)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setName('INFANT');
                      setDescription('');
                      setBaggage('10KG');
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold hover:bg-sky-100 dark:hover:bg-sky-900/60 transition cursor-pointer"
                  >
                    🍼 INFANT (10KG)
                  </button>
                </div>

                {/* Auto Detection Feedback Alert */}
                {detectedAirline ? (
                  <div className="mt-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 flex items-center justify-between animate-in fade-in duration-150">
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-700/80 flex items-center justify-center p-1 overflow-hidden shrink-0 shadow-2xs">
                        <img
                          src={detectedAirline.logoUrl}
                          alt={detectedAirline.name}
                          className="w-full h-full object-contain"
                          onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                        />
                      </div>
                      <div>
                        <div className="flex items-center space-x-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                            Airline Detected: {detectedAirline.name} ({detectedAirline.iata})
                          </span>
                        </div>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                          Logo automatically detected & attached to <strong>"{name}"</strong>
                        </p>
                      </div>
                    </div>
                  </div>
                ) : name.trim() ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 flex items-center space-x-1">
                    <span>Standard item (no airline code detected). Will display normally.</span>
                  </p>
                ) : null}
              </div>

              {/* 2. Price Input (Optional) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Price <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <span className="text-[11px] text-slate-400">Default Currency: {currency}</span>
                </div>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                    {currency}
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="0.00 (leave blank or 0 for custom rate)"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-16 pr-4 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition font-mono"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Keep empty or 0 if pricing is flexible or decided on quotation.
                </p>
              </div>

              {/* 3. Description / Age Category (Optional) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Description / Age Category <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. 2-11 YEARS, ADULT, UNDER 2 YEARS"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Appears under the item name in quotations and invoices.
                </p>
              </div>

              {/* 4. Baggage Allowance (Optional) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Baggage Allowance <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. 7+40KG, 10KG, 2PC 23KG"
                  value={baggage}
                  onChange={(e) => setBaggage(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition font-mono"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Will auto-append as BAGGAGE **allowance** when chosen in quotation.
                </p>
              </div>

              {/* 3. Item Picture / Airline Logo Section */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Item Logo / Picture <span className="text-slate-400 font-normal">(Optional)</span>
                </label>

                {/* Picture Preview */}
                <div className="space-y-3">
                  {imageUrl ? (
                    <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-center p-4">
                      <img
                        src={imageUrl}
                        alt="Item Logo Preview"
                        className="max-h-full max-w-full object-contain"
                        onError={() => setError('Invalid image URL or unable to load image')}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setImageUrl('');
                          setCustomImageChosen(true);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white transition shadow"
                        title="Remove image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      {detectedAirline && imageUrl === detectedAirline.logoUrl && (
                        <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-emerald-600/90 text-white text-[10px] font-medium flex items-center space-x-1 shadow">
                          <Check className="w-2.5 h-2.5" />
                          <span>Auto-detected {detectedAirline.name} Logo</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4 text-center text-slate-400">
                      <ImageIcon className="w-6 h-6 mx-auto mb-1 stroke-1 text-slate-400 dark:text-slate-500" />
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        No picture chosen. If an IATA code (like QR) is entered, its airline logo will be detected automatically.
                      </p>
                    </div>
                  )}

                  {/* Upload or Choose Airline options */}
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setShowAirlinePicker(!showAirlinePicker)}
                      className={`flex-1 flex items-center justify-center space-x-1.5 px-3 py-2 border rounded-xl text-xs font-semibold transition cursor-pointer ${
                        showAirlinePicker
                          ? 'bg-sky-500 text-white border-sky-500 shadow-sm'
                          : 'bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                      }`}
                    >
                      <Plane className="w-3.5 h-3.5" />
                      <span>{showAirlinePicker ? 'Close Airline Directory' : 'Browse Airline Logos'}</span>
                    </button>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 flex items-center justify-center space-x-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-sky-500" />
                      <span>Upload Picture</span>
                    </button>
                  </div>

                  {/* Manual Airline Logo Directory Picker */}
                  {showAirlinePicker && (
                    <div className="p-3 bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                          Select Airline Logo
                        </span>
                        <span className="text-[10px] text-slate-400">Click any airline to apply</span>
                      </div>

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Search airline by name, code (QR, EK, SAS, TK, UL)..."
                          value={airlineSearch}
                          onChange={(e) => setAirlineSearch(e.target.value)}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500"
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-1 pr-1.5">
                        {filteredAirlineDirectory.map((al) => (
                          <button
                            key={al.iata}
                            type="button"
                            onClick={() => {
                              setImageUrl(getAirlineLogoUrl(al.iata));
                              setManualAirlineCode(al.iata);
                              setCustomImageChosen(true);
                              setShowAirlinePicker(false);
                            }}
                            className={`flex items-center space-x-2 p-2 rounded-lg border text-left transition hover:bg-sky-50 dark:hover:bg-slate-800 cursor-pointer ${
                              manualAirlineCode === al.iata
                                ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-950/50 ring-1 ring-sky-500'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
                            }`}
                          >
                            <div className="w-7 h-7 rounded bg-white p-0.5 border border-slate-200 shrink-0 flex items-center justify-center overflow-hidden">
                              <img
                                src={getAirlineLogoUrl(al.iata)}
                                alt={al.name}
                                className="w-full h-full object-contain"
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="block text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                                {al.name}
                              </span>
                              <span className="text-[10px] text-sky-600 dark:text-sky-400 font-mono font-semibold">
                                {al.iata}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-3 flex items-center justify-end space-x-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center space-x-1.5 px-5 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white rounded-xl text-xs font-semibold shadow-sm shadow-sky-500/20 transition disabled:opacity-50 cursor-pointer"
                >
                  {saving ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{editingItem ? 'Update Item' : 'Save Item'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-sm w-full shadow-2xl text-center">
            <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center mx-auto mb-3">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Delete Item</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-5">
              Are you sure you want to delete this item? This action cannot be undone.
            </p>
            <div className="flex items-center justify-center space-x-3">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => handleDelete(deleteConfirmId)}
                className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-xl text-xs font-semibold shadow transition disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ItemsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900 text-slate-500 text-xs">
          Loading Items...
        </div>
      }
    >
      <ItemsContent />
    </Suspense>
  );
}
