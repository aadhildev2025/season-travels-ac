'use client';

import React, { useEffect, useState } from 'react';
import { Mail, X, Paperclip, FileText, Trash2, Send, Loader2, CheckCircle2 } from 'lucide-react';

export const PASSENGER_EMAIL_TEMPLATE = `Dear Passenger!

Online check-in for all flights opens 24 hours prior to departure.
You will receive a digital boarding pass automatically after check-in to your E-mail.

Baggage Split Rules

* 40 KG Baggage Split Flexibility: You may split the 40 kg across multiple bags (e.g., two 20 kg bags or 25 kg + 15 kg)

* 45 KG Baggage Split Flexibility: You may split the 45 kg across multiple bags (e.g 25 kg + 20 kg)

* 46 KG Baggage Split Flexibility: You may split the 46 kg across multiple bags (e.g 26 kg + 20 kg)

*Just make sure you have obtained an approved Electronic Travel Authorisation (ETA) VISA if you are travelling to a country that requires.

*Please ensure that your passport is valid and meets the required validity period for your travel dates to avoid any travel complications.

THANK YOU FOR CONTACTING US.

Ticketing Team
+46 737887845   SWEDEN & DENMARK
+39 0599127871  ITALY

Njalsgade 21F, 2  S 2300
Copenhagen, Denmark
www.seasontravels.com`;

export interface EmailExtraAttachment {
  filename: string;
  contentBase64: string;
  contentType: string;
  size: number;
}

export interface EmailComposePayload {
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  bodyText: string;
  includeDocumentPdf: boolean;
  extraAttachments: Array<{
    filename: string;
    contentBase64: string;
    contentType: string;
  }>;
}

interface EmailComposerModalProps {
  open: boolean;
  onClose: () => void;
  documentLabel: string;
  documentFilename: string;
  defaultTo: string;
  defaultSubject: string;
  sending: boolean;
  onSend: (payload: EmailComposePayload) => Promise<{ success: boolean; error?: string } | void>;
}

export function EmailComposerModal({
  open,
  onClose,
  documentLabel,
  documentFilename,
  defaultTo,
  defaultSubject,
  sending,
  onSend,
}: EmailComposerModalProps) {
  const [to, setTo] = useState(defaultTo);
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [subject, setSubject] = useState(defaultSubject);
  const [bodyText, setBodyText] = useState(PASSENGER_EMAIL_TEMPLATE);
  const [includeDocumentPdf, setIncludeDocumentPdf] = useState(true);
  const [extraAttachments, setExtraAttachments] = useState<EmailExtraAttachment[]>([]);
  const [error, setError] = useState('');
  const [sentSuccessTo, setSentSuccessTo] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTo(defaultTo || '');
      setCc('');
      setBcc('');
      setSubject(defaultSubject || '');
      setBodyText(PASSENGER_EMAIL_TEMPLATE);
      setIncludeDocumentPdf(true);
      setExtraAttachments([]);
      setError('');
      setSentSuccessTo(null);
    }
  }, [open, defaultTo, defaultSubject]);

  if (!open) return null;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      if (file.size > 10 * 1024 * 1024) {
        setError(`"${file.name}" exceeds 10 MB limit.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        setExtraAttachments((prev) => [
          ...prev,
          {
            filename: file.name,
            contentBase64: dataUrl,
            contentType: file.type || 'application/octet-stream',
            size: file.size,
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!to.trim() || !to.includes('@')) {
      setError('Please enter a valid recipient email address.');
      return;
    }
    if (!subject.trim()) {
      setError('Subject is required.');
      return;
    }
    const res = await onSend({
      to: to.trim(),
      cc: cc.trim(),
      bcc: bcc.trim(),
      subject: subject.trim(),
      bodyText,
      includeDocumentPdf,
      extraAttachments: extraAttachments.map(({ filename, contentBase64, contentType }) => ({
        filename,
        contentBase64,
        contentType,
      })),
    });
    if (res && !res.success) {
      setError(res.error || 'Failed to send email. Please check recipient and try again.');
    } else if (!res || res.success) {
      setSentSuccessTo(to.trim());
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2">
            <Mail className="w-4 h-4 text-sky-500" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Send Email ({documentLabel})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {sentSuccessTo ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Email Sent Successfully</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {documentLabel} was sent to <span className="font-semibold text-slate-800 dark:text-slate-200">{sentSuccessTo}</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold rounded-xl transition cursor-pointer"
            >
              OK
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3">
              {error && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs rounded-xl">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  To *
                </label>
                <input
                  type="text"
                  required
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    CC
                  </label>
                  <input
                    type="text"
                    value={cc}
                    onChange={(e) => setCc(e.target.value)}
                    placeholder="Optional CC"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    BCC
                  </label>
                  <input
                    type="text"
                    value={bcc}
                    onChange={(e) => setBcc(e.target.value)}
                    placeholder="Optional BCC"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Subject *
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Message
                </label>
                <textarea
                  rows={7}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:border-sky-500 font-sans"
                />
              </div>

              {/* Attachments */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <Paperclip className="w-3.5 h-3.5 text-sky-500" />
                    <span>Attachments</span>
                  </span>
                  <label className="px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-sky-600 dark:text-sky-400 text-[11px] font-semibold rounded-lg flex items-center gap-1 cursor-pointer transition">
                    <Paperclip className="w-3 h-3" />
                    <span>Attach File</span>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx"
                      onChange={handleFilePick}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold text-sky-700 dark:text-sky-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeDocumentPdf}
                      onChange={(e) => setIncludeDocumentPdf(e.target.checked)}
                      className="rounded border-sky-400 text-sky-600 focus:ring-sky-500"
                    />
                    <FileText className="w-3 h-3" />
                    <span>{documentFilename}</span>
                  </label>

                  {extraAttachments.map((att, idx) => (
                    <div
                      key={`${att.filename}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200"
                    >
                      <FileText className="w-3 h-3 text-slate-400" />
                      <span className="max-w-[150px] truncate">{att.filename}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setExtraAttachments((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-500 hover:text-rose-600 cursor-pointer"
                        title="Remove attachment"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Pinned Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="px-4 py-2 bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition cursor-pointer"
              >
                {sending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
