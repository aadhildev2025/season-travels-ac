'use client';

import React, { useEffect, useState, useRef, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { detectAirlineFromItemName, findAirlineByIata, DetectedAirline } from '@/lib/countries';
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
  LayoutGrid,
  List,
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

  const [items, setItems] = useState<IItem[]>(() => {
    if (typeof window !== 'undefined') {
      const query = selectedCompany?._id ? `?companyId=${selectedCompany._id}` : '';
      const cached = getCachedData(`/api/items${query}`);
      if (Array.isArray(cached)) return cached;
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const query = selectedCompany?._id ? `?companyId=${selectedCompany._id}` : '';
      return !hasCachedApiData(`/api/items${query}`);
    }
    return true;
  });
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<IItem | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState<string>('');
  const [imageUrl, setImageUrl] = useState('');
  const [customImageChosen, setCustomImageChosen] = useState(false);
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

  // When detected airline changes, auto-set default logo if user has not uploaded a custom picture
  useEffect(() => {
    if (detectedAirline && !customImageChosen) {
      setImageUrl(detectedAirline.logoUrl);
    } else if (!detectedAirline && !customImageChosen && !editingItem) {
      setImageUrl('');
    }
  }, [detectedAirline, customImageChosen, editingItem]);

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
    setPrice('');
    setImageUrl('');
    setCustomImageChosen(false);
    setError('');
    setModalOpen(true);
  };

  const handleOpenEdit = (item: IItem) => {
    setEditingItem(item);
    setName(item.name);
    setPrice(item.price !== undefined && item.price !== null && item.price > 0 ? String(item.price) : '');
    setImageUrl(item.imageUrl || '');
    setCustomImageChosen(!!item.imageUrl && !detectAirlineFromItemName(item.name));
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
    if (!name.trim()) {
      setError('Item name is required.');
      return;
    }

    setError('');
    setSaving(true);

    try {
      const finalAirline = detectAirlineFromItemName(name);
      const finalImageUrl = imageUrl.trim() || (finalAirline ? finalAirline.logoUrl : '');
      const finalAirlineCode = finalAirline ? finalAirline.iata : (editingItem?.airlineCode || '');
      const parsedPrice = price.trim() !== '' && !isNaN(Number(price)) ? Number(price) : 0;

      if (editingItem && editingItem._id) {
        // Update existing item
        const res = await fetchApi<IItem>('/api/items', {
          method: 'PUT',
          body: JSON.stringify({
            _id: editingItem._id,
            name: name.trim(),
            price: parsedPrice,
            airlineCode: finalAirlineCode,
            imageUrl: finalImageUrl,
          }),
        });

        if (res.success) {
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
            name: name.trim(),
            price: parsedPrice,
            airlineCode: finalAirlineCode,
            imageUrl: finalImageUrl,
            companyId: selectedCompany?._id,
          }),
        });

        if (res.success) {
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
    setDeleting(true);
    const res = await fetchApi(`/api/items?id=${id}`, {
      method: 'DELETE',
    });

    if (res.success) {
      setDeleteConfirmId(null);
      loadItems();
    } else {
      alert(res.error || 'Failed to delete item.');
    }
    setDeleting(false);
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
              {/* View Mode Toggle */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-lg transition ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-xs'
                      : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                  title="Grid View"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-lg transition ${
                    viewMode === 'table'
                      ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-xs'
                      : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                  title="Table View"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>

              <span className="font-medium bg-slate-100 dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
                Total: <strong className="text-slate-900 dark:text-white">{filteredItems.length}</strong> items
              </span>
              <button
                onClick={loadItems}
                title="Refresh list"
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Items Display */}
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
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                {search
                  ? `No items found with name containing "${search}". Try another keyword.`
                  : 'Start creating your catalog items. Try entering an IATA code like "QR ADULT" to automatically detect the airline logo!'}
              </p>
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
          ) : viewMode === 'grid' ? (
            /* Grid View */
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
              {filteredItems.map((item) => {
                const itemAirline = detectAirlineFromItemName(item.name) || (item.airlineCode ? findAirlineByIata(item.airlineCode) : null);
                const displayLogo = item.imageUrl || (itemAirline ? itemAirline.logoUrl : '');

                return (
                  <div
                    key={item._id}
                    className="group bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800/80 overflow-hidden shadow-sm hover:shadow-md transition-all duration-200 flex flex-col"
                  >
                    {/* Image / Logo Display Container */}
                    <div className="relative aspect-square w-full bg-slate-50 dark:bg-slate-900/60 flex items-center justify-center overflow-hidden border-b border-slate-100 dark:border-slate-800/80 p-6">
                      {displayLogo ? (
                        <img
                          src={displayLogo}
                          alt={item.name}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300 drop-shadow-sm"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                            const parent = (e.target as HTMLElement).parentElement;
                            if (parent) {
                              const fallback = parent.querySelector('.image-fallback');
                              if (fallback) fallback.classList.remove('hidden');
                            }
                          }}
                        />
                      ) : null}

                      {/* Fallback for items with no image or generic names like 'ticket' */}
                      <div
                        className={`image-fallback flex flex-col items-center justify-center text-slate-300 dark:text-slate-600 p-4 ${
                          displayLogo ? 'hidden' : ''
                        }`}
                      >
                        <Package className="w-12 h-12 stroke-[1.2] mb-2 text-slate-300 dark:text-slate-600" />
                        <span className="text-[10px] font-mono tracking-wider uppercase text-slate-400 dark:text-slate-500">
                          Catalog Item
                        </span>
                      </div>

                      {/* Airline Badge if detected */}
                      {itemAirline && (
                        <div className="absolute top-2.5 left-2.5">
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white/95 dark:bg-slate-900/95 text-sky-600 dark:text-sky-400 border border-slate-200/80 dark:border-slate-700 shadow-xs backdrop-blur-xs">
                            <Plane className="w-2.5 h-2.5" />
                            <span>{itemAirline.iata}</span>
                          </span>
                        </div>
                      )}

                      {/* Quick Action Overlay Buttons */}
                      <div className="absolute top-2.5 right-2.5 flex items-center space-x-1.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-200">
                        <button
                          onClick={() => handleOpenEdit(item)}
                          title="Edit Item"
                          className="p-1.5 rounded-lg bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-white dark:hover:bg-slate-900 shadow-sm backdrop-blur-xs transition"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteConfirmId(item._id!)}
                          title="Delete Item"
                          className="p-1.5 rounded-lg bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 hover:text-red-600 dark:hover:text-red-400 hover:bg-white dark:hover:bg-slate-900 shadow-sm backdrop-blur-xs transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Item Details: Name, Logo badge & Price */}
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <div className="flex items-center space-x-2">
                          {itemAirline && displayLogo ? (
                            <img
                              src={displayLogo}
                              alt={itemAirline.name}
                              className="w-5 h-5 object-contain rounded shrink-0 bg-slate-50 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700"
                              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                            />
                          ) : null}
                          <h4
                            className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1"
                            title={item.name}
                          >
                            {item.name}
                          </h4>
                        </div>

                        {itemAirline && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                            {itemAirline.name}
                          </p>
                        )}
                      </div>

                      {/* Price Section */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 block">
                            Price
                          </span>
                          <span className="text-xs font-bold font-mono">
                            {item.price !== undefined && item.price !== null && Number(item.price) > 0 ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {currency} {Number(item.price).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500 font-normal italic">
                                Optional / Custom
                              </span>
                            )}
                          </span>
                        </div>

                        {item.createdAt && (
                          <span className="text-[10px] text-slate-400 font-mono">
                            {new Date(item.createdAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Table View */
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
                              {itemAirline && (
                                <span className="text-[10px] text-slate-400 font-mono">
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

                        <td className="p-4 font-mono font-bold">
                          {item.price !== undefined && item.price !== null && Number(item.price) > 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              {currency} {Number(item.price).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-normal italic">Optional / Custom</span>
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
                  placeholder="e.g. QR ADULT, EK CHILD, ticket, Visa Service..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition font-medium"
                />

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

                  {/* Upload or Custom URL options */}
                  <div className="flex items-center space-x-2">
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
                      <span>Upload Custom Picture</span>
                    </button>
                  </div>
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
