'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  FileText,
  Italic,
  Loader2,
  Mail,
  Paperclip,
  Send,
  Trash2,
  Underline,
  UploadCloud,
} from 'lucide-react';
import { PASSENGER_EMAIL_TEMPLATE, EmailExtraAttachment } from './EmailComposerModal';

export interface InlineEmailComposePayload {
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  includeDocumentPdf: boolean;
  extraAttachments: Array<{
    filename: string;
    contentBase64: string;
    contentType: string;
  }>;
}

interface InlineEmailComposerProps {
  documentLabel: string;
  documentFilename: string;
  defaultTo: string;
  defaultSubject: string;
  sending: boolean;
  onBack: () => void;
  onSend: (payload: InlineEmailComposePayload) => Promise<{ success: boolean; error?: string } | void>;
}

function templateToInitialHtml(text: string): string {
  let inPurpleFooter = false;
  return text
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '<div><br></div>';
      const safe = line
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      if (/^THANK YOU FOR CONTACTING US/i.test(trimmed)) {
        inPurpleFooter = true;
        return `<div style="color: #4c1d95; font-weight: 700;">${safe}</div>`;
      }
      if (inPurpleFooter) {
        return `<div style="color: #4c1d95;">${safe}</div>`;
      }
      if (/^(Dear Passenger!?|Baggage Split Rules|Visa|Passport Information)$/i.test(trimmed)) {
        return `<div><strong>${safe}</strong></div>`;
      }
      return `<div>${safe}</div>`;
    })
    .join('');
}

const FONT_OPTIONS = [
  'Arial',
  'Helvetica',
  'Georgia',
  'Times New Roman',
  'Verdana',
  'Tahoma',
  'Courier New',
];

const QUICK_COLORS = ['#0f172a', '#1d4ed8', '#dc2626', '#16a34a', '#d97706', '#7c3aed'];

