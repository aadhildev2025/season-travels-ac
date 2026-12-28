'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData } from '@/lib/client-api';
import { uploadAttachmentFile } from '@/lib/file-upload';
import {
  Mail,
  Send,
  Paperclip,
  CheckSquare,
  Square,
  Image as ImageIcon,
  Eye,
  Trash2,
  CheckCircle2,
  X,
} from 'lucide-react';

export default function NewsletterPage() {
  const { selectedCompany } = useApp();
  const [customers, setCustomers] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached =
        getCachedData(`/api/customers?companyId=${selectedCompany._id}&limit=100`) ||
        getCachedData(`/api/customers?companyId=${selectedCompany._id}`);
      return cached?.customers || (Array.isArray(cached) ? cached : []);
    }
    return [];
  });
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  // Custom Header / Body / Footer state
  const [headerImageUrl, setHeaderImageUrl] = useState('');
  const [headerImageName, setHeaderImageName] = useState('');
  const [headerImageHeight, setHeaderImageHeight] = useState(240);
  const [headerImageFit, setHeaderImageFit] = useState<'cover' | 'contain'>('cover');
  const [headerTitle, setHeaderTitle] = useState('');
  const [headerBgColor, setHeaderBgColor] = useState('#ffffff');

  const [bodyImageUrl, setBodyImageUrl] = useState('');
  const [bodyImageName, setBodyImageName] = useState('');
  const [bodyImageHeight, setBodyImageHeight] = useState(200);

  const [footerImageUrl, setFooterImageUrl] = useState('');
  const [footerImageName, setFooterImageName] = useState('');
  const [footerImageHeight, setFooterImageHeight] = useState(48);
  const [footerText, setFooterText] = useState(
    'Season Travels\n+46 737887845 SWEDEN & DENMARK | +39 0599127871 ITALY\nWWW.SEASONTRAVELS.COM'
  );

  const [uploadingImg, setUploadingImg] = useState<'header' | 'body' | 'footer' | null>(null);
  const [showPreview, setShowPreview] = useState(true);

  const [pdfBase64, setPdfBase64] = useState<string>('');
  const [pdfFileName, setPdfFileName] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [sentPopup, setSentPopup] = useState<string | null>(null);

  const selectableEmails = useMemo(() => {
    const unique = new Set<string>();
    customers.forEach((c) => {
      const em = String(c?.email || '').trim();
      if (em && em.includes('@') && em !== 'customer@season.local') {
        unique.add(em);
      }
    });
    return Array.from(unique);
  }, [customers]);

  const loadCustomers = async () => {
    if (!selectedCompany?._id) return;
    const res = await fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=100`);
    if (res.success && res.data?.customers) {
      setCustomers(res.data.customers);
      const valid = Array.from(
        new Set<string>(
          res.data.customers
            .map((c: any) => String(c?.email || '').trim())
            .filter((e: string) => Boolean(e && e.includes('@') && e !== 'customer@season.local'))
        )
      );
      setSelectedEmails(valid);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, [selectedCompany?._id]);

  const toggleEmail = (email: string) => {
    const clean = String(email || '').trim();
    if (!clean || !clean.includes('@')) return;
    setSelectedEmails((prev) =>
      prev.includes(clean) ? prev.filter((e) => e !== clean) : [...prev, clean]
    );
  };

  const selectAllRecipients = () => {
    setSelectedEmails(selectableEmails);
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'header' | 'body' | 'footer'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(file.type) && !/\.(jpe?g|png|webp|gif)$/i.test(file.name)) {
      alert('Please select a JPG, PNG, or WebP image.');
      return;
    }
    setUploadingImg(target);
    try {
      const uploaded = await uploadAttachmentFile(file, 'attachments');
      if (target === 'header') {
        setHeaderImageUrl(uploaded.url);
        setHeaderImageName(uploaded.name || file.name);
      } else if (target === 'body') {
        setBodyImageUrl(uploaded.url);
        setBodyImageName(uploaded.name || file.name);
      } else {
        setFooterImageUrl(uploaded.url);
        setFooterImageName(uploaded.name || file.name);
      }
    } catch (err: any) {
      alert(err?.message || 'Failed to upload image');
    } finally {
      setUploadingImg(null);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPdfFileName(file.name);
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = (reader.result as string).split(',')[1];
        setPdfBase64(base64);
      };
      reader.readAsDataURL(file);
    }
  };

  const assembledHtml = useMemo(() => {
    const headerBlock =
      headerImageUrl || headerTitle.trim()
        ? `<div style="background:${headerBgColor};text-align:center;overflow:hidden;">
            ${
              headerImageUrl
                ? `<img src="${headerImageUrl}" data-filename="${headerImageName || 'header.jpg'}" alt="Header" style="width:100%;max-width:640px;max-height:${headerImageHeight}px;height:auto;display:block;margin:0 auto;" />`
                : ''
            }
            ${
              headerTitle.trim()
                ? `<div style="padding:14px 20px;color:#ffffff;font-size:20px;font-weight:700;letter-spacing:0.3px;">${headerTitle
                    .trim()
                    .replace(/\n/g, '<br/>')}</div>`
                : ''
            }
          </div>`
        : '';

    const bodyBlock = `<div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.7;">
      ${(message || '').replace(/\n/g, '<br/>')}
      ${
        bodyImageUrl
          ? `<div style="margin-top:18px;text-align:center;"><img src="${bodyImageUrl}" data-filename="${bodyImageName || 'image.jpg'}" alt="Content" style="max-width:100%;max-height:${bodyImageHeight}px;border-radius:8px;display:inline-block;" /></div>`
          : ''
      }
    </div>`;

    const footerBlock =
      footerImageUrl || footerText.trim()
        ? `<div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 24px;text-align:center;color:#475569;font-size:12px;line-height:1.6;">
            ${
              footerImageUrl
                ? `<div style="margin-bottom:10px;"><img src="${footerImageUrl}" data-filename="${footerImageName || 'footer.png'}" alt="Footer" style="height:${footerImageHeight}px;width:auto;max-width:100%;display:inline-block;" /></div>`
                : ''
            }
            ${footerText.trim() ? `<div>${footerText.trim().replace(/\n/g, '<br/>')}</div>` : ''}
          </div>`
        : '';

    return `<div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;font-family:Segoe UI,Arial,sans-serif;">
      ${headerBlock}
      ${bodyBlock}
      ${footerBlock}
    </div>`;
  }, [
    headerImageUrl,
    headerImageHeight,
    headerImageFit,
    headerTitle,
    headerBgColor,
    message,
    bodyImageUrl,
    bodyImageHeight,
    footerImageUrl,
    footerImageHeight,
    footerText,
  ]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?._id) return;
    if (selectedEmails.length === 0) {
      alert('Please select at least one recipient.');
      return;
    }

    setSending(true);
    setSentPopup(null);

    const res = await fetchApi('/api/email/newsletter', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        recipientEmails: selectedEmails,
        subject,
        message,
        htmlContent: assembledHtml,
        pdfBase64,
        pdfFileName,
      }),
    });

    if (res.success) {
      const msg = res.data?.message || `Mail sent to ${selectedEmails.length} customer(s)!`;
      setSentPopup(msg);
      setTimeout(() => setSentPopup(null), 4000);
      setSubject('');
      setMessage('');
      setPdfBase64('');
      setPdfFileName('');
    } else {
      alert(res.error || 'Failed to send email. Please check email settings.');
    }
    setSending(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto max-w-7xl w-full">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Mail className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Customer Newsletter &amp; Email Designer</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Customize Email Header Poster, Body, Footer &amp; PDF attachment and send individually to customers
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold flex items-center space-x-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Eye className="w-3.5 h-3.5 text-sky-500" />
              <span>{showPreview ? 'Hide Live Preview' : 'Show Live Preview'}</span>
            </button>
          </div>

          {sentPopup && (
            <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 animate-in fade-in slide-in-from-top-4">
              <div className="flex items-center space-x-2 px-5 py-3 bg-emerald-600 text-white font-semibold text-xs rounded-2xl shadow-xl shadow-emerald-600/30 border border-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>✓ {sentPopup}</span>
              </div>
            </div>
          )}

          <form onSubmit={handleSend} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left: Customer Selection */}
            <div className="lg:col-span-3 glass-card p-4 rounded-2xl space-y-3 h-fit">
              <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase">
                  Recipients ({selectedEmails.length}/{selectableEmails.length})
                </span>
                <div className="flex items-center gap-2">
                  {selectedEmails.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedEmails([])}
                      className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline font-semibold cursor-pointer"
                    >
                      Unselect All
                    </button>
                  )}
                  {selectedEmails.length < selectableEmails.length && (
                    <button
                      type="button"
                      onClick={selectAllRecipients}
                      className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline font-semibold cursor-pointer"
                    >
                      Select All
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2 max-h-[620px] overflow-y-auto">
                {customers.map((c) => {
                  const selected = selectedEmails.includes(c.email);
                  return (
                    <div
                      key={c._id}
                      onClick={() => toggleEmail(c.email)}
                      className={`p-2.5 rounded-xl border text-xs cursor-pointer flex items-center justify-between transition ${
                        selected
                          ? 'bg-sky-50 dark:bg-sky-500/10 border-sky-300 dark:border-sky-500/40 text-slate-900 dark:text-slate-100'
                          : 'bg-white dark:bg-slate-950/40 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {c.displayName || c.fullName}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{c.email}</div>
                      </div>
                      {selected ? (
                        <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Middle: Header / Body / Footer Customizer */}
            <div className={`${showPreview ? 'lg:col-span-5' : 'lg:col-span-9'} space-y-4`}>
              {/* 1. HEADER SECTION */}
              <div className="glass-card p-5 rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                    1. Email Header (Poster / Banner Image)
                  </span>
                  {headerImageUrl && (
                    <button
                      type="button"
                      onClick={() => setHeaderImageUrl('')}
                      className="text-[11px] text-rose-500 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove Image</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="px-3.5 py-2 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-xs font-semibold rounded-xl cursor-pointer flex items-center space-x-1.5 transition">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{uploadingImg === 'header' ? 'Uploading...' : headerImageUrl ? 'Change Header Poster' : 'Upload Header Image / Poster'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={(e) => handleImageUpload(e, 'header')}
                      disabled={uploadingImg !== null}
                      className="hidden"
                    />
                  </label>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 font-semibold">Size:</span>
                    <input
                      type="range"
                      min={100}
                      max={600}
                      step={10}
                      value={headerImageHeight}
                      onChange={(e) => setHeaderImageHeight(Number(e.target.value))}
                      className="w-32 cursor-pointer"
                    />
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 w-12">
                      {headerImageHeight}px
                    </span>
                  </div>

                  <select
                    value={headerImageFit}
                    onChange={(e) => setHeaderImageFit(e.target.value as 'cover' | 'contain')}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs cursor-pointer"
                  >
                    <option value="cover">Fill Width (Cover)</option>
                    <option value="contain">Fit Full Poster (Contain)</option>
                  </select>

                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="text-slate-500">Bg:</span>
                    <input
                      type="color"
                      value={headerBgColor}
                      onChange={(e) => setHeaderBgColor(e.target.value)}
                      className="w-7 h-7 rounded border border-slate-200 cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Header Banner Text (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Happy New Year 2027 from Season Travels!"
                    value={headerTitle}
                    onChange={(e) => setHeaderTitle(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {/* 2. BODY SECTION */}
              <div className="glass-card p-5 rounded-2xl space-y-3.5">
                <div className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 border-b border-slate-100 dark:border-slate-800 pb-2">
                  2. Email Subject &amp; Body
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email Subject *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Exclusive Seasonal Travel Offers from Season Travels"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Message Body (HTML Supported) *
                  </label>
                  <textarea
                    required
                    rows={6}
                    placeholder="Dear Valued Customer,&#10;&#10;Please find attached our latest travel updates and itineraries..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 leading-relaxed"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <label className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl cursor-pointer flex items-center space-x-1.5 transition">
                    <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
                    <span>{uploadingImg === 'body' ? 'Uploading...' : bodyImageUrl ? 'Change Body Image' : 'Add Body Image (Optional)'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={(e) => handleImageUpload(e, 'body')}
                      disabled={uploadingImg !== null}
                      className="hidden"
                    />
                  </label>
                  {bodyImageUrl && (
                    <>
                      <input
                        type="range"
                        min={100}
                        max={450}
                        step={10}
                        value={bodyImageHeight}
                        onChange={(e) => setBodyImageHeight(Number(e.target.value))}
                        className="w-28 cursor-pointer"
                      />
                      <span className="font-mono text-[11px] text-slate-500">{bodyImageHeight}px</span>
                      <button
                        type="button"
                        onClick={() => setBodyImageUrl('')}
                        className="text-xs text-rose-500 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Attach PDF Document (Optional)
                  </label>
                  <div className="flex items-center space-x-3">
                    <label className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl cursor-pointer flex items-center space-x-2 transition shadow-sm">
                      <Paperclip className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      <span>{pdfFileName || 'Choose PDF File'}</span>
                      <input type="file" accept="application/pdf" onChange={handleFileUpload} className="hidden" />
                    </label>
                    {pdfFileName && (
                      <button
                        type="button"
                        onClick={() => {
                          setPdfBase64('');
                          setPdfFileName('');
                        }}
                        className="text-xs text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. FOOTER SECTION */}
              <div className="glass-card p-5 rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                    3. Email Footer (Logo &amp; Text)
                  </span>
                  {footerImageUrl && (
                    <button
                      type="button"
                      onClick={() => setFooterImageUrl('')}
                      className="text-[11px] text-rose-500 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove Footer Image</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl cursor-pointer flex items-center space-x-1.5 transition">
                    <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
                    <span>{uploadingImg === 'footer' ? 'Uploading...' : footerImageUrl ? 'Change Footer Image' : 'Upload Footer Logo / Image'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={(e) => handleImageUpload(e, 'footer')}
                      disabled={uploadingImg !== null}
                      className="hidden"
                    />
                  </label>
                  {footerImageUrl && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-500">Height:</span>
                      <input
                        type="range"
                        min={24}
                        max={200}
                        step={4}
                        value={footerImageHeight}
                        onChange={(e) => setFooterImageHeight(Number(e.target.value))}
                        className="w-28 cursor-pointer"
                      />
                      <span className="font-mono text-[11px]">{footerImageHeight}px</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Footer Text
                  </label>
                  <textarea
                    rows={3}
                    value={footerText}
                    onChange={(e) => setFooterText(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {!showPreview && (
                <button
                  type="submit"
                  disabled={sending}
                  className="w-full py-3 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 flex items-center justify-center space-x-2 transition cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {sending
                      ? 'Dispatching Email Campaign...'
                      : `Send Email to ${selectedEmails.length} Customer(s)`}
                  </span>
                </button>
              )}
            </div>

            {/* Right: Sticky Live Preview & Send Button beside Editor */}
            {showPreview && (
              <div className="lg:col-span-4 lg:sticky lg:top-4 space-y-3">
                <div className="glass-card p-4 rounded-2xl space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Live Email Preview
                  </div>
                  <div
                    className="bg-slate-100 dark:bg-slate-950 p-3 rounded-xl overflow-x-auto max-h-[600px] overflow-y-auto"
                    dangerouslySetInnerHTML={{ __html: assembledHtml }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={sending}
                  className="w-full py-3 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 flex items-center justify-center space-x-2 transition cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {sending
                      ? 'Dispatching Email Campaign...'
                      : `Send Email to ${selectedEmails.length} Customer(s)`}
                  </span>
                </button>
              </div>
            )}
          </form>
        </main>
      </div>
    </div>
  );
}
