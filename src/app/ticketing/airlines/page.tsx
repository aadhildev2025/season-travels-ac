'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import {
  resolveCountry,
  findAirlineByName,
  findAirlineByIata,
  getAirlineLogoUrl,
  WORLD_COUNTRIES,
  AIRLINE_DIRECTORY,
  AirlineItem
} from '@/lib/countries';
import { Plus, Plane, Save, X, Upload, Link as LinkIcon, Image as ImageIcon, Sparkles, Trash2 } from 'lucide-react';

export default function AirlinesPage() {
  const [airlines, setAirlines] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      return getCachedData('/api/airlines') || [];
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return !hasCachedApiData('/api/airlines');
    }
    return true;
  });
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [iataCode, setIataCode] = useState('');
  const [icaoCode, setIcaoCode] = useState('');
  const [country, setCountry] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [matchedAirline, setMatchedAirline] = useState<AirlineItem | null>(null);
  const [contactEmail, setContactEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        setLogoUrl(reader.result);
        setError('');
      }
    };
    reader.onerror = () => {
      setError('Failed to read image file');
    };
    reader.readAsDataURL(file);
  };

  const closeModal = () => {
    setModalOpen(false);
    setName('');
    setIataCode('');
    setIcaoCode('');
    setCountry('');
    setLogoUrl('');
    setContactEmail('');
    setError('');
    setMatchedAirline(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const loadAirlines = async () => {
    if (!hasCachedApiData('/api/airlines')) {
      setLoading(true);
    }
    const res = await fetchApi('/api/airlines');
    if (res.success) {
      setAirlines(res.data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAirlines();
  }, []);

  const handleDelete = async (id: string, airlineName: string) => {
    if (!window.confirm(`Are you sure you want to remove "${airlineName}" from the airline database?`)) {
      return;
    }

    const res = await fetchApi(`/api/airlines?id=${id}`, {
      method: 'DELETE',
    });

    if (res.success) {
      setAirlines((prev) => prev.filter((a) => a._id !== id));
    } else {
      alert(res.error || 'Failed to remove airline.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);

    const res = await fetchApi('/api/airlines', {
      method: 'POST',
      body: JSON.stringify({ name, iataCode, icaoCode, country, logoUrl, contactEmail }),
    });

    if (res.success) {
      closeModal();
      loadAirlines();
    } else {
      setError(res.error || 'Failed to add airline.');
    }
    setSaving(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Plane className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Airline Database Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Configure IATA/ICAO airline codes and logos
              </p>
            </div>

            <button
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Airline</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {airlines.map((al) => (
              <div key={al._id} className="glass-card p-4.5 rounded-2xl flex items-center space-x-3.5 group relative hover:border-slate-300 dark:hover:border-slate-700 transition">
                <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-1 flex items-center justify-center flex-shrink-0 shadow-xs overflow-hidden">
                  <img
                    src={al.logoUrl || getAirlineLogoUrl(al.iataCode)}
                    alt={al.name}
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      const img = e.currentTarget as HTMLImageElement;
                      img.style.display = 'none';
                      if (img.parentElement) {
                        img.parentElement.innerHTML = `<span class="text-xs font-bold font-mono text-sky-600 dark:text-sky-400">${al.iataCode}</span>`;
                      }
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{al.name}</h3>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center space-x-1.5 mt-0.5">
                    <span>ICAO: {al.icaoCode}</span>
                    <span>•</span>
                    <CountryFlag country={al.country} size="sm" />
                    <span>{al.country}</span>
                  </div>
                </div>

                {/* Remove Airline Button */}
                <button
                  type="button"
                  onClick={() => handleDelete(al._id, al.name)}
                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg border border-transparent hover:border-rose-200 dark:hover:border-rose-800/60 bg-transparent hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer shrink-0"
                  title={`Remove ${al.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Modal */}
          {modalOpen && (
            <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Add New Airline</h3>
                  <button onClick={closeModal} className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleCreate} className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Airline Name *
                      </label>
                      {matchedAirline && (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center space-x-1">
                          <Sparkles className="w-3 h-3 text-emerald-500" />
                          <span>Matched: {matchedAirline.iata} ({matchedAirline.icao}) • {matchedAirline.country}</span>
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        list="airline-name-list"
                        placeholder="e.g. SriLankan Airlines, Qatar Airways..."
                        value={name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setName(val);
                          const matched = findAirlineByName(val);
                          if (matched) {
                            setMatchedAirline(matched);
                            setIataCode(matched.iata);
                            setIcaoCode(matched.icao);
                            setCountry(matched.country);
                            setLogoUrl(matched.logoUrl);
                          } else {
                            setMatchedAirline(null);
                          }
                        }}
                        className={`w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 ${
                          logoUrl ? 'pr-11' : ''
                        }`}
                      />
                      <datalist id="airline-name-list">
                        {AIRLINE_DIRECTORY.map((a) => (
                          <option key={a.iata} value={a.name}>
                            {a.iata} ({a.icao}) - {a.country}
                          </option>
                        ))}
                      </datalist>
                      {logoUrl && (
                        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md overflow-hidden bg-white border border-slate-200 p-0.5 flex items-center justify-center shadow-xs pointer-events-none">
                          <img src={logoUrl} alt="Logo" className="w-full h-full object-contain" />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">IATA Code *</label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          placeholder="UL"
                          maxLength={2}
                          value={iataCode}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            setIataCode(val);
                            if (val.length === 2) {
                              const matched = findAirlineByIata(val);
                              if (matched) {
                                setName(matched.name);
                                setIcaoCode(matched.icao);
                                if (matched.country) setCountry(matched.country);
                                setLogoUrl(matched.logoUrl);
                                setMatchedAirline(matched);
                              } else {
                                setLogoUrl(getAirlineLogoUrl(val));
                              }
                            }
                          }}
                          className={`w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono uppercase focus:outline-none focus:border-sky-500 ${
                            logoUrl ? 'pr-11' : ''
                          }`}
                        />
                        {logoUrl && (
                          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md overflow-hidden bg-white border border-slate-200 p-0.5 flex items-center justify-center shadow-xs pointer-events-none">
                            <img src={logoUrl} alt="Logo" className="w-full h-full object-contain" />
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">ICAO Code *</label>
                      <input
                        type="text"
                        required
                        placeholder="QTR"
                        maxLength={3}
                        value={icaoCode}
                        onChange={(e) => setIcaoCode(e.target.value.toUpperCase())}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono uppercase focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Country *
                      </label>
                      {country && resolveCountry(country) && (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center space-x-1">
                          <Sparkles className="w-3 h-3 text-emerald-500" />
                          <span>Flag detected: {resolveCountry(country)?.name}</span>
                        </span>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <div className="absolute left-3 flex items-center pointer-events-none">
                        <CountryFlag country={country} size="md" />
                      </div>
                      <input
                        type="text"
                        list="airline-country-list"
                        required
                        placeholder="e.g. Qatar, Sweden, United Arab Emirates..."
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        onBlur={() => {
                          const resolved = resolveCountry(country);
                          if (resolved && country.trim().length <= 3) {
                            setCountry(resolved.name);
                          }
                        }}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-11 pr-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 transition"
                      />
                      <datalist id="airline-country-list">
                        {WORLD_COUNTRIES.map((c) => (
                          <option key={c.code} value={c.name}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Airline Logo (Optional)</label>
                    <div className="space-y-2.5">
                      {/* File Upload Trigger */}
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
                          className="flex-1 flex items-center justify-center space-x-2 px-3 py-2 bg-slate-100 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-medium transition cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-sky-500" />
                          <span>Upload from Computer</span>
                        </button>
                      </div>

                      {/* Or Logo URL Input */}
                      <div className="relative">
                        <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                        <input
                          type="url"
                          placeholder="Or paste logo URL (https://...)"
                          value={logoUrl}
                          onChange={(e) => setLogoUrl(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition"
                        />
                        {logoUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setLogoUrl('');
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            title="Remove logo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Live Preview */}
                      {logoUrl ? (
                        <div className="relative h-20 w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-center p-2">
                          <img
                            src={logoUrl}
                            alt="Logo preview"
                            className="max-h-full max-w-full object-contain"
                            onError={() => setError('Invalid image URL or unable to load logo')}
                          />
                          <span className="absolute bottom-1.5 left-2 text-[9px] font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 flex items-center space-x-1">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Airline Logo Ready</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setLogoUrl('');
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                            className="absolute top-2 right-2 p-1 rounded-lg bg-black/60 hover:bg-black/80 text-white transition shadow cursor-pointer"
                            title="Remove logo"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-3 text-center text-slate-400">
                          <ImageIcon className="w-5 h-5 mx-auto mb-1 stroke-1 text-slate-400 dark:text-slate-500" />
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            No logo chosen (optional)
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Adding...' : 'Save Airline'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
