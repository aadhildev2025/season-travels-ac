'use client';

import React, { useEffect, useState, useRef, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData, clearApiCache } from '@/lib/client-api';
import { uploadAttachmentFile } from '@/lib/file-upload';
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
  GripVertical,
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
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverItemId, setDragOverItemId] = useState<string | null>(null);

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

  const getOrderStorageKey = () => `season_travels_item_order_${selectedCompany?._id || 'all'}`;

  const applySavedOrder = (list: IItem[]) => {
    try {
      const raw = localStorage.getItem(getOrderStorageKey());
      if (!raw) return list;
      const savedIds: string[] = JSON.parse(raw);
      if (!Array.isArray(savedIds) || savedIds.length === 0) return list;
      const orderMap = new Map(savedIds.map((id, idx) => [id, idx]));
      return [...list].sort((a, b) => {
        const idA = a._id || '';
        const idB = b._id || '';
        const idxA = idA && orderMap.has(idA) ? orderMap.get(idA)! : Number.MAX_SAFE_INTEGER;
        const idxB = idB && orderMap.has(idB) ? orderMap.get(idB)! : Number.MAX_SAFE_INTEGER;
        return idxA - idxB;
      });
    } catch {
      return list;
    }
  };

  const handleDropItem = (targetId: string) => {
    if (!draggedItemId || draggedItemId === targetId) {
      setDraggedItemId(null);
      setDragOverItemId(null);
      return;
    }
    setItems((prev) => {
      const fromIdx = prev.findIndex((i) => i._id === draggedItemId);
      const toIdx = prev.findIndex((i) => i._id === targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      try {
        localStorage.setItem(getOrderStorageKey(), JSON.stringify(next.map((i) => i._id).filter(Boolean)));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    setDraggedItemId(null);
    setDragOverItemId(null);
  };

  const loadItems = async () => {
    const baseUrl = getItemsUrl();
    const liteUrl = `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}excludeImages=1`;
    if (!hasCachedApiData(baseUrl) && !hasCachedApiData(liteUrl)) {
      setLoading(true);
    }

    // 1. Try fast metadata-only load first so the table renders immediately (<150ms)
    const liteRes = await fetchApi<IItem[]>(liteUrl);
    if (liteRes.success && Array.isArray(liteRes.data)) {
      setItems(applySavedOrder(liteRes.data));
      setLoading(false);
    }

    // 2. Load full items (with imageUrl) or hydrate logos map
    const res = await fetchApi<IItem[]>(baseUrl);
    if (res.success && Array.isArray(res.data)) {
      const ordered = applySavedOrder(res.data);
      setItems(ordered);
      setLoading(false);
      // Silently migrate any legacy base64 item logos to One.com storage when running on One.com
      const isLocalhost =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      if (!isLocalhost) {
        const legacyItems = ordered.filter(
          (it: any) => it._id && typeof it.imageUrl === 'string' && it.imageUrl.startsWith('data:image')
        );
        if (legacyItems.length > 0) {
          (async () => {
            let migratedAny = false;
            for (const it of legacyItems) {
              try {
                const resp = await fetch(it.imageUrl!);
                const blob = await resp.blob();
                const ext = blob.type.includes('jpeg') || blob.type.includes('jpg') ? 'jpg' : 'png';
                const safeName = String(it.name || 'logo').replace(/[^a-zA-Z0-9_-]/g, '_');
                const file = new File([blob], `${safeName}.${ext}`, { type: blob.type || 'image/png' });
                const uploaded = await uploadAttachmentFile(file, 'logos');
                if (uploaded?.url && !uploaded.url.startsWith('data:')) {
                  await fetchApi('/api/items', {
                    method: 'PUT',
                    body: JSON.stringify({ _id: it._id, imageUrl: uploaded.url }),
                  });
                  migratedAny = true;
                  setItems((prev) =>
                    prev.map((p) => (p._id === it._id ? { ...p, imageUrl: uploaded.url } : p))
                  );
                }
              } catch {}
            }
            if (migratedAny) clearApiCache();
          })();
        }
      }
    } else if (!liteRes.success) {
      setItems([]);
      setLoading(false);
    } else if (liteRes.success && Array.isArray(liteRes.data)) {
      // Full list timed out due to oversized base64 logos; migrate items 1-by-1 via ?id= on One.com
      const isLocalhost =
        typeof window !== 'undefined' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
      if (!isLocalhost) {
        (async () => {
          let migratedAny = false;
          for (const it of liteRes.data as any[]) {
            if (!it._id) continue;
            try {
              const singleRes = await fetchApi<any>(`/api/items?id=${it._id}`);
              const img = singleRes?.data?.imageUrl;
              if (typeof img === 'string' && img.startsWith('data:image')) {
                const resp = await fetch(img);
                const blob = await resp.blob();
                const ext = blob.type.includes('jpeg') || blob.type.includes('jpg') ? 'jpg' : 'png';
                const safeName = String(it.name || 'logo').replace(/[^a-zA-Z0-9_-]/g, '_');
                const file = new File([blob], `${safeName}.${ext}`, { type: blob.type || 'image/png' });
                const uploaded = await uploadAttachmentFile(file, 'logos');
                if (uploaded?.url && !uploaded.url.startsWith('data:')) {
                  await fetchApi('/api/items', {
                    method: 'PUT',
                    body: JSON.stringify({ _id: it._id, imageUrl: uploaded.url }),
                  });
                  migratedAny = true;
                  setItems((prev) =>
                    prev.map((p) => (p._id === it._id ? { ...p, imageUrl: uploaded.url } : p))
                  );
                }
              } else if (typeof img === 'string' && img) {
                setItems((prev) => prev.map((p) => (p._id === it._id ? { ...p, imageUrl: img } : p)));
              }
            } catch {}
          }
          if (migratedAny) clearApiCache();
        })();
      }
    }
  };

  useEffect(() => {
    const onNavReset = (e: any) => {
      if (!e?.detail || e.detail === '/items') {
        setModalOpen(false);
      }
    };
    window.addEventListener('sidebar-nav-reset', onNavReset);
    return () => window.removeEventListener('sidebar-nav-reset', onNavReset);
  }, []);

  useEffect(() => {
    setIsMounted(true);
    const query = selectedCompany?._id ? `?companyId=${selectedCompany._id}` : '';
    const cached = getCachedData(`/api/items${query}`);
    if (Array.isArray(cached) && cached.length > 0) {
      setItems(applySavedOrder(cached));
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
    setCustomImageChosen(!!item.imageUrl);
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
      if (typeof reader.result !== 'string') return;
      const rawUrl = reader.result;
      const img = new Image();
      img.onload = async () => {
        const maxDim = 220;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((img.width || maxDim) * scale));
        canvas.height = Math.max(1, Math.round((img.height || maxDim) * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
          if (blob) {
            try {
              const compressedFile = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.png', { type: 'image/png' });
              const uploaded = await uploadAttachmentFile(compressedFile, 'logos');
              setImageUrl(uploaded.url);
              setCustomImageChosen(true);
              setError('');
              return;
            } catch {}
          }
          const compressed = canvas.toDataURL('image/png');
          setImageUrl(compressed.length < rawUrl.length ? compressed : rawUrl);
        } else {
          setImageUrl(rawUrl);
        }
        setCustomImageChosen(true);
        setError('');
      };
      img.onerror = async () => {
        try {
          const uploaded = await uploadAttachmentFile(file, 'logos');
          setImageUrl(uploaded.url);
        } catch {
          setImageUrl(rawUrl);
        }
        setCustomImageChosen(true);
        setError('');
      };
      img.src = rawUrl;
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
      const finalImageUrl = imageUrl.trim();
      const finalAirlineCode = manualAirlineCode || (editingItem?.airlineCode || '');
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

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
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
          {!modalOpen && (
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
          )}

          {/* Inline Add / Edit Item Form */}
          {modalOpen ? (
            <div className="glass-card rounded-2xl overflow-hidden shadow-sm max-w-2xl">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-7 h-7 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                    <Package className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white leading-tight">
                      {editingItem ? 'Edit Item' : 'Add New Item'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Enter item details and upload a logo manually.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer flex items-center space-x-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Back to Items</span>
                </button>
              </div>
              {error && (
                <div className="mx-5 mt-3 p-2.5 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs rounded-xl flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              <form onSubmit={handleSave} className="p-5 space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Item Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="E.G. QR ADULT, EK CHILD, TICKET, VISA SERVICE..."
                    value={name}
                    onChange={(e) => setName(e.target.value.toUpperCase())}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition font-medium uppercase"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Price ({currency}) <span className="text-slate-400 font-normal">(Opt.)</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0.00"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Age Category <span className="text-slate-400 font-normal">(Opt.)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 2-11 YEARS, ADULT"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Description <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Baggage 7+40KG, includes seat selection, meals..."
                    value={baggage}
                    onChange={(e) => setBaggage(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition font-mono resize-y min-h-[52px]"
                  />
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Item Logo / Picture <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <div className="flex items-center space-x-3">
                    {imageUrl ? (
                      <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-center p-1 shrink-0">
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
                          className="absolute -top-1 -right-1 p-0.5 rounded-full bg-red-500 hover:bg-red-600 text-white shadow cursor-pointer"
                          title="Remove image"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                        <ImageIcon className="w-4 h-4 stroke-1" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 flex items-center justify-center space-x-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-sky-500" />
                      <span>{imageUrl ? 'Change Picture' : 'Upload Picture'}</span>
                    </button>
                  </div>
                </div>
                <div className="pt-2.5 flex items-center justify-end space-x-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-xl transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center space-x-1.5 px-4 py-1.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white rounded-xl text-xs font-semibold shadow-sm shadow-sky-500/20 transition disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{editingItem ? 'Update Item' : 'Save Item'}</span>
                  </button>
                </div>
              </form>
            </div>
          ) : loading ? (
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
                    <th className="p-4 w-8"></th>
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
                    const itemId = item._id || '';
                    const isDragged = Boolean(itemId) && draggedItemId === itemId;
                    const isDragOver = Boolean(itemId) && dragOverItemId === itemId && draggedItemId !== itemId;

                    return (
                      <tr
                        key={item._id}
                        draggable={!search && Boolean(itemId)}
                        onDragStart={() => itemId && setDraggedItemId(itemId)}
                        onDragOver={(e) => {
                          if (search || !itemId) return;
                          e.preventDefault();
                          if (dragOverItemId !== itemId) setDragOverItemId(itemId);
                        }}
                        onDrop={(e) => {
                          if (search || !itemId) return;
                          e.preventDefault();
                          handleDropItem(itemId);
                        }}
                        onDragEnd={() => {
                          setDraggedItemId(null);
                          setDragOverItemId(null);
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
