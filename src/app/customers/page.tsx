'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { generateStatementPDF, generateInvoicePDF, generateQuotationPDF, generateCustomerDirectoryPDF } from '@/lib/pdf-generator';
import { exportToExcel } from '@/lib/excel-export';
import { createZipBlob, triggerBlobDownload } from '@/lib/zip-export';
import InlineCustomerSummary from '@/components/InlineCustomerSummary';
import {
  Plus,
  Users,
  Search,
  X,
  FileText,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  User,
  Building,
  Mail,
  Phone,
  MapPin,
  Receipt,
  Download,
  Send,
  Calendar,
  DollarSign,
  ArrowRight,
  ExternalLink,
  CreditCard,
  RefreshCw,
  Clock,
  Eye,
  FileSpreadsheet,
  Globe
} from 'lucide-react';

export default function CustomersPage() {
  const router = useRouter();
  const { selectedCompany, selectedFY } = useApp();

  const baseCurrency = selectedCompany?.defaultCurrency || 'SEK';

  const getCustomersUrl = (searchTerm: string = '') => {
    if (!selectedCompany?._id) return '';
    return `/api/customers?companyId=${selectedCompany._id}&search=${encodeURIComponent(searchTerm)}`;
  };

  const [customers, setCustomers] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached = getCachedData(`/api/customers?companyId=${selectedCompany._id}&search=`) ||
                     getCachedData(`/api/customers?companyId=${selectedCompany._id}`);
      return cached?.customers || (Array.isArray(cached) ? cached : []);
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return !hasCachedApiData(`/api/customers?companyId=${selectedCompany._id}&search=`) &&
             !hasCachedApiData(`/api/customers?companyId=${selectedCompany._id}`);
    }
    return true;
  });
  const [search, setSearch] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<any | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [pendingCustomerParam, setPendingCustomerParam] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('customer');
    }
    return null;
  });
  const [activeTab, setActiveTab] = useState<'overview' | 'transactions' | 'mails' | 'statements'>('overview');

  // Customer Summary: Transactions tab state
  const [txFilter, setTxFilter] = useState<'ALL' | 'INVOICE' | 'QUOTATION' | 'PAYMENT'>('ALL');
  const [selectedTx, setSelectedTx] = useState<any | null>(null);
  const [sendingTxEmail, setSendingTxEmail] = useState(false);
  const [customerInvoices, setCustomerInvoices] = useState<any[]>([]);
  const [customerQuotations, setCustomerQuotations] = useState<any[]>([]);
  const [customerPayments, setCustomerPayments] = useState<any[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(false);

  // Customer Summary: Statements tab state
  const [statementData, setStatementData] = useState<any>(null);
  const [loadingStatement, setLoadingStatement] = useState(false);
  const [statementStartDate, setStatementStartDate] = useState('');
  const [statementEndDate, setStatementEndDate] = useState('');

  // Customer Summary: Mails tab state
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [mailTemplate, setMailTemplate] = useState('CUSTOM');
  const [sendingMail, setSendingMail] = useState(false);
  const [mailLogs, setMailLogs] = useState<any[]>([]);

  // Create Customer Form State
  const [customerType, setCustomerType] = useState<'INDIVIDUAL' | 'BUSINESS'>('INDIVIDUAL');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [organizationNumber, setOrganizationNumber] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [country, setCountry] = useState('Sweden');
  const [preferredCurrency, setPreferredCurrency] = useState('SEK');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  const loadCustomers = async () => {
    const url = getCustomersUrl(search);
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setCustomers(res.data?.customers || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    setSelectedCustomer(null);
  }, [selectedCompany?._id]);

  useEffect(() => {
    const onNavReset = (e: any) => {
      if (!e?.detail || e.detail === '/customers') {
        setSelectedCustomer(null);
        setCreateModalOpen(false);
      }
    };
    window.addEventListener('sidebar-nav-reset', onNavReset);
    return () => window.removeEventListener('sidebar-nav-reset', onNavReset);
  }, []);

  useEffect(() => {
    loadCustomers();
    if (selectedCompany?.defaultCurrency) {
      setPreferredCurrency(selectedCompany.defaultCurrency);
    }
  }, [selectedCompany, search]);

  useEffect(() => {
    const param =
      pendingCustomerParam ||
      (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('customer') : null);
    if (!param || customers.length === 0) return;
    const raw = param.trim().toLowerCase();
    const match = customers.find(
      (c) =>
        String(c.customerId || '').toLowerCase() === raw ||
        String(c._id || '').toLowerCase() === raw ||
        String(c.displayName || '').toLowerCase() === raw ||
        String(c.fullName || '').toLowerCase() === raw
    );
    if (match) {
      setSelectedCustomer(match);
      setPendingCustomerParam(null);
    }
  }, [pendingCustomerParam, customers]);

  // Load customer transactions & statements when customer is selected
  useEffect(() => {
    if (!selectedCustomer || !selectedCompany?._id) return;

    // Load Transactions
    setLoadingTransactions(true);
    Promise.all([
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}&search=${selectedCustomer.customerId}`),
      fetchApi(`/api/quotations?companyId=${selectedCompany._id}&search=${selectedCustomer.customerId}`),
      fetchApi(`/api/payments?companyId=${selectedCompany._id}`)
    ]).then(([invRes, qRes, payRes]) => {
      if (invRes.success) {
        setCustomerInvoices(
          (invRes.data || []).filter(
            (i: any) => i.customerId === selectedCustomer.customerId || i.customerId === selectedCustomer._id
          )
        );
      }
      if (qRes.success) {
        setCustomerQuotations(
          (qRes.data || []).filter(
            (q: any) => q.customerId === selectedCustomer.customerId || q.customerId === selectedCustomer._id
          )
        );
      }
      if (payRes.success) {
        setCustomerPayments(
          (payRes.data || []).filter(
            (p: any) =>
              (p.entityId === selectedCustomer.customerId || p.entityId === selectedCustomer._id) &&
              p.entityType === 'CUSTOMER'
          )
        );
      }
      setLoadingTransactions(false);
    });

    // Load Statement
    loadCustomerStatement(selectedCustomer.customerId, statementStartDate, statementEndDate);
  }, [selectedCustomer, selectedCompany]);

  const loadCustomerStatement = async (custNumber: string, start?: string, end?: string) => {
    if (!selectedCompany?._id || !custNumber) return;
    setLoadingStatement(true);
    let url = `/api/customers/${custNumber}/statement?companyId=${selectedCompany._id}`;
    if (start) url += `&startDate=${start}`;
    if (end) url += `&endDate=${end}`;

    const res = await fetchApi(url);
    if (res.success) {
      setStatementData(res.data);
    }
    setLoadingStatement(false);
  };

  const handleApplyStatementDates = () => {
    if (selectedCustomer) {
      loadCustomerStatement(selectedCustomer.customerId, statementStartDate, statementEndDate);
    }
  };

  const handleDownloadStatementPDF = () => {
    if (!statementData || !selectedCompany || !selectedCustomer) return;
    const doc = generateStatementPDF(
      'CUSTOMER ACCOUNT STATEMENT',
      statementData.customer || selectedCustomer,
      selectedCompany,
      statementData.entries || [],
      statementData.closingBalance || 0
    );
    doc.save(`Statement_${selectedCustomer.customerId}.pdf`);
  };

  const handleExportStatementExcel = () => {
    if (!statementData?.entries || !selectedCustomer) return;
    const data = statementData.entries.map((e: any) => ({
      'Date': e.date,
      'Reference': e.reference,
      'Type': e.type,
      'Description': e.description,
      'Debit': e.debit,
      'Credit': e.credit,
      'Balance': e.balance,
    }));
    exportToExcel(`Statement_${selectedCustomer.customerId}`, 'Account Statement', data);
  };

  const handleTemplateChange = (tpl: string) => {
    setMailTemplate(tpl);
    const cName = selectedCustomer?.displayName || selectedCustomer?.fullName || 'Valued Customer';
    const compName = selectedCompany?.name || 'Season Travels';
    const recBCY = selectedCustomer?.receivablesBCY || 0;

    if (tpl === 'STATEMENT') {
      setMailSubject(`Account Statement - ${compName}`);
      setMailBody(
        `Dear ${cName},\n\nPlease find your updated account statement from ${compName}.\n\nTotal Outstanding Balance: ${baseCurrency} ${recBCY.toLocaleString()}.\n\nIf you have any questions regarding your statement or transactions, please feel free to reach out.\n\nWarm regards,\n${compName} Accounts Team`
      );
    } else if (tpl === 'REMINDER') {
      setMailSubject(`Payment Due Reminder - ${compName}`);
      setMailBody(
        `Dear ${cName},\n\nThis is a friendly reminder that you have an outstanding balance of ${baseCurrency} ${recBCY.toLocaleString()} on your account with ${compName}.\n\nKindly arrange the payment at your earliest convenience.\n\nThank you for choosing ${compName}!\n\nBest regards,\n${compName} Billing`
      );
    } else if (tpl === 'WELCOME') {
      setMailSubject(`Welcome to ${compName}!`);
      setMailBody(
        `Dear ${cName},\n\nWelcome to ${compName}! Your customer account (${selectedCustomer?.customerId}) has been successfully set up.\n\nWe look forward to serving your travel, flight, and booking requirements with exceptional care.\n\nSincerely,\n${compName} Team`
      );
    } else {
      setMailSubject('');
      setMailBody('');
    }
  };

  const handleSendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer?.email) {
      showNotification('Customer does not have an email address configured.', 'error');
      return;
    }
    if (!mailSubject.trim() || !mailBody.trim()) {
      showNotification('Subject and message content cannot be empty.', 'error');
      return;
    }

    setSendingMail(true);
    try {
      const res = await fetchApi('/api/email/send', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompany?._id,
          toEmail: selectedCustomer.email,
          subject: mailSubject,
          htmlContent: `<div style="font-family: sans-serif; white-space: pre-wrap; line-height: 1.6;">${mailBody}</div>`,
        }),
      });

      if (res.success) {
        showNotification(`âœ“ Email sent successfully to ${selectedCustomer.email}!`, 'success');
        setMailLogs((prev) => [
          {
            id: Date.now(),
            to: selectedCustomer.email,
            subject: mailSubject,
            body: mailBody,
            date: new Date().toLocaleString(),
            status: 'Delivered',
          },
          ...prev,
        ]);
        setMailSubject('');
        setMailBody('');
        setMailTemplate('CUSTOM');
      } else {
        showNotification(res.error || 'Failed to dispatch email', 'error');
      }
    } catch (err: any) {
      showNotification(err.message || 'Error sending email', 'error');
    } finally {
      setSendingMail(false);
    }
  };

  const handleSendTxToCustomer = async (tx: any) => {
    if (!selectedCustomer?.email) {
      showNotification('Customer does not have an email address configured.', 'error');
      return;
    }
    setSendingTxEmail(true);
    try {
      const compName = selectedCompany?.name || 'Season Travels';
      const cName = selectedCustomer.displayName || selectedCustomer.fullName || 'Customer';
      const docLabel = tx.type === 'INVOICE' ? 'Invoice' : tx.type === 'QUOTATION' ? 'Quotation' : 'Payment Receipt';
      const raw = tx.raw || {};
      const itemsHtml = Array.isArray(raw.items) && raw.items.length > 0
        ? `<table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:13px;">
            <thead><tr style="background:#f1f5f9;text-align:left;"><th style="padding:8px;">Item</th><th style="padding:8px;">Qty</th><th style="padding:8px;text-align:right;">Amount</th></tr></thead>
            <tbody>${raw.items.map((it: any) => `<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:8px;">${it.airlineName || it.route || it.description || 'Item'}</td><td style="padding:8px;">${it.quantity || 1}</td><td style="padding:8px;text-align:right;">${tx.currency} ${Number(it.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td></tr>`).join('')}</tbody>
          </table>`
        : '';

      const htmlContent = `
        <div style="font-family:sans-serif;max-width:600px;color:#0f172a;line-height:1.6;">
          <p>Dear ${cName},</p>
          <p>Please find your <strong>${docLabel} ${tx.reference}</strong> details from ${compName}:</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin:12px 0;">
            <div><strong>Reference:</strong> ${tx.reference}</div>
            <div><strong>Date:</strong> ${tx.date}</div>
            <div><strong>Amount:</strong> ${tx.currency} ${Number(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
            <div><strong>Status:</strong> ${tx.status}</div>
          </div>
          ${itemsHtml}
          <p style="margin-top:16px;">Best regards,<br/><strong>${compName}</strong></p>
        </div>
      `;

      const res = await fetchApi('/api/email/send', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompany?._id,
          toEmail: selectedCustomer.email,
          subject: `${docLabel} ${tx.reference} - ${compName}`,
          htmlContent,
        }),
      });
      if (res.success) {
        showNotification(`âœ“ ${docLabel} ${tx.reference} sent to ${selectedCustomer.email}!`, 'success');
      } else {
        showNotification(res.error || 'Failed to send email.', 'error');
      }
    } catch {
      showNotification('Network error while sending email.', 'error');
    } finally {
      setSendingTxEmail(false);
    }
  };

  const handleDeleteCustomer = async (customer: any) => {
    if (!customer?._id) return;
    if (!confirm(`Are you sure you want to remove customer ${customer.displayName || customer.fullName}?`)) return;
    setDeleting(true);
    try {
      const res = await fetchApi(`/api/customers?id=${customer._id}`, {
        method: 'DELETE',
      });

      if (res.success) {
        showNotification(`âœ“ Customer "${customer.displayName || customer.fullName || customer.customerId}" removed successfully`, 'success');
        setSelectedCustomer(null);
        await loadCustomers();
      } else {
        showNotification(res.error || 'Failed to remove customer', 'error');
      }
    } catch (err: any) {
      showNotification(err.message || 'Failed to remove customer', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const openCreateCustomerModal = () => {
    setEditingCustomer(null);
    setCustomerType('INDIVIDUAL');
    setFirstName('');
    setLastName('');
    setDisplayName('');
    setCompanyName('');
    setOrganizationNumber('');
    setEmail('');
    setMobile('');
    setAddress('');
    setCountry('Sweden');
    setDateOfBirth('');
    if (selectedCompany?.defaultCurrency) setPreferredCurrency(selectedCompany.defaultCurrency);
    setError('');
    setCreateModalOpen(true);
  };

  const openEditCustomerModal = (cust: any) => {
    setEditingCustomer(cust);
    setCustomerType(cust.customerType === 'BUSINESS' ? 'BUSINESS' : 'INDIVIDUAL');
    setFirstName(cust.firstName || '');
    setLastName(cust.lastName || '');
    setDisplayName(cust.displayName || cust.fullName || '');
    setCompanyName(cust.companyName || '');
    setOrganizationNumber(cust.organizationNumber || '');
    setEmail(cust.email || '');
    setMobile(cust.mobile || '');
    setAddress(cust.address || '');
    setCountry(cust.country || 'Sweden');
    setDateOfBirth(cust.dateOfBirth || '');
    setPreferredCurrency(cust.preferredCurrency || selectedCompany?.defaultCurrency || 'SEK');
    setError('');
    setCreateModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCompany?._id) return;

    if (customerType === 'INDIVIDUAL' && (!firstName.trim() || !lastName.trim())) {
      setError('Both First Name and Last Name are required for a customer.');
      return;
    }

    const resolvedDisplayName =
      displayName.trim() ||
      (customerType === 'BUSINESS'
        ? companyName.trim()
        : [firstName.trim(), lastName.trim()].filter(Boolean).join(' ')) ||
      'New Customer';

    setSaving(true);
    const res = await fetchApi('/api/customers', {
      method: editingCustomer ? 'PUT' : 'POST',
      body: JSON.stringify({
        ...(editingCustomer ? { id: editingCustomer._id } : { companyId: selectedCompany._id }),
        customerType,
        firstName: customerType === 'BUSINESS' ? '' : firstName,
        lastName: customerType === 'BUSINESS' ? '' : lastName,
        displayName: resolvedDisplayName,
        fullName: resolvedDisplayName,
        companyName,
        organizationNumber,
        email,
        mobile,
        address,
        country,
        preferredCurrency,
        dateOfBirth,
      }),
    });

    if (res.success) {
      setCreateModalOpen(false);
      if (editingCustomer && res.data) {
        setSelectedCustomer(res.data);
        setCustomers((prev) => prev.map((c) => (c._id === res.data._id ? res.data : c)));
        showNotification('âœ“ Customer updated successfully!', 'success');
      } else {
        showNotification('âœ“ Customer created successfully!', 'success');
        loadCustomers();
      }
      setEditingCustomer(null);
    } else {
      setError(res.error || `Failed to ${editingCustomer ? 'update' : 'create'} customer`);
    }
    setSaving(false);
  };

  // Compile transactions for Transactions tab
  const allTransactions: any[] = [];
  customerInvoices.forEach((inv) => {
    allTransactions.push({
      id: inv._id,
      date: inv.invoiceDate,
      type: 'INVOICE',
      reference: inv.invoiceNumber,
      description: `Flight Booking & Travel Sales`,
      amount: inv.totalAmount,
      paid: inv.paidAmount,
      balance: inv.outstandingAmount,
      currency: inv.currency,
      status: inv.paymentStatus,
      raw: inv,
    });
  });
  customerQuotations.forEach((q) => {
    allTransactions.push({
      id: q._id,
      date: q.quotationDate,
      type: 'QUOTATION',
      reference: q.quotationNumber,
      description: q.subject || 'Ticket Quotation',
      amount: q.totalAmount,
      paid: 0,
      balance: q.totalAmount,
      currency: q.currency,
      status: q.status,
      raw: q,
    });
  });
  customerPayments.forEach((pay) => {
    allTransactions.push({
      id: pay._id,
      date: pay.paymentDate,
      type: 'PAYMENT',
      reference: pay.paymentNumber,
      description: `Payment Received (${pay.paymentMethod}) - Ref: ${pay.referenceNumber || 'N/A'}`,
      amount: pay.amount,
      paid: pay.amount,
      balance: 0,
      currency: pay.currency,
      status: 'COMPLETED',
      raw: pay,
    });
  });

  allTransactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const filteredTransactions = allTransactions.filter((tx) => {
    if (txFilter === 'ALL') return true;
    return tx.type === txFilter;
  });

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
          {notification && (
            <div
              className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center space-x-2.5 px-5 py-3 rounded-2xl shadow-xl text-xs font-semibold backdrop-blur transition-all duration-300 animate-in fade-in slide-in-from-top-4 ${
                notification.type === 'success'
                  ? 'bg-emerald-600/95 text-white shadow-emerald-500/20'
                  : 'bg-rose-600/95 text-white shadow-rose-500/20'
              }`}
            >
              {notification.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-200" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-200" />
              )}
              <span>{notification.message}</span>
              <button
                onClick={() => setNotification(null)}
                className="ml-2 hover:opacity-75 text-white/80"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Users className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Customer Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Client directory, contact details, and account statements for {selectedCompany?.name}
              </p>
            </div>

            <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto shrink-0">
              {!selectedCustomer && selectedCustomerIds.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={async () => {
                      const selected = customers.filter((c) => selectedCustomerIds.includes(c._id));
                      if (selected.length === 0 || !selectedCompany) return;
                      setBulkBusy(true);
                      try {
                        generateCustomerDirectoryPDF(selected, selectedCompany);
                      } finally {
                        setBulkBusy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>{bulkBusy ? 'Preparing...' : `Download PDF (${selectedCustomerIds.length})`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={async () => {
                      const selected = customers.filter((c) => selectedCustomerIds.includes(c._id));
                      if (selected.length === 0 || !selectedCompany) return;
                      setBulkBusy(true);
                      try {
                        const entries: { name: string; data: Uint8Array }[] = [];
                        for (const c of selected) {
                          const doc = generateStatementPDF('CUSTOMER ACCOUNT STATEMENT', c, selectedCompany, [], c.receivablesBCY || 0);
                          const cid = String(c.customerId || c._id).replace(/^CUST-[A-Z0-9]+-/i, 'CUSID');
                          entries.push({
                            name: `${cid}_${(c.displayName || c.fullName || 'Customer').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
                            data: new Uint8Array(doc.output('arraybuffer')),
                          });
                        }
                        const zipBlob = createZipBlob(entries);
                        triggerBlobDownload(zipBlob, `Customers-${new Date().toISOString().split('T')[0]}.zip`);
                      } finally {
                        setBulkBusy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>{bulkBusy ? 'Preparing...' : `Download ZIP (${selectedCustomerIds.length})`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={async () => {
                      if (!confirm(`Delete ${selectedCustomerIds.length} selected customer(s)?`)) return;
                      setBulkBusy(true);
                      try {
                        for (const id of selectedCustomerIds) {
                          await fetchApi(`/api/customers?id=${id}`, { method: 'DELETE' });
                        }
                        setSelectedCustomerIds([]);
                        await loadCustomers();
                        showNotification(`✓ Deleted ${selectedCustomerIds.length} customer(s)`, 'success');
                      } finally {
                        setBulkBusy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete ({selectedCustomerIds.length})</span>
                  </button>
                </>
              )}
              <button
                onClick={openCreateCustomerModal}
                className="px-2.5 py-1.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-[11px] rounded-lg flex items-center space-x-1 shadow-sm shadow-sky-500/20 transition cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Customer</span>
              </button>
            </div>
          </div>

          <div className="glass-panel p-4 rounded-xl flex items-center space-x-4">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search Customer Name, Company, Customer ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-sky-500 shadow-sm"
              />
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
            </div>
          </div>

          {/* Inline Create / Edit Customer Form, Customer Summary, or Customer Table */}
          {!createModalOpen && selectedCustomer && (
            <InlineCustomerSummary
              companyId={selectedCompany?._id || ''}
              customerId={selectedCustomer.customerId}
              customerName={selectedCustomer.displayName || selectedCustomer.fullName || 'Customer'}
              customerEmail={selectedCustomer.email}
              customerPhone={selectedCustomer.mobile || selectedCustomer.altPhone}
              currency={selectedCustomer.preferredCurrency || baseCurrency}
              customerRecord={selectedCustomer}
              backLabel="Back to Customers"
              onBack={() => setSelectedCustomer(null)}
              onCustomerUpdated={(updated) => {
                setSelectedCustomer(updated);
                setCustomers((prev) =>
                  prev.map((c) => (c._id === updated._id ? { ...c, ...updated } : c))
                );
              }}
            />
          )}
          {!createModalOpen && !selectedCustomer && (
          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4 w-10">
                    <input
                      type="checkbox"
                      checked={customers.length > 0 && customers.every((c) => selectedCustomerIds.includes(c._id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedCustomerIds(customers.map((c) => c._id));
                        } else {
                          setSelectedCustomerIds([]);
                        }
                      }}
                      className="rounded border-slate-300 dark:border-slate-700 text-sky-600 focus:ring-sky-500 cursor-pointer"
                    />
                  </th>
                  <th className="p-4">Name</th>
                  <th className="p-4">Company Name</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">Phone</th>
                  <th className="p-4 text-right">Receivables ({baseCurrency})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">Loading customers...</td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400 italic">No customers found.</td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr
                      key={c._id}
                      onClick={() => {
                        setSelectedCustomer(c);
                        setActiveTab('overview');
                      }}
                      className="hover:bg-sky-50/70 dark:hover:bg-slate-800/60 transition cursor-pointer group"
                      title="Click to view customer summary"
                    >
                      <td className="p-4" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedCustomerIds.includes(c._id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedCustomerIds((prev) => [...prev, c._id]);
                            } else {
                              setSelectedCustomerIds((prev) => prev.filter((id) => id !== c._id));
                            }
                          }}
                          className="rounded border-slate-300 dark:border-slate-700 text-sky-600 focus:ring-sky-500 cursor-pointer"
                        />
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-xs text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors flex items-center space-x-1.5">
                          <span>{c.displayName || c.fullName}</span>
                          <Eye className="w-3 h-3 opacity-0 group-hover:opacity-60 transition-opacity" />
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {String(c.customerId || '').replace(/^CUST-[A-Z0-9]+-/i, 'CUSID').replace(/^CUSID-/i, 'CUSID')}
                        </div>
                      </td>
                      <td className="p-4 text-slate-600 dark:text-slate-300">
                        {c.companyName || '-'}
                      </td>
                      <td className="p-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {c.email || '-'}
                      </td>
                      <td className="p-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {c.mobile || c.altPhone || '-'}
                      </td>
                      <td className="p-4 text-right font-mono font-bold">
                        <span className={(c.receivablesBCY || 0) > 0 ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-slate-500 dark:text-slate-400'}>
                          {baseCurrency} {(c.receivablesBCY || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}

          {/* Inline Create / Edit Customer Form */}
          {createModalOpen && (
            <div className="glass-card rounded-2xl p-6 space-y-4">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                  <User className="w-5 h-5 text-sky-500" />
                  <span>{editingCustomer ? 'Edit Customer Details' : 'Create New Customer'}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer flex items-center space-x-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Back to Customers</span>
                </button>
              </div>

                {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleCreate} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Customer Type *
                    </label>
                    <div className="flex items-center space-x-4">
                      <label className="flex items-center space-x-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="radio"
                          name="custPageType"
                          value="INDIVIDUAL"
                          checked={customerType === 'INDIVIDUAL'}
                          onChange={() => setCustomerType('INDIVIDUAL')}
                          className="text-sky-500 focus:ring-sky-500"
                        />
                        <span>Individual</span>
                      </label>
                      <label className="flex items-center space-x-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="radio"
                          name="custPageType"
                          value="BUSINESS"
                          checked={customerType === 'BUSINESS'}
                          onChange={() => setCustomerType('BUSINESS')}
                          className="text-sky-500 focus:ring-sky-500"
                        />
                        <span>Business</span>
                      </label>
                    </div>
                  </div>

                  {customerType === 'INDIVIDUAL' ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">First Name *</label>
                        <input
                          type="text"
                          required
                          placeholder="Lars"
                          value={firstName}
                          onChange={(e) => {
                            setFirstName(e.target.value);
                            if (!displayName || displayName === [firstName, lastName].filter(Boolean).join(' ')) {
                              setDisplayName([e.target.value, lastName].filter(Boolean).join(' '));
                            }
                          }}
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Last Name</label>
                        <input
                          type="text"
                          placeholder="Svensson"
                          value={lastName}
                          onChange={(e) => {
                            setLastName(e.target.value);
                            if (!displayName || displayName === [firstName, lastName].filter(Boolean).join(' ')) {
                              setDisplayName([firstName, e.target.value].filter(Boolean).join(' '));
                            }
                          }}
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Company Name *</label>
                        <input
                          type="text"
                          required
                          placeholder="Nordic Travel Group AB"
                          value={companyName}
                          onChange={(e) => {
                            setCompanyName(e.target.value);
                            if (!displayName || displayName === companyName) {
                              setDisplayName(e.target.value);
                            }
                          }}
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Organization Number</label>
                        <input
                          type="text"
                          placeholder="e.g. 556123-4567"
                          value={organizationNumber}
                          onChange={(e) => setOrganizationNumber(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono text-slate-800 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Display Name *</label>
                    <input
                      type="text"
                      required
                      placeholder={customerType === 'BUSINESS' ? 'Nordic Travel Group AB' : 'Lars Svensson'}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Email</label>
                      <input
                        type="email"
                        placeholder="client@nordic.se"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Phone / Mobile</label>
                      <input
                        type="text"
                        placeholder="+46 70 123 4567"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Address</label>
                      <input
                        type="text"
                        placeholder="Sveavägen 44, Stockholm"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Preferred Currency</label>
                      <select
                        value={preferredCurrency}
                        onChange={(e) => setPreferredCurrency(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                      >
                        <option value="SEK">SEK (Swedish Krona)</option>
                        <option value="EUR">EUR (Euro)</option>
                        <option value="USD">USD (US Dollar)</option>
                        <option value="GBP">GBP (British Pound)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Birthday Date</label>
                      <input
                        type="date"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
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
                      {saving ? 'Saving...' : editingCustomer ? 'Update Customer' : 'Create Customer'}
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