export function InlineEmailComposer({
  documentLabel,
  documentFilename,
  defaultTo,
  defaultSubject,
  sending,
  onBack,
  onSend,
}: InlineEmailComposerProps) {
  const [to, setTo] = useState(defaultTo || '');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [subject, setSubject] = useState(defaultSubject || '');
  const [includeDocumentPdf, setIncludeDocumentPdf] = useState(true);
  const [extraAttachments, setExtraAttachments] = useState<EmailExtraAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');
  const [selectedColor, setSelectedColor] = useState('#0f172a');
  const [selectedFont, setSelectedFont] = useState('Arial');
  const [fontSize, setFontSize] = useState(3);

  const editorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTo(defaultTo || '');
    setCc('');
    setBcc('');
    setSubject(defaultSubject || '');
    setIncludeDocumentPdf(true);
    setExtraAttachments([]);
    setError('');
    if (editorRef.current) {
      editorRef.current.innerHTML = templateToInitialHtml(PASSENGER_EMAIL_TEMPLATE);
    }
  }, [documentLabel, defaultTo, defaultSubject]);

  const execFormat = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
  };

  const addFiles = (files: FileList | null) => {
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
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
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

    const bodyHtml = editorRef.current?.innerHTML || '';
    const bodyText = editorRef.current?.innerText || PASSENGER_EMAIL_TEMPLATE;

    const res = await onSend({
      to: to.trim(),
      cc: cc.trim(),
      bcc: bcc.trim(),
      subject: subject.trim(),
      bodyText,
      bodyHtml,
      includeDocumentPdf,
      extraAttachments: extraAttachments.map(({ filename, contentBase64, contentType }) => ({
        filename,
        contentBase64,
        contentType,
      })),
    });

    if (res && !res.success) {
      setError(res.error || 'Failed to send email. Please check recipient and try again.');
    } else {
      onBack();
    }
  };

  return (
    <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col overflow-hidden">
      {/* Inline Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/60">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Invoice Summary</span>
          </button>
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
            <Mail className="w-4 h-4 text-sky-500" />
            <span>Email {documentLabel}</span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="p-4 space-y-3">
        {error && (
          <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs rounded-xl">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              CC
            </label>
            <input
              type="text"
              value={cc}
              onChange={(e) => setCc(e.target.value)}
              placeholder="Optional CC"
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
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
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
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
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
          />
        </div>

        {/* Rich Text Editor */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Message
          </label>
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
            {/* Formatting Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('bold');
                }}
                title="Bold"
                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('italic');
                }}
                title="Italic"
                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('underline');
                }}
                title="Underline"
                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>

              <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

              {/* Alignment */}
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('justifyLeft');
                }}
                title="Align Left"
                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('justifyCenter');
                }}
                title="Align Center"
                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('justifyRight');
                }}
                title="Align Right"
                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  execFormat('justifyFull');
                }}
                title="Justify"
                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <AlignJustify className="w-3.5 h-3.5" />
              </button>

              <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

              {/* Font Family */}
              <select
                value={selectedFont}
                onChange={(e) => {
                  const font = e.target.value;
                  setSelectedFont(font);
                  execFormat('fontName', font);
                }}
                title="Font Family"
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {FONT_OPTIONS.map((font) => (
                  <option key={font} value={font} style={{ fontFamily: font }}>
                    {font}
                  </option>
                ))}
              </select>

              {/* Font Size Decrease / Increase */}
              <div className="inline-flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    const next = Math.max(1, fontSize - 1);
                    setFontSize(next);
                    execFormat('fontSize', String(next));
                  }}
                  title="Decrease Font Size"
                  className="px-2 py-1 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  A-
                </button>
                <span className="px-1.5 text-[10px] font-mono text-slate-500 border-x border-slate-200 dark:border-slate-700">
                  {fontSize}
                </span>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    const next = Math.min(7, fontSize + 1);
                    setFontSize(next);
                    execFormat('fontSize', String(next));
                  }}
                  title="Increase Font Size"
                  className="px-2 py-1 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  A+
                </button>
              </div>

              <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

              {/* Text Color for selected words */}
              <div className="flex items-center gap-1">
                <label className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer text-[11px] font-semibold text-slate-600 dark:text-slate-300" title="Selected Text Color">
                  <span>A</span>
                  <input
                    type="color"
                    value={selectedColor}
                    onChange={(e) => {
                      setSelectedColor(e.target.value);
                      execFormat('foreColor', e.target.value);
                    }}
                    className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                  />
                </label>
                {QUICK_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSelectedColor(color);
                      execFormat('foreColor', color);
                    }}
                    title={`Color ${color}`}
                    className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 cursor-pointer"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            {/* Editable Area */}
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              className="min-h-[240px] max-h-[360px] overflow-y-auto p-3 text-xs text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none"
            />
          </div>
        </div>

        {/* Drag & Drop Attachments */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed p-3 transition ${
            isDragging
              ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40'
              : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
              <UploadCloud className="w-4 h-4 text-sky-500" />
              <span>Attachments (Drag & drop images, PDFs, or files here)</span>
            </div>
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition">
              <Paperclip className="w-3 h-3 text-sky-500" />
              <span>Browse Files</span>
              <input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt,image/*,application/pdf"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold text-sky-700 dark:text-sky-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDocumentPdf}
                onChange={(e) => setIncludeDocumentPdf(e.target.checked)}
                className="rounded border-sky-300 text-sky-500 focus:ring-sky-500"
              />
              <FileText className="w-3 h-3" />
              <span>{documentFilename}</span>
            </label>

            {extraAttachments.map((att, idx) => (
              <div
                key={`${att.filename}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200"
              >
                <Paperclip className="w-3 h-3 text-slate-400" />
                <span className="max-w-[180px] truncate font-medium">{att.filename}</span>
                <span className="text-[10px] text-slate-400">
                  ({Math.max(1, Math.round(att.size / 1024))} KB)
                </span>
                <button
                  type="button"
                  onClick={() => setExtraAttachments((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-slate-400 hover:text-rose-500 cursor-pointer"
                  title="Remove attachment"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onBack}
            disabled={sending}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            Back to Invoice Summary
          </button>
          <button
            type="submit"
            disabled={sending}
            className="px-5 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer disabled:opacity-50"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{sending ? 'Sending...' : 'Send Email'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
