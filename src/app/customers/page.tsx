'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { generateStatementPDF, generateInvoicePDF, generateQuotationPDF } from '@/lib/pdf-generator';
import { exportToExcel } from '@/lib/excel-export';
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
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
        showNotification(`✓ Email sent successfully to ${selectedCustomer.email}!`, 'success');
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
        showNotification(`✓ ${docLabel} ${tx.reference} sent to ${selectedCustomer.email}!`, 'success');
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
        showNotification(`✓ Customer "${customer.displayName || customer.fullName || customer.customerId}" removed successfully`, 'success');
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
    setPreferredCurrency(cust.preferredCurrency || selectedCompany?.defaultCurrency || 'SEK');
    setError('');
    setCreateModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCompany?._id) return;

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
      }),
    });

    if (res.success) {
      setCreateModalOpen(false);
      if (editingCustomer && res.data) {
        setSelectedCustomer(res.data);
        setCustomers((prev) => prev.map((c) => (c._id === res.data._id ? res.data : c)));
        showNotification('✓ Customer updated successfully!', 'success');
      } else {
        showNotification('✓ Customer created successfully!', 'success');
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

        <main className="p-8 space-y-6 flex-1 overflow-y-auto">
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

          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Users className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Customer Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Client directory, contact details, and account statements for {selectedCompany?.name}
              </p>
            </div>

            <button
              onClick={openCreateCustomerModal}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Customer</span>
            </button>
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

          {/* Customer Table: Name, Company Name, Email, Phone, Receivables (BCY) */}
          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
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
                    <td colSpan={5} className="p-8 text-center text-slate-400">Loading customers...</td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-400 italic">No customers found.</td>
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
                      <td className="p-4">
                        <div className="font-semibold text-xs text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors flex items-center space-x-1.5">
                          <span>{c.displayName || c.fullName}</span>
                          <Eye className="w-3 h-3 opacity-0 group-hover:opacity-60 transition-opacity" />
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {c.customerId}
                        </div>
                      </td>
                      <td className="p-4 text-slate-600 dark:text-slate-300">
                        {c.companyName || '—'}
                      </td>
                      <td className="p-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {c.email || '—'}
                      </td>
                      <td className="p-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {c.mobile || c.altPhone || '—'}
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

          {/* Customer Summary Slide-Over / Modal */}
          {selectedCustomer && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 z-50 animate-in fade-in">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl h-[85vh] min-h-[580px] max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
                {/* Modal Header */}
                <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex justify-between items-start bg-slate-50/50 dark:bg-slate-950/40 shrink-0">
                  <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-600 dark:text-sky-400 font-bold text-lg">
                      {(selectedCustomer.displayName || selectedCustomer.fullName || 'C').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center space-x-2.5">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                          {selectedCustomer.displayName || selectedCustomer.fullName}
                        </h2>
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800">
                          {selectedCustomer.customerId}
                        </span>
                      </div>
                      <div className="flex items-center space-x-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {selectedCustomer.companyName && (
                          <span className="flex items-center space-x-1">
                            <Building className="w-3.5 h-3.5" />
                            <span>{selectedCustomer.companyName}</span>
                          </span>
                        )}
                        {selectedCustomer.email && (
                          <span className="flex items-center space-x-1 font-mono text-[11px]">
                            <Mail className="w-3.5 h-3.5" />
                            <span>{selectedCustomer.email}</span>
                          </span>
                        )}
                        {selectedCustomer.mobile && (
                          <span className="flex items-center space-x-1 font-mono text-[11px]">
                            <Phone className="w-3.5 h-3.5" />
                            <span>{selectedCustomer.mobile}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => openEditCustomerModal(selectedCustomer)}
                      className="px-3 py-1.5 text-xs font-semibold bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800 rounded-xl transition cursor-pointer"
                    >
                      Edit Details
                    </button>
                    <button
                      onClick={() => setSelectedCustomer(null)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Navigation Tabs: Overview, Transactions, Mails, Statements */}
                <div className="flex items-center space-x-1 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                  <button
                    onClick={() => setActiveTab('overview')}
                    className={`py-3.5 px-4 text-xs font-bold transition flex items-center space-x-2 border-b-2 cursor-pointer ${
                      activeTab === 'overview'
                        ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <User className="w-4 h-4" />
                    <span>Overview</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('transactions')}
                    className={`py-3.5 px-4 text-xs font-bold transition flex items-center space-x-2 border-b-2 cursor-pointer ${
                      activeTab === 'transactions'
                        ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Receipt className="w-4 h-4" />
                    <span>Transactions</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {allTransactions.length}
                    </span>
                  </button>

                  <button
                    onClick={() => setActiveTab('mails')}
                    className={`py-3.5 px-4 text-xs font-bold transition flex items-center space-x-2 border-b-2 cursor-pointer ${
                      activeTab === 'mails'
                        ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Mail className="w-4 h-4" />
                    <span>Mails</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('statements')}
                    className={`py-3.5 px-4 text-xs font-bold transition flex items-center space-x-2 border-b-2 cursor-pointer ${
                      activeTab === 'statements'
                        ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>Statements</span>
                  </button>
                </div>

                {/* Tab Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  {/* TAB 1: OVERVIEW */}
                  {activeTab === 'overview' && (
                    <div className="space-y-6 animate-in fade-in">
                      {/* Financial KPI Cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                        <div className="glass-card p-4 rounded-2xl space-y-1 border-l-4 border-l-amber-500">
                          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            Receivables (BCY)
                          </div>
                          <div className="text-lg font-extrabold font-mono text-amber-600 dark:text-amber-400">
                            {baseCurrency} {(selectedCustomer.receivablesBCY || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                          <div className="text-[10px] text-slate-400">Unpaid balance</div>
                        </div>

                        <div className="glass-card p-4 rounded-2xl space-y-1 border-l-4 border-l-sky-500">
                          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            Total Invoiced
                          </div>
                          <div className="text-lg font-extrabold font-mono text-sky-600 dark:text-sky-400">
                            {baseCurrency} {customerInvoices.reduce((sum, i) => sum + (Number(i.baseTotalAmount) || Number(i.totalAmount) || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                          <div className="text-[10px] text-slate-400">{customerInvoices.length} Invoices issued</div>
                        </div>

                        <div className="glass-card p-4 rounded-2xl space-y-1 border-l-4 border-l-emerald-500">
                          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            Total Paid
                          </div>
                          <div className="text-lg font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                            {baseCurrency} {customerInvoices.reduce((sum, i) => sum + (Number(i.basePaidAmount) || Number(i.paidAmount) || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                          <div className="text-[10px] text-slate-400">Received payments</div>
                        </div>

                        <div className="glass-card p-4 rounded-2xl space-y-1 border-l-4 border-l-purple-500">
                          <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                            Currency
                          </div>
                          <div className="text-lg font-extrabold font-mono text-purple-600 dark:text-purple-400">
                            {selectedCustomer.preferredCurrency || baseCurrency}
                          </div>
                          <div className="text-[10px] text-slate-400">Preferred currency</div>
                        </div>
                      </div>

                      {/* Customer Details Information Grid */}
                      <div className="glass-card p-5 rounded-2xl space-y-4">
                        <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center space-x-2">
                          <User className="w-4 h-4 text-sky-500" />
                          <span>Customer & Contact Information</span>
                        </h3>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                          <div className="space-y-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Full Name</span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">{selectedCustomer.displayName || selectedCustomer.fullName}</span>
                          </div>

                          <div className="space-y-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Company Name</span>
                            <span className="font-semibold text-slate-900 dark:text-slate-100">{selectedCustomer.companyName || 'N/A (Individual)'}</span>
                          </div>

                          <div className="space-y-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Email Address</span>
                            <span className="font-mono text-sky-600 dark:text-sky-400">{selectedCustomer.email || '—'}</span>
                          </div>

                          <div className="space-y-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Mobile / Phone</span>
                            <span className="font-mono text-slate-800 dark:text-slate-200">{selectedCustomer.mobile || selectedCustomer.altPhone || '—'}</span>
                          </div>

                          <div className="space-y-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Address</span>
                            <span className="text-slate-700 dark:text-slate-300">{selectedCustomer.address || '—'}</span>
                          </div>

                          <div className="space-y-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                            <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">Country</span>
                            <span className="text-slate-700 dark:text-slate-300">{selectedCustomer.country || 'Sweden'}</span>
                          </div>
                        </div>
                      </div>

                      {/* Danger Zone */}
                      <div className="flex justify-end pt-2">
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomer(selectedCustomer)}
                          disabled={deleting}
                          className="px-3.5 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl text-xs font-semibold transition flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{deleting ? 'Removing...' : 'Delete Customer'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: TRANSACTIONS */}
                  {activeTab === 'transactions' && (
                    <div className="space-y-4 animate-in fade-in">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center space-x-2">
                          {(['ALL', 'INVOICE', 'QUOTATION', 'PAYMENT'] as const).map((filter) => (
                            <button
                              key={filter}
                              onClick={() => setTxFilter(filter)}
                              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition cursor-pointer ${
                                txFilter === filter
                                  ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/20'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                              }`}
                            >
                              {filter === 'ALL' ? 'All Transactions' : `${filter.charAt(0) + filter.slice(1).toLowerCase()}s`}
                            </button>
                          ))}
                        </div>

                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Showing {filteredTransactions.length} records
                        </div>
                      </div>

                      <div className="glass-card rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                          <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                            <tr>
                              <th className="p-3.5">Date</th>
                              <th className="p-3.5">Type</th>
                              <th className="p-3.5">Reference #</th>
                              <th className="p-3.5">Description</th>
                              <th className="p-3.5 text-right">Amount</th>
                              <th className="p-3.5 text-center">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                            {loadingTransactions ? (
                              <tr>
                                <td colSpan={6} className="p-8 text-center text-slate-400">Loading transactions...</td>
                              </tr>
                            ) : filteredTransactions.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="p-8 text-center text-slate-400 italic">No transactions found for this customer.</td>
                              </tr>
                            ) : (
                              filteredTransactions.map((tx) => (
                                <tr
                                  key={`${tx.type}-${tx.id}`}
                                  onClick={() => setSelectedTx(tx)}
                                  className={`hover:bg-sky-50/50 dark:hover:bg-slate-800/60 transition cursor-pointer ${
                                    selectedTx?.id === tx.id && selectedTx?.type === tx.type
                                      ? 'bg-sky-50 dark:bg-sky-950/30'
                                      : ''
                                  }`}
                                >
                                  <td className="p-3.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">{tx.date}</td>
                                  <td className="p-3.5">
                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                      tx.type === 'INVOICE'
                                        ? 'bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800'
                                        : tx.type === 'QUOTATION'
                                        ? 'bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800'
                                        : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                                    }`}>
                                      {tx.type}
                                    </span>
                                  </td>
                                  <td className="p-3.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                                    {tx.type === 'QUOTATION' ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedCustomer(null);
                                          router.push(`/sales/quotations/new?id=${tx.id}`);
                                        }}
                                        className="text-sky-600 dark:text-sky-400 hover:underline flex items-center space-x-1"
                                      >
                                        <span>{tx.reference}</span>
                                        <ExternalLink className="w-3 h-3" />
                                      </button>
                                    ) : (
                                      <span>{tx.reference}</span>
                                    )}
                                  </td>
                                  <td className="p-3.5 text-slate-600 dark:text-slate-300 max-w-xs truncate">{tx.description}</td>
                                  <td className="p-3.5 text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                    {tx.currency} {Number(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="p-3.5 text-center">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      tx.status === 'PAID' || tx.status === 'COMPLETED' || tx.status === 'INVOICED'
                                        ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                                        : tx.status === 'PARTIALLY_PAID' || tx.status === 'SENT'
                                        ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                    }`}>
                                      {tx.status}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>

                      {/* Selected Transaction Detail Preview (Quotation / Invoice / Payment) */}
                      {selectedTx && (
                        <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                            <div className="flex items-center space-x-2.5">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                selectedTx.type === 'INVOICE'
                                  ? 'bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800'
                                  : selectedTx.type === 'QUOTATION'
                                  ? 'bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800'
                                  : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                              }`}>
                                {selectedTx.type}
                              </span>
                              <h4 className="font-mono font-black text-base text-slate-900 dark:text-white">
                                {selectedTx.reference}
                              </h4>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                {selectedTx.status}
                              </span>
                            </div>

                            <div className="flex items-center space-x-2">
                              {selectedCustomer?.email && (
                                <button
                                  type="button"
                                  disabled={sendingTxEmail}
                                  onClick={() => handleSendTxToCustomer(selectedTx)}
                                  className="px-3 py-1.5 bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  <span>{sendingTxEmail ? 'Sending...' : 'Send to Customer'}</span>
                                </button>
                              )}
                              {(selectedTx.type === 'INVOICE' || selectedTx.type === 'QUOTATION') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (selectedTx.type === 'INVOICE') {
                                      generateInvoicePDF(selectedTx.raw, selectedCompany, selectedCustomer);
                                    } else {
                                      generateQuotationPDF(selectedTx.raw, selectedCompany, selectedCustomer);
                                    }
                                  }}
                                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5 text-sky-500" />
                                  <span>PDF</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedTx(null)}
                                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 dark:bg-slate-900 p-3 rounded-xl">
                            <div>
                              <span className="text-[10px] text-slate-400 block">Date</span>
                              <span className="font-semibold">{selectedTx.date}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">Total Amount</span>
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {selectedTx.currency} {Number(selectedTx.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">Paid</span>
                              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                {selectedTx.currency} {Number(selectedTx.paid || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">Balance</span>
                              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                                {selectedTx.currency} {Number(selectedTx.balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          </div>

                          {Array.isArray(selectedTx.raw?.items) && selectedTx.raw.items.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Item Details
                              </div>
                              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                                {selectedTx.raw.items.map((it: any, i: number) => (
                                  <div key={i} className="p-3 flex justify-between items-start gap-3 text-xs bg-white dark:bg-slate-950">
                                    <div className="space-y-0.5">
                                      <div className="font-bold text-slate-900 dark:text-slate-100">
                                        {it.airlineName || it.route || `Item #${i + 1}`}
                                      </div>
                                      {it.description && (
                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-pre-line font-mono">
                                          {it.description}
                                        </div>
                                      )}
                                    </div>
                                    <div className="text-right font-mono shrink-0">
                                      <div className="font-bold text-slate-900 dark:text-slate-100">
                                        {selectedTx.currency} {Number(it.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        Qty: {it.quantity || 1}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {selectedTx.type === 'PAYMENT' && (
                            <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-3 rounded-xl">
                              {selectedTx.description}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: MAILS */}
                  {activeTab === 'mails' && (
                    <div className="space-y-6 animate-in fade-in">
                      {/* Email Composer */}
                      <div className="glass-card p-5 rounded-2xl space-y-4 border border-slate-200 dark:border-slate-800">
                        <div className="flex justify-between items-center">
                          <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center space-x-2">
                            <Send className="w-4 h-4 text-sky-500" />
                            <span>Compose Email to Customer</span>
                          </h3>
                          <div className="flex items-center space-x-2">
                            <span className="text-[11px] text-slate-400">Template:</span>
                            <select
                              value={mailTemplate}
                              onChange={(e) => handleTemplateChange(e.target.value)}
                              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300"
                            >
                              <option value="CUSTOM">Custom Message</option>
                              <option value="STATEMENT">Account Statement Notice</option>
                              <option value="REMINDER">Payment Due Reminder</option>
                              <option value="WELCOME">Welcome Greeting</option>
                            </select>
                          </div>
                        </div>

                        <form onSubmit={handleSendMail} className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">To Email</label>
                              <input
                                type="email"
                                required
                                value={selectedCustomer.email || ''}
                                readOnly
                                className="w-full bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-600 dark:text-slate-400 font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Subject *</label>
                              <input
                                type="text"
                                required
                                placeholder="Subject of the email"
                                value={mailSubject}
                                onChange={(e) => setMailSubject(e.target.value)}
                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Message Body *</label>
                            <textarea
                              rows={5}
                              required
                              placeholder="Type your message to the customer here..."
                              value={mailBody}
                              onChange={(e) => setMailBody(e.target.value)}
                              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs text-slate-800 dark:text-slate-100 resize-none font-sans"
                            />
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={sendingMail || !selectedCustomer.email}
                              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 flex items-center space-x-2 transition disabled:opacity-50 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{sendingMail ? 'Sending Email...' : 'Send Email'}</span>
                            </button>
                          </div>
                        </form>
                      </div>

                      {/* Mail History / Logs */}
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                          Sent Emails & Activity Log
                        </h4>
                        {mailLogs.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-400 italic glass-card rounded-2xl border border-slate-200 dark:border-slate-800">
                            No emails logged in this session for {selectedCustomer.displayName || selectedCustomer.fullName}.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {mailLogs.map((log) => (
                              <div
                                key={log.id}
                                className="p-3.5 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs"
                              >
                                <div>
                                  <div className="font-semibold text-slate-900 dark:text-slate-100">{log.subject}</div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">To: {log.to} • {log.date}</div>
                                </div>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                                  {log.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 4: STATEMENTS */}
                  {activeTab === 'statements' && (
                    <div className="space-y-5 animate-in fade-in">
                      {/* Statement Filters & Action Bar */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center space-x-1.5 text-xs">
                            <span className="text-slate-500 text-[11px]">From:</span>
                            <input
                              type="date"
                              value={statementStartDate}
                              onChange={(e) => setStatementStartDate(e.target.value)}
                              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-slate-200 font-mono"
                            />
                          </div>

                          <div className="flex items-center space-x-1.5 text-xs">
                            <span className="text-slate-500 text-[11px]">To:</span>
                            <input
                              type="date"
                              value={statementEndDate}
                              onChange={(e) => setStatementEndDate(e.target.value)}
                              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-slate-200 font-mono"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={handleApplyStatementDates}
                            className="px-3 py-1 bg-sky-500 hover:bg-sky-600 text-white font-semibold text-xs rounded-lg transition cursor-pointer"
                          >
                            Filter
                          </button>

                          {(statementStartDate || statementEndDate) && (
                            <button
                              type="button"
                              onClick={() => {
                                setStatementStartDate('');
                                setStatementEndDate('');
                                loadCustomerStatement(selectedCustomer.customerId, '', '');
                              }}
                              className="px-2.5 py-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-xs rounded-lg transition cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            type="button"
                            onClick={handleExportStatementExcel}
                            className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 flex items-center space-x-1.5 transition cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                            <span>Export Excel</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleDownloadStatementPDF}
                            className="px-3 py-1.5 bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold rounded-xl shadow-sm flex items-center space-x-1.5 transition cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download PDF</span>
                          </button>
                        </div>
                      </div>

                      {/* Statement Balance Summary */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800">
                          <div className="text-[10px] text-slate-400 uppercase font-bold">Opening Balance</div>
                          <div className="text-base font-mono font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                            {baseCurrency} {Number(statementData?.openingBalance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                        </div>

                        <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800">
                          <div className="text-[10px] text-slate-400 uppercase font-bold">Invoiced (Debits)</div>
                          <div className="text-base font-mono font-bold text-sky-600 dark:text-sky-400 mt-0.5">
                            {baseCurrency} {Number(statementData?.totalDebit || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                        </div>

                        <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800">
                          <div className="text-[10px] text-slate-400 uppercase font-bold">Paid (Credits)</div>
                          <div className="text-base font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                            {baseCurrency} {Number(statementData?.totalCredit || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                        </div>

                        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-900/50">
                          <div className="text-[10px] text-amber-600 dark:text-amber-400 uppercase font-bold">Closing Balance</div>
                          <div className="text-base font-mono font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                            {baseCurrency} {Number(statementData?.closingBalance || selectedCustomer.receivablesBCY || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>

                      {/* Statement Ledger Table */}
                      <div className="glass-card rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                          <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                            <tr>
                              <th className="p-3.5">Date</th>
                              <th className="p-3.5">Reference</th>
                              <th className="p-3.5">Description</th>
                              <th className="p-3.5 text-right">Debit</th>
                              <th className="p-3.5 text-right">Credit</th>
                              <th className="p-3.5 text-right">Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                            {loadingStatement ? (
                              <tr>
                                <td colSpan={6} className="p-8 text-center text-slate-400">Loading statement records...</td>
                              </tr>
                            ) : (statementData?.entries || []).length === 0 ? (
                              <tr>
                                <td colSpan={6} className="p-8 text-center text-slate-400 italic">No statement entries recorded for this period.</td>
                              </tr>
                            ) : (
                              (statementData?.entries || []).map((entry: any, idx: number) => (
                                <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                                  <td className="p-3.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">{entry.date}</td>
                                  <td className="p-3.5 font-mono font-bold text-sky-600 dark:text-sky-400">{entry.reference}</td>
                                  <td className="p-3.5 text-slate-600 dark:text-slate-300 max-w-xs truncate">{entry.description}</td>
                                  <td className="p-3.5 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                                    {entry.debit > 0 ? `${baseCurrency} ${Number(entry.debit).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
                                  </td>
                                  <td className="p-3.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                    {entry.credit > 0 ? `${baseCurrency} ${Number(entry.credit).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
                                  </td>
                                  <td className="p-3.5 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                                    {baseCurrency} {Number(entry.balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>

                      {/* Selected Transaction Detail Preview (Quotation / Invoice / Payment) */}
                      {selectedTx && (
                        <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                            <div className="flex items-center space-x-2.5">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                selectedTx.type === 'INVOICE'
                                  ? 'bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800'
                                  : selectedTx.type === 'QUOTATION'
                                  ? 'bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800'
                                  : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                              }`}>
                                {selectedTx.type}
                              </span>
                              <h4 className="font-mono font-black text-base text-slate-900 dark:text-white">
                                {selectedTx.reference}
                              </h4>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                {selectedTx.status}
                              </span>
                            </div>

                            <div className="flex items-center space-x-2">
                              {selectedCustomer?.email && (
                                <button
                                  type="button"
                                  disabled={sendingTxEmail}
                                  onClick={() => handleSendTxToCustomer(selectedTx)}
                                  className="px-3 py-1.5 bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  <span>{sendingTxEmail ? 'Sending...' : 'Send to Customer'}</span>
                                </button>
                              )}
                              {(selectedTx.type === 'INVOICE' || selectedTx.type === 'QUOTATION') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (selectedTx.type === 'INVOICE') {
                                      generateInvoicePDF(selectedTx.raw, selectedCompany, selectedCustomer);
                                    } else {
                                      generateQuotationPDF(selectedTx.raw, selectedCompany, selectedCustomer);
                                    }
                                  }}
                                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center space-x-1.5 transition cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5 text-sky-500" />
                                  <span>PDF</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedTx(null)}
                                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 dark:bg-slate-900 p-3 rounded-xl">
                            <div>
                              <span className="text-[10px] text-slate-400 block">Date</span>
                              <span className="font-semibold">{selectedTx.date}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">Total Amount</span>
                              <span className="font-mono font-bold text-slate-900 dark:text-white">
                                {selectedTx.currency} {Number(selectedTx.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">Paid</span>
                              <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                {selectedTx.currency} {Number(selectedTx.paid || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-400 block">Balance</span>
                              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                                {selectedTx.currency} {Number(selectedTx.balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          </div>

                          {Array.isArray(selectedTx.raw?.items) && selectedTx.raw.items.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Item Details
                              </div>
                              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                                {selectedTx.raw.items.map((it: any, i: number) => (
                                  <div key={i} className="p-3 flex justify-between items-start gap-3 text-xs bg-white dark:bg-slate-950">
                                    <div className="space-y-0.5">
                                      <div className="font-bold text-slate-900 dark:text-slate-100">
                                        {it.airlineName || it.route || `Item #${i + 1}`}
                                      </div>
                                      {it.description && (
                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-pre-line font-mono">
                                          {it.description}
                                        </div>
                                      )}
                                    </div>
                                    <div className="text-right font-mono shrink-0">
                                      <div className="font-bold text-slate-900 dark:text-slate-100">
                                        {selectedTx.currency} {Number(it.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        Qty: {it.quantity || 1}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {selectedTx.type === 'PAYMENT' && (
                            <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-3 rounded-xl">
                              {selectedTx.description}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Create Customer Modal */}
          {createModalOpen && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-lg space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                    <User className="w-5 h-5 text-sky-500" />
                    <span>{editingCustomer ? 'Edit Customer Details' : 'Create New Customer'}</span>
                  </h3>
                  <button onClick={() => setCreateModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                    <X className="w-5 h-5" />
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
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-3 transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : editingCustomer ? 'Update Customer' : 'Create Customer'}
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
