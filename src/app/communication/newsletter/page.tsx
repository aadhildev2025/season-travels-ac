'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData } from '@/lib/client-api';
import { Mail, Send, Paperclip, CheckSquare, Square } from 'lucide-react';

export default function NewsletterPage() {
  const { selectedCompany } = useApp();
  const [customers, setCustomers] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached = getCachedData(`/api/customers?companyId=${selectedCompany._id}&limit=100`) ||
                     getCachedData(`/api/customers?companyId=${selectedCompany._id}`);
      return cached?.customers || (Array.isArray(cached) ? cached : []);
    }
    return [];
  });
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [pdfBase64, setPdfBase64] = useState<string>('');
  const [pdfFileName, setPdfFileName] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const loadCustomers = async () => {
    if (!selectedCompany?._id) return;
    const res = await fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=100`);
    if (res.success && res.data?.customers) {
      setCustomers(res.data.customers);
      setSelectedEmails(res.data.customers.map((c: any) => c.email).filter(Boolean));
    }
  };

  useEffect(() => {
    loadCustomers();
  }, [selectedCompany]);

  const toggleEmail = (email: string) => {
    setSelectedEmails((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]
    );
  };

  const toggleSelectAll = () => {
    if (selectedEmails.length === customers.length) {
      setSelectedEmails([]);
    } else {
      setSelectedEmails(customers.map((c) => c.email).filter(Boolean));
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

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?._id) return;
    if (selectedEmails.length === 0) {
      alert('Please select at least one recipient.');
      return;
    }

    setSending(true);
    setStatusMsg('Sending emails independently via Ethereal SMTP...');

    const res = await fetchApi('/api/email/newsletter', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        recipientEmails: selectedEmails,
        subject,
        message,
        pdfBase64,
        pdfFileName,
      }),
    });

    if (res.success) {
      setStatusMsg(`Success! ${res.data?.message}`);
      setSubject('');
      setMessage('');
      setPdfBase64('');
      setPdfFileName('');
    } else {
      setStatusMsg(`Error: ${res.error}`);
    }
    setSending(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto max-w-5xl">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <Mail className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              <span>Customer Newsletter & PDF Document Dispatch</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Send announcements, travel offers, or PDF documents to clients with individual recipient privacy (Section 48)
            </p>
          </div>

          {statusMsg && (
            <div className="p-4 bg-sky-500/10 border border-sky-500/30 rounded-xl text-sky-600 dark:text-sky-400 text-xs font-mono">
              {statusMsg}
            </div>
          )}

          <form onSubmit={handleSend} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left: Customer Selection */}
            <div className="glass-card p-5 rounded-2xl space-y-3">
              <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase">Recipients ({selectedEmails.length}/{customers.length})</span>
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline font-semibold"
                >
                  {selectedEmails.length === customers.length ? 'Deselect All' : 'Select All'}
                </button>
              </div>

              <div className="space-y-2 max-h-96 overflow-y-auto">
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
                      <div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{c.fullName}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">{c.email}</div>
                      </div>
                      {selected ? <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400" /> : <Square className="w-4 h-4 text-slate-400" />}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Email Content & PDF Attachment */}
            <div className="lg:col-span-2 glass-card p-6 rounded-2xl space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email Subject *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Exclusive Seasonal Travel Offers from Season Travels"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Message Body (HTML Supported) *</label>
                <textarea
                  required
                  rows={8}
                  placeholder="Dear Valued Customer,&#10;&#10;Please find attached our latest travel updates and itineraries..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Attach PDF Document (Optional)</label>
                <div className="flex items-center space-x-3">
                  <label className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl cursor-pointer flex items-center space-x-2 transition shadow-sm">
                    <Paperclip className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>{pdfFileName || 'Choose PDF File'}</span>
                    <input type="file" accept="application/pdf" onChange={handleFileUpload} className="hidden" />
                  </label>
                  {pdfFileName && (
                    <button type="button" onClick={() => { setPdfBase64(''); setPdfFileName(''); }} className="text-xs text-red-600 dark:text-red-400 hover:underline">
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={sending}
                className="w-full py-3 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 flex items-center justify-center space-x-2 transition mt-4 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{sending ? 'Dispatching Email Campaign...' : `Send Newsletter to ${selectedEmails.length} Customers`}</span>
              </button>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
