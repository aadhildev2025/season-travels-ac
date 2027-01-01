'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi, getCachedApiData, getCachedData, hasCachedApiData, withBasePath } from '@/lib/client-api';
import { uploadAttachmentFile } from '@/lib/file-upload';
import { generateInvoicePDF, extractPNR } from '@/lib/pdf-generator';
import { exportToExcel } from '@/lib/excel-export';
import { createZipBlob, triggerBlobDownload } from '@/lib/zip-export';
import { getAirlineLogoUrl } from '@/lib/countries';
import { InlineEmailComposer, InlineEmailComposePayload } from '@/components/email/InlineEmailComposer';
import InlineCustomerSummary from '@/components/InlineCustomerSummary';
import {
  Receipt,
  DollarSign,
  Download,
  Plus,
  X,
  CreditCard,
  ExternalLink,
  Edit3,
  Trash2,
  Clock,
  Calendar,
  AlertCircle,
  CheckCircle2,
  FileText,
  Globe,
  Mail,
  Loader2,
  Share2,
  Printer,
  Paperclip,
  ChevronDown,
  Check,
} from 'lucide-react';

function InvoicesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedCompany, selectedFY, companies, user, itemLogosMap } = useApp();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const branchCurrency = selectedCompany?.defaultCurrency || 'SEK';

  const [isMounted, setIsMounted] = useState(false);
  const [customers, setCustomers] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'OUTSTANDING' | 'DUE_TODAY' | 'DUE_30' | 'OVERDUE' | 'PAID' | 'DUE' | 'PARTLY_PAID' | 'HOLD' | 'REFUND_PROCESS' | 'OPEN_TICKET' | 'REFUNDED' | 'CREDIT'
  >('ALL');
  const [countryFilter, setCountryFilter] = useState<string>(() => selectedCompany?.country || 'Sweden');

  useEffect(() => {
    if (selectedCompany?.country) {
      setCountryFilter(selectedCompany.country);
    }
    const hasPendingInv =
      Boolean(searchParams?.get('invoice')) ||
      (typeof window !== 'undefined' && Boolean(sessionStorage.getItem('openInvoiceRef')));
    if (!hasPendingInv) {
      setViewInvoice(null);
      setEmailMode(false);
      setCustomerViewMode(false);
    }
  }, [selectedCompany?._id, selectedCompany?.country]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [pendingInvoiceParam, setPendingInvoiceParam] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return (
        new URLSearchParams(window.location.search).get('invoice') ||
        sessionStorage.getItem('openInvoiceRef')
      );
    }
    return null;
  });

  // Payment Modal State
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentAmountInput, setPaymentAmountInput] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<string>('SWISH');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [notification, setNotification] = useState<string>('');

  // View Invoice Summary Modal State
  const [viewInvoice, setViewInvoice] = useState<any | null>(null);
  const [customerViewMode, setCustomerViewMode] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<any | null>(null);
  useEffect(() => {
    setCustomerViewMode(false);
    setPreviewAttachment(null);
  }, [viewInvoice?._id]);
  const [viewInvoiceQuote, setViewInvoiceQuote] = useState<any | null>(null);
  const [loadingInvoiceDetail, setLoadingInvoiceDetail] = useState(false);

  // Vendor cost tracking state (per invoice detail view)
  const [vendorCostVendorId, setVendorCostVendorId] = useState('');
  const [vendorSearchQuery, setVendorSearchQuery] = useState('');
  const [vendorDropdownOpen, setVendorDropdownOpen] = useState(false);
  const [vendorCostPaymentMethod, setVendorCostPaymentMethod] = useState('TRUSTLY_PAYMENT');
  const [vendorCostDate, setVendorCostDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [vendorBillNumber, setVendorBillNumber] = useState('');
  const [vendorCostDraft, setVendorCostDraft] = useState(false);
  const [itemVendorDescriptions, setItemVendorDescriptions] = useState<Record<number, string>>({});
  const [itemVendorIds, setItemVendorIds] = useState<Record<number, string>>({});
  const [itemVendorSearches, setItemVendorSearches] = useState<Record<number, string>>({});
  const [activeItemVendorDropdown, setActiveItemVendorDropdown] = useState<number | null>(null);
  const [selectedVendorItemIndices, setSelectedVendorItemIndices] = useState<number[]>([]);
  const [itemVendorAmounts, setItemVendorAmounts] = useState<Record<number, number>>({});
  const [savingVendorCost, setSavingVendorCost] = useState(false);

  // Bulk select & export state
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [bulkDownloading, setBulkDownloading] = useState(false);

  // Direct Create Invoice (without quote) state
  const [createInvoiceOpen, setCreateInvoiceOpen] = useState(false);
  const [newInvCustomerId, setNewInvCustomerId] = useState('');
  const [newInvDate, setNewInvDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newInvDueDate, setNewInvDueDate] = useState(() => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
  const [newInvBookingRef, setNewInvBookingRef] = useState('');
  const [newInvSubject, setNewInvSubject] = useState('');
  const [newInvCurrency, setNewInvCurrency] = useState('SEK');
  const [newInvItems, setNewInvItems] = useState<{ airlineName: string; description: string; quantity: number; unitPrice: number }[]>([
    { airlineName: '', description: '', quantity: 1, unitPrice: 0 },
  ]);
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);

  const handleOpenCreateInvoice = () => {
    setNewInvCustomerId(customers[0]?.customerId || '');
    setNewInvDate(new Date().toISOString().split('T')[0]);
    setNewInvDueDate(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
    setNewInvBookingRef('');
    setNewInvSubject('');
    setNewInvCurrency(selectedCompany?.defaultCurrency || 'SEK');
    setNewInvItems([{ airlineName: '', description: '', quantity: 1, unitPrice: 0 }]);
    setError('');
    setCreateInvoiceOpen(true);
  };

  const handleCreateDirectInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?._id) return;
    if (!newInvCustomerId) {
      setError('Please select a customer.');
      return;
    }
    const custObj = customers.find((c) => c.customerId === newInvCustomerId || c._id === newInvCustomerId);
    const validItems = newInvItems
      .filter((it) => it.airlineName.trim() || it.description.trim())
      .map((it) => {
        const qty = Math.max(1, Number(it.quantity) || 1);
        const rate = Number(it.unitPrice) || 0;
        const total = qty * rate;
        return {
          airlineName: it.airlineName.trim() || 'Item',
          passengerName: custObj?.displayName || custObj?.fullName || 'Passenger',
          route: it.description.trim().split('\n')[0] || it.airlineName.trim() || 'Booking',
          description: it.description.trim(),
          quantity: qty,
          unitPrice: rate,
          rate,
          discount: 0,
          tax: 0,
          total,
          vendorCost: 0,
          profit: total,
        };
      });
    const totalAmount = validItems.reduce((s, it) => s + it.total, 0);
    if (validItems.length === 0 || totalAmount <= 0) {
      setError('Please add at least one item with an amount greater than 0.');
      return;
    }

    setCreatingInvoice(true);
    setError('');
    const res = await fetchApi('/api/invoices', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        financialYearId: selectedFY?._id,
        customerId: newInvCustomerId,
        customerName: custObj?.displayName || custObj?.fullName || '',
        customerEmail: custObj?.email || '',
        customerMobile: custObj?.mobile || '',
        bookingReference: newInvBookingRef.trim(),
        pnr: newInvBookingRef.trim(),
        subject: newInvSubject.trim(),
        invoiceDate: newInvDate,
        dueDate: newInvDueDate,
        currency: newInvCurrency,
        items: validItems,
        subtotal: totalAmount,
        totalAmount,
      }),
    });

    if (res.success) {
      setCreateInvoiceOpen(false);
      setNotification(`✓ Invoice ${res.data?.invoiceNumber || ''} created`);
      setTimeout(() => setNotification(''), 4000);
      loadInvoices();
    } else {
      setError(res.error || 'Failed to create invoice');
    }
    setCreatingInvoice(false);
  };

  const handleUploadInvoiceAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !viewInvoice?._id) return;

    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
    if (!allowed.includes(file.type) && !/\.(jpe?g|png|pdf)$/i.test(file.name)) {
      alert('Only JPG, PNG, and PDF files are allowed.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      alert('Attachment size must be under 15MB.');
      return;
    }

    setUploadingAttachment(true);
    try {
      const uploaded = await uploadAttachmentFile(file, 'invoices');
      const nextAttachments = [
        ...(Array.isArray(viewInvoice.attachments) ? viewInvoice.attachments : []),
        {
          name: uploaded.name,
          mimeType: uploaded.mimeType,
          dataUrl: uploaded.url,
          uploadedAt: new Date().toISOString().split('T')[0],
        },
      ];
      const res = await fetchApi('/api/invoices', {
        method: 'PUT',
        body: JSON.stringify({ id: viewInvoice._id, attachments: nextAttachments }),
      });
      if (res.success && res.data?.invoice) {
        setViewInvoice(res.data.invoice);
        setInvoices((prev) => prev.map((x) => (x._id === res.data.invoice._id ? res.data.invoice : x)));
        setNotification('✓ Attachment uploaded');
        setTimeout(() => setNotification(''), 3000);
      } else {
        alert(res.error || 'Failed to upload attachment');
      }
    } catch (err: any) {
      alert(err?.message || 'Failed to upload attachment');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleRemoveInvoiceAttachment = async (idx: number) => {
    if (!viewInvoice?._id) return;
    const nextAttachments = (viewInvoice.attachments || []).filter((_: any, i: number) => i !== idx);
    const res = await fetchApi('/api/invoices', {
      method: 'PUT',
      body: JSON.stringify({ id: viewInvoice._id, attachments: nextAttachments }),
    });
    if (res.success && res.data?.invoice) {
      setViewInvoice(res.data.invoice);
      setInvoices((prev) => prev.map((x) => (x._id === res.data.invoice._id ? res.data.invoice : x)));
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!confirm('Delete this payment record? The invoice balance will be restored.')) return;
    const res = await fetchApi(`/api/payments?id=${paymentId}`, { method: 'DELETE' });
    if (res.success) {
      setPayments((prev) => prev.filter((p) => p._id !== paymentId));
      if (res.data?.invoice) {
        setViewInvoice((prev: any) => (prev ? { ...prev, ...res.data.invoice } : res.data.invoice));
        setInvoices((prev) => prev.map((x) => (x._id === res.data.invoice._id ? { ...x, ...res.data.invoice } : x)));
      }
      setNotification('✓ Payment deleted and invoice balance updated');
      setTimeout(() => setNotification(''), 3500);
    } else {
      alert(res.error || 'Failed to delete payment');
    }
  };

  const [updatingStatus, setUpdatingStatus] = useState(false);

  const handleUpdateInvoiceStatus = async (nextStatus: string) => {
    if (!viewInvoice?._id) return;
    setUpdatingStatus(true);
    const res = await fetchApi('/api/invoices', {
      method: 'PUT',
      body: JSON.stringify({ id: viewInvoice._id, quotePaymentStatus: nextStatus }),
    });
    setUpdatingStatus(false);
    if (res.success && res.data?.invoice) {
      setViewInvoice(res.data.invoice);
      setInvoices((prev) => prev.map((x) => (x._id === res.data.invoice._id ? res.data.invoice : x)));
    } else {
      alert(res.error || 'Failed to update invoice status');
    }
  };

  const [editingBookingRef, setEditingBookingRef] = useState(false);
  const [bookingRefDraft, setBookingRefDraft] = useState('');

  const handleSaveBookingRef = async () => {
    if (!viewInvoice?._id) return;
    const nextRef = bookingRefDraft.trim() || 'HOLD';
    const res = await fetchApi('/api/invoices', {
      method: 'PUT',
      body: JSON.stringify({ id: viewInvoice._id, bookingReference: nextRef }),
    });
    if (res.success && res.data?.invoice) {
      setViewInvoice(res.data.invoice);
      setInvoices((prev) => prev.map((x) => (x._id === res.data.invoice._id ? res.data.invoice : x)));
      setEditingBookingRef(false);
    } else if (res.success) {
      const updated = { ...viewInvoice, bookingReference: nextRef, pnr: nextRef };
      setViewInvoice(updated);
      setInvoices((prev) => prev.map((x) => (x._id === viewInvoice._id ? updated : x)));
      setEditingBookingRef(false);
    } else {
      alert(res.error || 'Failed to update Booking Ref');
    }
  };

  const handleOpenViewInvoice = async (inv: any) => {
    setViewInvoice(inv);
    setViewInvoiceQuote(null);
    // Keep Select Vendor blank until the user chooses one
    setVendorCostVendorId('');
    setVendorSearchQuery('');
    setItemVendorIds({});
    setItemVendorSearches({});
    setActiveItemVendorDropdown(null);
    setVendorCostPaymentMethod('BANK_TRANSFER');
    setVendorCostDate(inv.vendorCostDate || new Date().toISOString().split('T')[0]);
    setVendorBillNumber('');
    const alreadyPaidIndices = new Set((inv.vendorCostItems || []).map((x: any) => x.itemIndex));
    const unpaidIndices = (inv.items || [])
      .map((_: any, i: number) => i)
      .filter((i: number) => !alreadyPaidIndices.has(i));
    setSelectedVendorItemIndices(unpaidIndices);
    const initialAmounts: Record<number, number> = {};
    (inv.items || []).forEach((it: any, i: number) => {
      const vc = Number(it.vendorCost) || 0;
      if (vc > 0) {
        initialAmounts[i] = vc;
      }
    });
    setItemVendorAmounts(initialAmounts);
    const needsHydration =
      (Array.isArray(inv.attachments) && inv.attachments.some((a: any) => !a.dataUrl)) ||
      (Array.isArray(inv.items) && inv.items.some((it: any) => !it.imageUrl && !it.logoUrl));
    if (needsHydration) {
      fetchApi(`/api/invoices?id=${inv._id}`).then((fullRes) => {
        if (fullRes.success && fullRes.data) {
          setViewInvoice((prev: any) => (prev?._id === inv._id ? { ...prev, ...fullRes.data } : prev));
        }
      });
    }
    if (inv.quotationId) {
      setLoadingInvoiceDetail(true);
      const qRes = await fetchApi(`/api/quotations?companyId=${selectedCompany?._id}&id=${inv.quotationId}`);
      if (qRes.success && qRes.data) {
        setViewInvoiceQuote(qRes.data);
      }
      setLoadingInvoiceDetail(false);
    }
  };

  const handleSaveVendorCost = async (saveAsDraft = false) => {
    if (!viewInvoice?._id) return;
    const itemsList = viewInvoice.items || [];
    if (itemsList.length > 0 && selectedVendorItemIndices.length === 0) {
      alert('Please select at least one item to pay for the vendor.');
      return;
    }

    const vendorCostItemsPayload = selectedVendorItemIndices.map((idx) => {
      const it = itemsList[idx];
      const vId = itemVendorIds[idx] || vendorCostVendorId || '';
      const vDoc = vendors.find((v) => v._id === vId);
      return {
        itemIndex: idx,
        itemName: it?.airlineName || it?.route || `Item #${idx + 1}`,
        amount: Number(itemVendorAmounts[idx]) || 0,
        description: (itemVendorDescriptions[idx] || '').trim(),
        vendorId: vId,
        vendorName: vDoc?.vendorName || vDoc?.name || vDoc?.displayName || '',
      };
    });

    if (vendorCostItemsPayload.some((it) => !it.vendorId)) {
      if (!vendorCostVendorId) {
        alert('Please select a vendor for each selected item.');
        return;
      }
    }

    const totalBatchAmount = vendorCostItemsPayload.reduce((s, it) => s + it.amount, 0);
    if (totalBatchAmount < 0) {
      alert('Vendor cost amount cannot be negative.');
      return;
    }

    const primaryVendorId = vendorCostItemsPayload[0]?.vendorId || vendorCostVendorId;

    setSavingVendorCost(true);
    const res = await fetchApi('/api/invoices', {
      method: 'PUT',
      body: JSON.stringify({
        id: viewInvoice._id,
        vendorCostVendorId: primaryVendorId,
        vendorCostAmount: totalBatchAmount,
        vendorCostDate,
        vendorCostPaid: !saveAsDraft,
        vendorCostDraft: saveAsDraft,
        vendorCostPaymentMethod,
        vendorBillNumber: vendorBillNumber.trim(),
        vendorCostCurrency: branchCurrency,
        vendorCostItems: vendorCostItemsPayload,
      }),
    });
    if (res.success) {
      setVendorBillNumber('');
      setVendorCostDraft(false);
      setItemVendorDescriptions({});
      setItemVendorIds({});
      setItemVendorSearches({});
      setActiveItemVendorDropdown(null);
      setVendorCostVendorId('');
      setVendorSearchQuery('');
      const updatedInv = res.data?.invoice;
      if (updatedInv) {
        setViewInvoice((prev: any) => (prev?._id === updatedInv._id ? { ...prev, ...updatedInv } : updatedInv));
        setInvoices((prev) =>
          prev.map((inv) => (inv._id === updatedInv._id ? { ...inv, ...updatedInv } : inv))
        );
        const alreadyPaid = new Set((updatedInv.vendorCostItems || []).map((x: any) => x.itemIndex));
        const remaining = (updatedInv.items || [])
          .map((_: any, i: number) => i)
          .filter((i: number) => !alreadyPaid.has(i));
        setSelectedVendorItemIndices(remaining);
      }
      setSavingVendorCost(false);
      setNotification('✓ Vendor payment recorded & added to Bills!');
      setTimeout(() => setNotification(''), 3500);
      const countryParam = countryFilter && countryFilter !== 'ALL' ? `&country=${countryFilter}` : '';
      fetchApi(`/api/invoices?companyId=ALL${countryParam}`).then((invRes) => {
        if (invRes.success && Array.isArray(invRes.data)) {
          setInvoices(invRes.data);
        }
      });
    } else {
      alert(res.error || 'Failed to save vendor cost');
      setSavingVendorCost(false);
    }
  };

  const loadInvoices = async (targetCountry = countryFilter) => {
    const countryParam = targetCountry && targetCountry !== 'ALL' ? `&country=${targetCountry}` : '';
    const url = `/api/invoices?companyId=ALL${countryParam}`;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setInvoices(res.data || []);
    }
    setLoading(false);

    // Also load customers to display name & details
    const compId = selectedCompany?._id || 'ALL';
    fetchApi(`/api/customers?companyId=${compId}&limit=200`).then((custRes) => {
      if (custRes.success) {
        setCustomers(custRes.data?.customers || []);
      }
    });

    // Also load payments to compute average payment collection days
    fetchApi(`/api/payments?companyId=${compId}`).then((payRes) => {
      if (payRes.success) {
        setPayments(payRes.data || []);
      }
    });

    // Load vendors for vendor cost tracking (respecting dragged vendor order)
    fetchApi(`/api/vendors?companyId=${compId}`).then((vendRes) => {
      if (vendRes.success) {
        let list = vendRes.data?.vendors || (Array.isArray(vendRes.data) ? vendRes.data : []);
        try {
          const rawOrder = localStorage.getItem(`season_travels_vendor_order_${compId || 'all'}`);
          if (rawOrder) {
            const savedIds: string[] = JSON.parse(rawOrder);
            if (Array.isArray(savedIds) && savedIds.length > 0) {
              const orderMap = new Map(savedIds.map((id, idx) => [id, idx]));
              list = [...list].sort((a: any, b: any) => {
                const idxA = a._id && orderMap.has(a._id) ? orderMap.get(a._id)! : Number.MAX_SAFE_INTEGER;
                const idxB = b._id && orderMap.has(b._id) ? orderMap.get(b._id)! : Number.MAX_SAFE_INTEGER;
                return idxA - idxB;
              });
            }
          }
        } catch {
          // ignore storage errors
        }
        setVendors(list);
      }
    });
  };

  useEffect(() => {
    setIsMounted(true);
    const countryParam = countryFilter && countryFilter !== 'ALL' ? `&country=${countryFilter}` : '';
    const invUrl = `/api/invoices?companyId=ALL${countryParam}`;
    const cached = getCachedData<any[]>(invUrl) || getCachedData<any[]>('/api/invoices?companyId=ALL');
    if (Array.isArray(cached) && cached.length > 0) {
      setInvoices(cached);
      setLoading(false);
    }
    loadInvoices(countryFilter);
  }, [countryFilter, selectedCompany]);

  // Open specific invoice if navigated via ?invoice=SVE-1023
  useEffect(() => {
    const onNavReset = (e: any) => {
      if (!e?.detail || e.detail === '/sales/invoices') {
        setViewInvoice(null);
        setEmailMode(false);
        setCustomerViewMode(false);
      }
    };
    window.addEventListener('sidebar-nav-reset', onNavReset);
    return () => window.removeEventListener('sidebar-nav-reset', onNavReset);
  }, []);

  useEffect(() => {
    const handleOpenInvoiceEvent = (e: any) => {
      const ref = e?.detail;
      if (ref) setPendingInvoiceParam(String(ref));
    };
    window.addEventListener('open-invoice', handleOpenInvoiceEvent);
    return () => window.removeEventListener('open-invoice', handleOpenInvoiceEvent);
  }, []);

  useEffect(() => {
    const qInv = searchParams?.get('invoice');
    if (qInv) {
      setPendingInvoiceParam(qInv);
    }
  }, [searchParams]);

  useEffect(() => {
    const param =
      pendingInvoiceParam ||
      searchParams?.get('invoice') ||
      (typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('invoice') ||
          sessionStorage.getItem('openInvoiceRef')
        : null);
    if (!param) return;
    const raw = param.trim().toUpperCase();
    // Only strip trailing split-bill suffix when format is e.g. SVE-1023-1 (two hyphens)
    const splitMatch = raw.match(/^([A-Z]+-\d+)-\d+$/);
    const base = splitMatch ? splitMatch[1] : raw;
    const match =
      invoices.find((inv) => {
        const num = String(inv.invoiceNumber || '').trim().toUpperCase();
        return num === raw || String(inv._id || '').toUpperCase() === raw;
      }) ||
      invoices.find((inv) => {
        const num = String(inv.invoiceNumber || '').trim().toUpperCase();
        return num === base;
      });
    if (match) {
      handleOpenViewInvoice(match);
      setPendingInvoiceParam(null);
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('openInvoiceRef');
      }
    } else if (/^[0-9a-f]{24}$/i.test(param.trim())) {
      fetchApi(`/api/invoices?id=${encodeURIComponent(param.trim())}`).then((res) => {
        if (res.success && res.data) {
          handleOpenViewInvoice(res.data);
          setPendingInvoiceParam(null);
          if (typeof window !== 'undefined') {
            sessionStorage.removeItem('openInvoiceRef');
          }
        }
      });
    }
  }, [pendingInvoiceParam, invoices, searchParams]);

  const [paymentReceivedInput, setPaymentReceivedInput] = useState<string>('');

  const openPaymentModal = (inv: any) => {
    if (!viewInvoice || viewInvoice._id !== inv._id) {
      handleOpenViewInvoice(inv);
    }
    setEmailMode(false);
    setCustomerViewMode(false);
    setSelectedInvoice(inv);
    setPaymentAmount(inv.outstandingAmount);
    setPaymentAmountInput(String(Number(inv.outstandingAmount) || ''));
    setPaymentDate(new Date().toISOString().split('T')[0]);
    if (inv.currency === branchCurrency) {
      setPaymentReceivedInput(String(Number(inv.outstandingAmount) || ''));
    } else {
      setPaymentReceivedInput('');
    }
    setPaymentModalOpen(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCompany?._id || !selectedFY?._id || !selectedInvoice) return;

    const receivedNum = parseFloat(paymentReceivedInput) || 0;
    const parsedPayAmt = parseFloat(paymentAmountInput) || 0;
    const effectiveInvAmount =
      selectedInvoice.currency === branchCurrency
        ? (receivedNum > 0 ? receivedNum : (parsedPayAmt || Number(paymentAmount)))
        : (parsedPayAmt || Number(paymentAmount));

    if (effectiveInvAmount <= 0) {
      setError(`Please enter a valid payment amount in ${selectedInvoice.currency}`);
      return;
    }

    if (selectedInvoice.currency !== branchCurrency && receivedNum <= 0) {
      setError(`Please enter the amount received in ${branchCurrency}`);
      return;
    }

    const calculatedRate =
      selectedInvoice.currency === branchCurrency
        ? 1
        : effectiveInvAmount > 0
        ? receivedNum / effectiveInvAmount
        : 1;

    setRecording(true);
    const res = await fetchApi('/api/payments', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        financialYearId: selectedFY._id,
        entityType: 'CUSTOMER',
        entityId: selectedInvoice.customerId,
        invoiceId: selectedInvoice._id,
        amount: effectiveInvAmount,
        currency: selectedInvoice.currency,
        exchangeRate: calculatedRate,
        targetBaseCurrency: branchCurrency,
        paymentDate,
        paymentMethod,
        referenceNumber,
      }),
    });

    if (res.success) {
      setPaymentModalOpen(false);
      if (res.data?.invoice) {
        const updatedInv = res.data.invoice;
        setInvoices((prev) =>
          prev.map((inv) => (inv._id === updatedInv._id ? { ...inv, ...updatedInv } : inv))
        );
        if (viewInvoice && viewInvoice._id === updatedInv._id) {
          setViewInvoice((prev: any) => ({ ...prev, ...updatedInv }));
        }
      }
      if (res.data?.payment) {
        setPayments((prev) => [...prev, res.data.payment]);
      }
      setRecording(false);
      setNotification('✓ Payment recorded successfully!');
      setTimeout(() => setNotification(''), 3500);
      const countryParam = countryFilter && countryFilter !== 'ALL' ? `&country=${countryFilter}` : '';
      fetchApi(`/api/invoices?companyId=ALL${countryParam}`).then((invRes) => {
        if (invRes.success && Array.isArray(invRes.data)) {
          setInvoices(invRes.data);
        }
      });
    } else {
      setError(res.error || 'Failed to record payment');
      setRecording(false);
    }
  };

  const [emailMode, setEmailMode] = useState(false);
  const detailScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setEmailMode(false);
  }, [viewInvoice?._id]);

  useEffect(() => {
    if (emailMode && detailScrollRef.current) {
      detailScrollRef.current.scrollTop = 0;
    }
  }, [emailMode]);

  const handleEmailPDF = (_inv: any) => {
    setEmailMode(true);
    if (detailScrollRef.current) {
      detailScrollRef.current.scrollTop = 0;
    }
  };

  const handleSubmitInvoiceEmail = async (payload: InlineEmailComposePayload) => {
    if (!viewInvoice?._id) return;
    setSendingEmailId(viewInvoice._id);
    try {
      let pdfBase64: string | undefined;
      let pdfFilename: string | undefined;
      if (payload.includeDocumentPdf !== false) {
        try {
          let fullInv = viewInvoice;
          if (Array.isArray(viewInvoice.items) && viewInvoice.items.some((it: any) => !it.imageUrl && !it.logoUrl)) {
            const fullRes = await fetchApi(`/api/invoices?id=${viewInvoice._id}`);
            if (fullRes.success && fullRes.data) fullInv = { ...viewInvoice, ...fullRes.data };
          }
          const cust = customers.find((c) => c.customerId === fullInv.customerId || c._id === fullInv.customerId) || {
            displayName: fullInv.customerName || fullInv.customerId,
            fullName: fullInv.customerName || fullInv.customerId,
            email: payload.to || fullInv.customerEmail,
            mobile: fullInv.customerMobile,
          };
          const invPayments = payments.filter((p: any) => p.invoiceId === fullInv._id);
          const doc = await generateInvoicePDF(fullInv, selectedCompany, cust, viewInvoiceQuote, invPayments);
          if (doc) {
            pdfBase64 = doc.output('datauristring');
            pdfFilename = `${fullInv.invoiceNumber || 'Invoice'}.pdf`;
          }
        } catch {}
      }
      const res = await fetchApi('/api/invoices/send-email', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: viewInvoice._id,
          companyId: selectedCompany?._id,
          email: payload.to,
          cc: payload.cc,
          bcc: payload.bcc,
          subject: payload.subject,
          bodyText: payload.bodyText,
          bodyHtml: payload.bodyHtml,
          includeDocumentPdf: payload.includeDocumentPdf,
          extraAttachments: payload.extraAttachments,
          ...(pdfBase64 ? { pdfBase64, pdfFilename } : {}),
        }),
      });
      if (res.success) {
        setNotification(`✓ Invoice PDF successfully emailed to ${res.data?.recipient || payload.to}!`);
        setTimeout(() => setNotification(''), 4500);
        return { success: true };
      }
      return { success: false, error: res.error || 'Failed to email invoice PDF. Please ensure customer email is provided.' };
    } catch (err: any) {
      return { success: false, error: `Error sending email: ${err.message}` };
    } finally {
      setSendingEmailId(null);
    }
  };

  const [convertingCreditId, setConvertingCreditId] = useState<string | null>(null);

  const handleConvertToCreditNote = async (inv: any) => {
    if (!inv?._id || !selectedCompany?._id || !selectedFY?._id) return;
    setConvertingCreditId(inv._id);
    try {
      const res = await fetchApi('/api/credit-notes', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompany._id,
          financialYearId: selectedFY._id,
          customerId: inv.customerId,
          invoiceId: inv._id,
          passengerInvoiceId: inv._id,
          passengerInvoiceNumber: inv.invoiceNumber,
          bookingReference: inv.bookingReference || inv.pnr || '',
          amount: Number(inv.totalAmount) || 0,
          currency: inv.currency || selectedCompany.defaultCurrency,
          exchangeRate: Number(inv.exchangeRate) || 1,
          reason: inv.invoiceNumber || '',
          status: 'DRAFT',
        }),
      });
      if (res.success) {
        setNotification(`✓ Converted ${inv.invoiceNumber} to Credit Note (${res.data?.creditNoteNumber || 'Draft'})!`);
        setTimeout(() => setNotification(''), 5000);
        await loadInvoices();
      } else {
        setNotification(`Error: ${res.error || 'Failed to convert to credit note'}`);
        setTimeout(() => setNotification(''), 5000);
      }
    } catch (err: any) {
      setNotification(`Error: ${err.message}`);
      setTimeout(() => setNotification(''), 5000);
    } finally {
      setConvertingCreditId(null);
    }
  };

  const handleShareInvoice = (inv: any) => {
    if (typeof window !== 'undefined') {
      const shareUrl = `${window.location.origin}${withBasePath(`/sales/invoices?id=${inv._id}`)}`;
      navigator.clipboard.writeText(shareUrl);
      setNotification(`✓ Link to Invoice ${inv.invoiceNumber} copied to clipboard!`);
      setTimeout(() => setNotification(''), 4000);
    }
  };

  const handleDownloadPDF = async (inv: any) => {
    const targetCompanyId = inv.companyId || selectedCompany?._id;
    let freshCompany: any =
      selectedCompany?._id === targetCompanyId
        ? selectedCompany
        : (companies || []).find((c: any) => c._id === targetCompanyId) || null;

    const needsHydration = inv?._id && (!Array.isArray(inv.items) || inv.items.length === 0);
    const existingCust = customers.find((c) => c.customerId === inv.customerId || c._id === inv.customerId);

    let fullInv = inv;
    if (needsHydration || !freshCompany) {
      const [compRes, fullRes] = await Promise.all([
        !freshCompany && targetCompanyId ? fetchApi(`/api/companies?id=${targetCompanyId}`).catch(() => null) : Promise.resolve(null),
        needsHydration ? fetchApi(`/api/invoices?id=${inv._id}`).catch(() => null) : Promise.resolve(null),
      ]);
      if (compRes?.success && compRes.data) {
        freshCompany = Array.isArray(compRes.data)
          ? compRes.data.find((c: any) => c._id === targetCompanyId) || compRes.data[0]
          : compRes.data;
      }
      if (fullRes?.success && fullRes.data) {
        fullInv = { ...inv, ...fullRes.data };
        setViewInvoice((prev: any) => (prev?._id === inv._id ? { ...prev, ...fullRes.data } : prev));
      }
    }

    if (Array.isArray(fullInv.items) && itemLogosMap) {
      fullInv = {
        ...fullInv,
        items: fullInv.items.map((it: any) => {
          if (it.imageUrl || it.logoUrl) return it;
          const nameKey = String(it.airlineName || it.itemName || '').trim().toUpperCase();
          const codeKey = String(it.airlineCode || (nameKey.split(/\s+/)[0] || '')).trim().toUpperCase();
          const mappedLogo = itemLogosMap[nameKey] || itemLogosMap[codeKey];
          return mappedLogo ? { ...it, imageUrl: mappedLogo } : it;
        }),
      };
    }

    const customer: any = existingCust || {
      displayName: fullInv.customerName || fullInv.customerId,
      fullName: fullInv.customerName || fullInv.customerId,
      email: fullInv.customerEmail,
      mobile: fullInv.customerMobile,
    };

    const invPayments = payments.filter((p: any) => p.invoiceId === fullInv._id);
    const doc = await generateInvoicePDF(
      fullInv,
      freshCompany || selectedCompany,
      customer,
      null,
      invPayments
    );
    doc.save(`${fullInv.invoiceNumber}.pdf`);
  };

  const handleDeleteInvoice = async (id: string, invoiceNumber: string) => {
    if (!confirm(`Are you sure you want to delete invoice ${invoiceNumber}?`)) return;
    const res = await fetchApi(`/api/invoices?id=${id}`, { method: 'DELETE' });
    if (res.success) {
      if (viewInvoice?._id === id) setViewInvoice(null);
      setInvoices((prev) => prev.filter((inv) => inv._id !== id));
      setSelectedInvoiceIds((prev) => prev.filter((selId) => selId !== id));
      setNotification(`✓ Invoice ${invoiceNumber} deleted! Linked quote reverted to Draft.`);
      setTimeout(() => setNotification(''), 3500);
      loadInvoices();
    } else {
      alert(res.error || 'Failed to delete invoice');
    }
  };

  const handleBulkDownloadCombinedPDF = async () => {
    const selected = filteredInvoices.filter((inv) => selectedInvoiceIds.includes(inv._id));
    if (selected.length === 0) return;
    setBulkDownloading(true);
    try {
      const { default: jsPDF } = await import('jspdf');
      let combinedDoc: any = null;
      for (const rawInv of selected) {
        let inv = rawInv;
        if (
          (Array.isArray(rawInv.attachments) && rawInv.attachments.some((a: any) => !a.dataUrl)) ||
          (Array.isArray(rawInv.items) && rawInv.items.some((it: any) => !it.imageUrl && !it.logoUrl))
        ) {
          const fullRes = await fetchApi(`/api/invoices?id=${rawInv._id}`);
          if (fullRes.success && fullRes.data) inv = { ...rawInv, ...fullRes.data };
        }
        const cust = customers.find((c) => c.customerId === inv.customerId || c._id === inv.customerId);
        const invPayments = payments.filter((p: any) => p.invoiceId === inv._id);
        const doc = await generateInvoicePDF(
          inv,
          selectedCompany,
          cust || {
            displayName: inv.customerName || inv.customerId,
            fullName: inv.customerName || inv.customerId,
            email: inv.customerEmail,
            mobile: inv.customerMobile,
          },
          undefined,
          invPayments,
          combinedDoc ? { existingDoc: combinedDoc } : undefined
        );
        if (!combinedDoc) combinedDoc = doc;

        // Append image attachments (JPG/PNG) onto extra pages inside the combined PDF
        const atts: any[] = Array.isArray(inv.attachments) ? inv.attachments : [];
        for (const att of atts) {
          if (att?.dataUrl && /^data:image\/(png|jpe?g)/i.test(att.dataUrl)) {
            combinedDoc.addPage();
            const fmt = att.dataUrl.includes('png') ? 'PNG' : 'JPEG';
            try {
              combinedDoc.addImage(att.dataUrl, fmt, 10, 10, 190, 270, undefined, 'FAST');
            } catch {}
          }
        }
      }
      if (combinedDoc) {
        combinedDoc.save(`Invoices-Combined-${new Date().toISOString().split('T')[0]}.pdf`);
      }
    } finally {
      setBulkDownloading(false);
    }
  };

  const handleBulkDownloadZip = async () => {
    const selected = filteredInvoices.filter((inv) => selectedInvoiceIds.includes(inv._id));
    if (selected.length === 0) return;
    setBulkDownloading(true);
    try {
      const entries: { name: string; data: Uint8Array }[] = [];
      for (const rawInv of selected) {
        let inv = rawInv;
        if (
          (Array.isArray(rawInv.attachments) && rawInv.attachments.some((a: any) => !a.dataUrl)) ||
          (Array.isArray(rawInv.items) && rawInv.items.some((it: any) => !it.imageUrl && !it.logoUrl))
        ) {
          const fullRes = await fetchApi(`/api/invoices?id=${rawInv._id}`);
          if (fullRes.success && fullRes.data) inv = { ...rawInv, ...fullRes.data };
        }
        const cust = customers.find((c) => c.customerId === inv.customerId || c._id === inv.customerId);
        const invPayments = payments.filter((p: any) => p.invoiceId === inv._id);
        const doc = await generateInvoicePDF(
          inv,
          selectedCompany,
          cust || {
            displayName: inv.customerName || inv.customerId,
            fullName: inv.customerName || inv.customerId,
            email: inv.customerEmail,
            mobile: inv.customerMobile,
          },
          undefined,
          invPayments
        );
        const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
        entries.push({ name: `${inv.invoiceNumber || inv._id}.pdf`, data: pdfBytes });

        const atts: any[] = Array.isArray(inv.attachments) ? inv.attachments : [];
        atts.forEach((att, idx) => {
          if (att?.dataUrl && att.dataUrl.includes(',')) {
            const b64 = att.dataUrl.split(',')[1];
            const binStr = atob(b64);
            const bytes = new Uint8Array(binStr.length);
            for (let j = 0; j < binStr.length; j++) bytes[j] = binStr.charCodeAt(j);
            entries.push({ name: `${inv.invoiceNumber}-attachment-${idx + 1}-${att.name || 'file'}`, data: bytes });
          }
        });
      }
      const zipBlob = createZipBlob(entries);
      triggerBlobDownload(zipBlob, `Invoices-${new Date().toISOString().split('T')[0]}.zip`);
    } finally {
      setBulkDownloading(false);
    }
  };

  const handleBulkDeleteInvoices = async () => {
    if (selectedInvoiceIds.length === 0) return;
    if (!confirm(`Are you sure you want to delete ${selectedInvoiceIds.length} selected invoice(s)?`)) return;
    setBulkDownloading(true);
    try {
      const results = await Promise.all(
        selectedInvoiceIds.map((id) => fetchApi(`/api/invoices?id=${id}`, { method: 'DELETE' }))
      );
      const deletedIds = selectedInvoiceIds.filter((_, idx) => results[idx]?.success);
      const failedCount = selectedInvoiceIds.length - deletedIds.length;
      if (viewInvoice && deletedIds.includes(viewInvoice._id)) {
        setViewInvoice(null);
      }
      setInvoices((prev) => prev.filter((inv) => !deletedIds.includes(inv._id)));
      setSelectedInvoiceIds([]);
      if (failedCount > 0) {
        const firstErr = results.find((r) => !r?.success)?.error || 'Some invoices could not be deleted.';
        alert(firstErr);
      }
      if (deletedIds.length > 0) {
        setNotification(`✓ Deleted ${deletedIds.length} invoice(s). Linked quotes reverted to Draft.`);
        setTimeout(() => setNotification(''), 3500);
      }
      loadInvoices();
    } finally {
      setBulkDownloading(false);
    }
  };

  const handleExportExcel = () => {
    const data = invoices.map(i => ({
      'Invoice Number': i.invoiceNumber,
      'Customer ID': i.customerId,
      'Date': i.invoiceDate,
      'Due Date': i.dueDate,
      'Currency': i.currency,
      'Total Amount': i.totalAmount,
      'Paid Amount': i.paidAmount,
      'Outstanding': i.outstandingAmount,
      'Status': i.paymentStatus,
    }));
    exportToExcel(`Invoices_${selectedCompany?.code}_${selectedFY?.yearLabel || 'All'}`, 'Invoices', data);
  };

  const countryCurrencyMap: Record<string, string> = {
    Sweden: 'SEK',
    Denmark: 'DKK',
    Italy: 'EUR',
    'Sri Lanka': 'LKR',
  };
  const countryPrefixMap: Record<string, string> = {
    Sweden: 'SV',
    Denmark: 'DK',
    Italy: 'IT',
    'Sri Lanka': 'SL',
  };
  const countryInvoices =
    countryFilter && countryFilter !== 'ALL'
      ? invoices.filter((inv) => {
          const prefix = countryPrefixMap[countryFilter];
          return prefix ? String(inv.invoiceNumber || '').toUpperCase().startsWith(prefix) : true;
        })
      : invoices;

  const currency =
    (countryFilter !== 'ALL' ? countryCurrencyMap[countryFilter] : undefined) ||
    selectedCompany?.defaultCurrency ||
    'SEK';

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const parseDateSafe = (dStr: string) => {
    if (!dStr) return null;
    const clean = dStr.slice(0, 10);
    const parts = clean.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        return new Date(y, m, d);
      }
    }
    const parsed = new Date(dStr);
    return isNaN(parsed.getTime()) ? null : parsed;
  };

  const getDayDiff = (targetDateStr: string, fromDateStr: string = todayStr): number | null => {
    const t = parseDateSafe(targetDateStr);
    const f = parseDateSafe(fromDateStr);
    if (!t || !f) return null;
    return Math.round((t.getTime() - f.getTime()) / (1000 * 60 * 60 * 24));
  };

  // KPI Calculations
  let totalOutstanding = 0;
  let unpaidInvoicesCount = 0;
  let dueTodayAmount = 0;
  let dueTodayCount = 0;
  let dueWithin30Amount = 0;
  let dueWithin30Count = 0;
  let overdueAmount = 0;
  let overdueCount = 0;

  countryInvoices.forEach((inv) => {
    if (inv.paymentStatus === 'CANCELLED') return;
    const rawOutstanding = Number(inv.outstandingAmount) || 0;
    const outstanding =
      inv.currency === currency
        ? rawOutstanding
        : Number(inv.baseOutstandingAmount) > 0
        ? Number(inv.baseOutstandingAmount)
        : Math.round(rawOutstanding * (Number(inv.exchangeRate) || 1) * 100) / 100;
    if (rawOutstanding > 0) {
      totalOutstanding += outstanding;
      unpaidInvoicesCount += 1;

      const diffDays = getDayDiff(inv.dueDate, todayStr);
      if (diffDays !== null) {
        if (diffDays === 0) {
          dueTodayAmount += outstanding;
          dueTodayCount += 1;
        } else if (diffDays < 0 || inv.paymentStatus === 'OVERDUE') {
          overdueAmount += outstanding;
          overdueCount += 1;
        } else if (diffDays > 0 && diffDays <= 30) {
          dueWithin30Amount += outstanding;
          dueWithin30Count += 1;
        }
      } else if (inv.paymentStatus === 'OVERDUE') {
        overdueAmount += outstanding;
        overdueCount += 1;
      }
    }
  });

  // Average days to get paid
  const paidDaysList: number[] = [];
  countryInvoices.forEach((inv) => {
    if (inv.paymentStatus === 'CANCELLED') return;
    if (inv.paymentStatus === 'PAID' || Number(inv.paidAmount) > 0) {
      const invPayments = payments.filter(
        (p) => (p.invoiceId === inv._id || p.invoiceId === inv.invoiceNumber) && p.entityType === 'CUSTOMER'
      );
      if (invPayments.length > 0) {
        invPayments.forEach((p) => {
          const diff = getDayDiff(p.paymentDate, inv.invoiceDate);
          if (diff !== null && diff >= 0) {
            paidDaysList.push(diff);
          }
        });
      } else if (inv.paymentStatus === 'PAID') {
        const finishDate = inv.updatedAt ? inv.updatedAt.slice(0, 10) : inv.invoiceDate;
        const diff = getDayDiff(finishDate, inv.invoiceDate);
        if (diff !== null && diff >= 0) {
          paidDaysList.push(diff);
        }
      }
    }
  });

  const avgDaysToPay = paidDaysList.length > 0
    ? Math.round(paidDaysList.reduce((acc, d) => acc + d, 0) / paidDaysList.length)
    : null;

  const filteredInvoices = countryInvoices.filter((inv) => {
    if (statusFilter === 'ALL') return true;
    if (inv.paymentStatus === 'CANCELLED') return false;
    const outstanding = Number(inv.outstandingAmount) || 0;
    const diffDays = getDayDiff(inv.dueDate, todayStr);

    if (statusFilter === 'OUTSTANDING') return outstanding > 0;
    if (statusFilter === 'DUE_TODAY') return outstanding > 0 && diffDays === 0;
    if (statusFilter === 'DUE_30') return outstanding > 0 && diffDays !== null && diffDays > 0 && diffDays <= 30;
    if (statusFilter === 'OVERDUE') return outstanding > 0 && ((diffDays !== null && diffDays < 0) || inv.paymentStatus === 'OVERDUE');
    if (statusFilter === 'REFUNDED') return inv.paymentStatus === 'REFUNDED';
    if (statusFilter === 'CREDIT') return inv.paymentStatus === 'CREDIT';
    if (statusFilter === 'HOLD') return inv.quotePaymentStatus === 'HOLD';
    if (statusFilter === 'REFUND_PROCESS') return inv.quotePaymentStatus === 'REFUND_PROCESS';
    if (statusFilter === 'OPEN_TICKET') return inv.quotePaymentStatus === 'OPEN_TICKET';
    if (statusFilter === 'PAID') return inv.quotePaymentStatus === 'PAID' || inv.paymentStatus === 'PAID' || outstanding <= 0;
    if (statusFilter === 'PARTLY_PAID') return inv.quotePaymentStatus === 'PARTLY_PAID' || inv.paymentStatus === 'PARTIALLY_PAID' || (Number(inv.paidAmount) > 0 && outstanding > 0);
    if (statusFilter === 'DUE') return outstanding > 0 && inv.paymentStatus !== 'REFUNDED' && inv.paymentStatus !== 'CREDIT' && inv.quotePaymentStatus !== 'PAID';
    return true;
  });

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        {/* Top Slide-down Notification Popup */}
        {notification && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 animate-in fade-in slide-in-from-top-4">
            <div className="flex items-center space-x-2 px-5 py-3 bg-emerald-600 text-white font-semibold text-xs rounded-2xl shadow-xl shadow-emerald-600/30 border border-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notification}</span>
            </div>
          </div>
        )}

        <main className={`${'p-4 sm:p-5 space-y-3'} flex-1 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]`}>
          {!viewInvoice && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Receipt className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Invoice Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Company unique prefix numbering ({selectedCompany?.prefixes?.invoice || 'INV'}), payments, and branded PDFs
              </p>
            </div>

            <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto shrink-0">
              {!viewInvoice && selectedInvoiceIds.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={bulkDownloading}
                    onClick={handleBulkDownloadCombinedPDF}
                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>{bulkDownloading ? 'Preparing...' : `Download 1 PDF (${selectedInvoiceIds.length})`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={bulkDownloading}
                    onClick={handleBulkDownloadZip}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>{bulkDownloading ? 'Preparing...' : `Download ZIP (${selectedInvoiceIds.length})`}</span>
                  </button>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      disabled={bulkDownloading}
                      onClick={handleBulkDeleteInvoices}
                      className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete ({selectedInvoiceIds.length})</span>
                    </button>
                  )}
                </>
              )}
              <button
                onClick={() => router.push('/sales/quotations/new?mode=invoice')}
                className="px-2.5 py-1.5 bg-sky-500 hover:bg-sky-600 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm shadow-sky-500/20 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>New Invoice</span>
              </button>
              <button
                onClick={handleExportExcel}
                className="px-2.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span>Export Excel</span>
              </button>
            </div>
          </div>
          )}

          {/* 5 Invoice KPI Summary Cards (hidden when an invoice detail view is open) */}
          {!viewInvoice && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-stretch">
            {/* 1. Total Outstanding Receivables */}
            <div
              onClick={() => setStatusFilter(statusFilter === 'OUTSTANDING' ? 'ALL' : 'OUTSTANDING')}
              className={`glass-card h-full min-w-0 w-full flex flex-col justify-between p-4 rounded-2xl space-y-1.5 cursor-pointer transition border-l-4 border-l-amber-500 hover:shadow-md ${
                statusFilter === 'OUTSTANDING' ? 'ring-2 ring-amber-500 bg-amber-500/5' : ''
              }`}
              title="Click to filter outstanding invoices"
            >
              <div className="flex justify-between items-center gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-0">
                <span className="truncate">Total Outstanding</span>
                <DollarSign className="w-4 h-4 text-amber-500 shrink-0" />
              </div>
              <div suppressHydrationWarning className="text-lg xl:text-xl font-extrabold text-amber-600 dark:text-amber-400 font-mono whitespace-nowrap truncate">
                {countryFilter === 'ALL' ? '\u00A0' : `${currency} ${isMounted ? totalOutstanding.toLocaleString() : '0'}`}
              </div>
              <div suppressHydrationWarning className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {countryFilter === 'ALL' ? '\u00A0' : `${isMounted ? unpaidInvoicesCount : 0} unpaid invoice${unpaidInvoicesCount === 1 ? '' : 's'}`}
              </div>
            </div>

            {/* 2. Due Today */}
            <div
              onClick={() => setStatusFilter(statusFilter === 'DUE_TODAY' ? 'ALL' : 'DUE_TODAY')}
              className={`glass-card h-full min-w-0 w-full flex flex-col justify-between p-4 rounded-2xl space-y-1.5 cursor-pointer transition border-l-4 border-l-sky-500 hover:shadow-md ${
                statusFilter === 'DUE_TODAY' ? 'ring-2 ring-sky-500 bg-sky-500/5' : ''
              }`}
              title="Click to filter invoices due today"
            >
              <div className="flex justify-between items-center gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-0">
                <span className="truncate">Due Today</span>
                <Clock className="w-4 h-4 text-sky-500 shrink-0" />
              </div>
              <div suppressHydrationWarning className="text-lg xl:text-xl font-extrabold text-sky-600 dark:text-sky-400 font-mono whitespace-nowrap truncate">
                {countryFilter === 'ALL' ? '\u00A0' : `${currency} ${isMounted ? dueTodayAmount.toLocaleString() : '0'}`}
              </div>
              <div suppressHydrationWarning className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {countryFilter === 'ALL' ? '\u00A0' : `${isMounted ? dueTodayCount : 0} invoice${dueTodayCount === 1 ? '' : 's'} due today`}
              </div>
            </div>

            {/* 3. Due within 30 days */}
            <div
              onClick={() => setStatusFilter(statusFilter === 'DUE_30' ? 'ALL' : 'DUE_30')}
              className={`glass-card h-full min-w-0 w-full flex flex-col justify-between p-4 rounded-2xl space-y-1.5 cursor-pointer transition border-l-4 border-l-indigo-500 hover:shadow-md ${
                statusFilter === 'DUE_30' ? 'ring-2 ring-indigo-500 bg-indigo-500/5' : ''
              }`}
              title="Click to filter invoices due within 30 days"
            >
              <div className="flex justify-between items-center gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-0">
                <span className="truncate">Due Within 30 Days</span>
                <Calendar className="w-4 h-4 text-indigo-500 shrink-0" />
              </div>
              <div suppressHydrationWarning className="text-lg xl:text-xl font-extrabold text-indigo-600 dark:text-indigo-400 font-mono whitespace-nowrap truncate">
                {countryFilter === 'ALL' ? '\u00A0' : `${currency} ${isMounted ? dueWithin30Amount.toLocaleString() : '0'}`}
              </div>
              <div suppressHydrationWarning className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {countryFilter === 'ALL' ? '\u00A0' : `${isMounted ? dueWithin30Count : 0} upcoming invoice${dueWithin30Count === 1 ? '' : 's'}`}
              </div>
            </div>

            {/* 4. Overdue Invoices */}
            <div
              onClick={() => setStatusFilter(statusFilter === 'OVERDUE' ? 'ALL' : 'OVERDUE')}
              className={`glass-card h-full min-w-0 w-full flex flex-col justify-between p-4 rounded-2xl space-y-1.5 cursor-pointer transition border-l-4 border-l-rose-500 hover:shadow-md ${
                statusFilter === 'OVERDUE' ? 'ring-2 ring-rose-500 bg-rose-500/5' : ''
              }`}
              title="Click to filter overdue invoices"
            >
              <div className="flex justify-between items-center gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-0">
                <span className="truncate">Overdue Invoices</span>
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              </div>
              <div suppressHydrationWarning className="text-lg xl:text-xl font-extrabold text-rose-600 dark:text-rose-400 font-mono whitespace-nowrap truncate">
                {countryFilter === 'ALL' ? '\u00A0' : `${currency} ${isMounted ? overdueAmount.toLocaleString() : '0'}`}
              </div>
              <div suppressHydrationWarning className={`text-[11px] truncate ${overdueCount > 0 ? 'text-rose-500 font-semibold' : 'text-slate-500 dark:text-slate-400'}`}>
                {countryFilter === 'ALL' ? '\u00A0' : `${isMounted ? overdueCount : 0} invoice${overdueCount === 1 ? '' : 's'} overdue`}
              </div>
            </div>

            {/* 5. Average No. of days for getting paid */}
            <div
              className="glass-card h-full min-w-0 w-full flex flex-col justify-between p-4 rounded-2xl space-y-1.5 border-l-4 border-l-emerald-500"
            >
              <div className="flex justify-between items-center gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider min-w-0">
                <span className="truncate">Avg. Days to Pay</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              </div>
              <div className="text-lg xl:text-xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono whitespace-nowrap truncate">
                {countryFilter === 'ALL' ? '\u00A0' : (avgDaysToPay !== null ? `${avgDaysToPay} Days` : '0 Days')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {countryFilter === 'ALL' ? '\u00A0' : (paidDaysList.length > 0 ? `Based on ${paidDaysList.length} payment${paidDaysList.length === 1 ? '' : 's'}` : 'Avg. collection speed')}
              </div>
            </div>
          </div>
          )}

          {/* Country Filter Selector (hidden when an invoice is open so everything lifts up) */}
          {!viewInvoice && (
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'ALL', label: 'All Countries', prefix: 'ALL', country: 'All' },
              { id: 'Sweden', label: 'Sweden', prefix: 'SV', code: 'SE', country: 'Sweden' },
              { id: 'Denmark', label: 'Denmark', prefix: 'DK', code: 'DK', country: 'Denmark' },
              { id: 'Italy', label: 'Italy', prefix: 'IT', code: 'IT', country: 'Italy' },
              { id: 'Sri Lanka', label: 'Sri Lanka', prefix: 'SL', code: 'LK', country: 'Sri Lanka' },
            ].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCountryFilter(c.id);
                  setViewInvoice(null);
                  setEmailMode(false);
                  setCustomerViewMode(false);
                }}
                className={`h-8 px-3 rounded-xl text-xs font-semibold flex items-center space-x-2 transition cursor-pointer border shadow-2xs ${
                  countryFilter === c.id
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sky-500/20'
                    : 'bg-white dark:bg-slate-900/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                {c.id === 'ALL' ? (
                  <Globe className="w-3.5 h-3.5" />
                ) : (
                  <CountryFlag country={c.country} code={c.code} size="sm" />
                )}
                <span>{c.label}</span>
                {c.prefix !== 'ALL' && (
                  <span
                    className={`px-1.5 py-0.2 rounded font-mono text-[10px] font-bold ${
                      countryFilter === c.id
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {c.prefix}
                  </span>
                )}
              </button>
            ))}

            <div className="ml-auto flex items-center gap-2 shrink-0">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-sky-500 cursor-pointer shadow-xs"
                title="Filter invoices by status"
              >
                <option value="ALL">All Statuses</option>
                <option value="PAID">Paid</option>
                <option value="DUE">Due</option>
                <option value="PARTLY_PAID">Balance (Partly Paid)</option>
                <option value="HOLD">Hold</option>
                <option value="OPEN_TICKET">Open Ticket</option>
                <option value="REFUND_PROCESS">Refund Process</option>
                <option value="REFUNDED">Refunded</option>
                <option value="CREDIT">Credit</option>
                <option value="OVERDUE">Overdue</option>
              </select>
            </div>
          </div>
          )}

          {!viewInvoice && statusFilter !== 'ALL' && (
            <div className="flex items-center justify-between bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/50 px-4 py-2.5 rounded-xl text-xs text-sky-800 dark:text-sky-300">
              <span className="font-semibold">
                Filtered view: {statusFilter.replace('_', ' ')} invoices ({filteredInvoices.length})
              </span>
              <button
                onClick={() => setStatusFilter('ALL')}
                className="text-[11px] font-bold hover:underline flex items-center space-x-1 cursor-pointer"
              >
                <span>Clear Filter</span>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* View Mode: Split Master-Detail View when an invoice is clicked, or Full Table View */}
          {viewInvoice ? (
            <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:h-[calc(100vh-105px)]">
              {/* Left Column: Compact All Invoices List */}
              <div className="w-full lg:w-60 xl:w-64 glass-card rounded-2xl overflow-hidden shrink-0 flex flex-col max-h-[380px] lg:max-h-none lg:h-full shadow-sm border border-slate-200 dark:border-slate-800">
                <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950/70 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-xs text-slate-900 dark:text-white">All Invoices</span>
                    <span className="text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 px-2 py-0.5 rounded-full border border-sky-500/20">
                      {filteredInvoices.length}
                    </span>
                  </div>
                  <button
                    onClick={() => setViewInvoice(null)}
                    className="text-xs text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    <span>Table View</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 flex-1">
                  {filteredInvoices.map((inv) => {
                    const isActive = viewInvoice._id === inv._id;
                    const cust = customers.find((c) => c.customerId === inv.customerId || c._id === inv.customerId);
                    const custName = cust?.displayName || cust?.fullName || inv.customerName || inv.customerId || 'Customer';
                    const isPaid = inv.paymentStatus === 'PAID' || inv.outstandingAmount <= 0;

                    return (
                      <div
                        key={inv._id}
                        onClick={() => handleOpenViewInvoice(inv)}
                        style={{
                          borderLeftWidth: '4px',
                          borderLeftStyle: 'solid',
                          borderLeftColor: isActive ? '#0284c7' : 'transparent',
                        }}
                        className={`p-3.5 transition cursor-pointer ${
                          isActive
                            ? 'bg-sky-100/90 dark:bg-sky-900/50 ring-1 ring-inset ring-sky-300 dark:ring-sky-700 shadow-sm'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex justify-between items-start mb-1">
                          <span className="font-bold text-xs text-slate-900 dark:text-white truncate max-w-[190px]">
                            {custName}
                          </span>
                          <span className="font-mono font-bold text-xs text-slate-900 dark:text-white shrink-0 ml-2">
                            {inv.currency} {Number(inv.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          <span className="font-bold text-sky-600 dark:text-sky-400">{inv.invoiceNumber}</span>
                          <span>•</span>
                          <span>{inv.invoiceDate}</span>
                          {(() => {
                            const invPnr = extractPNR(inv);
                            return invPnr !== '-' ? (
                              <>
                                <span>•</span>
                                <span className="font-mono font-bold">{invPnr}</span>
                              </>
                            ) : null;
                          })()}
                        </div>
                        <div className="flex items-center justify-between mt-2 pt-1">
                          <div className="flex items-center space-x-2">
                            {!(isPaid || inv.quotePaymentStatus === 'PAID') && (
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                  inv.paidAmount > 0
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {inv.paymentStatus === 'PARTIALLY_PAID' || (inv.paidAmount > 0 && inv.outstandingAmount > 0) ? 'BALANCE' : 'DUE'}
                              </span>
                            )}
                          </div>
                          {Array.isArray(inv.attachments) && inv.attachments.length > 0 && (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-600 dark:text-sky-400"
                              title={`${inv.attachments.length} attachment(s)`}
                            >
                              <Paperclip className="w-3.5 h-3.5" />
                              <span>{inv.attachments.length}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Zoho-Style Invoice Preview & Actions Panel */}
              <div className="flex-1 min-w-0 flex flex-col gap-4 lg:h-full">
                {/* Top Action Bar (Fixed at Top) */}
                <div className="shrink-0 bg-white dark:bg-slate-950 px-3 py-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-nowrap items-center justify-between gap-2 overflow-x-auto">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <h2 className="text-base font-black font-mono text-slate-900 dark:text-white whitespace-nowrap">
                      {viewInvoice.invoiceNumber}
                    </h2>
                    {viewInvoice.paymentStatus === 'REFUNDED' ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-700 whitespace-nowrap">
                        REFUNDED
                      </span>
                    ) : viewInvoice.paymentStatus === 'CREDIT' ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 border border-indigo-300 dark:border-indigo-700 whitespace-nowrap">
                        CREDIT
                      </span>
                    ) : viewInvoice.paidAmount > 0 && viewInvoice.outstandingAmount > 0 ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700 flex items-center space-x-1 whitespace-nowrap">
                        <Clock className="w-3 h-3" />
                        <span>BALANCE</span>
                      </span>
                    ) : !(viewInvoice.paymentStatus === 'PAID' || viewInvoice.outstandingAmount <= 0 || viewInvoice.quotePaymentStatus === 'PAID') ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700 whitespace-nowrap">
                        DUE
                      </span>
                    ) : null}
                  </div>

                  {/* Actions Right Buttons */}
                  <div className="flex flex-nowrap items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => router.push(`/sales/quotations/new?mode=invoice&invoiceId=${viewInvoice._id}`)}
                      className="px-2 py-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px] rounded-lg flex items-center space-x-1 transition cursor-pointer whitespace-nowrap"
                    >
                      <Edit3 className="w-3 h-3 text-sky-500" />
                      <span>Edit Invoice</span>
                    </button>

                    {viewInvoice.outstandingAmount > 0 && (
                      <button
                        type="button"
                        onClick={() => openPaymentModal(viewInvoice)}
                        className="px-2 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-[11px] rounded-lg shadow-sm transition inline-flex items-center space-x-1 cursor-pointer whitespace-nowrap"
                      >
                        <CreditCard className="w-3 h-3" />
                        <span>Record Payment</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleEmailPDF(viewInvoice)}
                      disabled={sendingEmailId === viewInvoice._id}
                      className="px-2 py-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px] rounded-lg flex items-center space-x-1 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {sendingEmailId === viewInvoice._id ? (
                        <Loader2 className="w-3 h-3 animate-spin text-sky-500" />
                      ) : (
                        <Mail className="w-3 h-3 text-sky-500" />
                      )}
                      <span>Send Email</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadPDF(viewInvoice)}
                      className="px-2 py-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px] rounded-lg flex items-center space-x-1 transition cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                      <span>PDF / Print</span>
                    </button>

                    <label
                      className="relative p-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl transition cursor-pointer"
                      title="Upload Attachment (JPG, PNG, PDF)"
                    >
                      <Paperclip className="w-3.5 h-3.5 text-sky-500" />
                      {Array.isArray(viewInvoice.attachments) && viewInvoice.attachments.length > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-sky-500 text-white text-[9px] font-bold flex items-center justify-center">
                          {viewInvoice.attachments.length}
                        </span>
                      )}
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                        onChange={handleUploadInvoiceAttachment}
                        disabled={uploadingAttachment}
                        className="hidden"
                      />
                    </label>

                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          handleDeleteInvoice(viewInvoice._id, viewInvoice.invoiceNumber);
                          setViewInvoice(null);
                        }}
                        className="p-1.5 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 rounded-xl transition cursor-pointer"
                        title="Delete Invoice"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setViewInvoice(null)}
                      className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl transition cursor-pointer"
                      title="Close Preview"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Independent Scrollable Document & Summary Area */}
                <div ref={detailScrollRef} className="flex-1 overflow-y-auto space-y-4 pr-1">
                {paymentModalOpen && selectedInvoice ? (
                  <div className="glass-card rounded-2xl p-6 space-y-4 border border-slate-200 dark:border-slate-800 max-w-xl">
                    <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                        <CreditCard className="w-4 h-4 text-sky-500" />
                        <span>Record Payment for {selectedInvoice.invoiceNumber}</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => setPaymentModalOpen(false)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer flex items-center space-x-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Back</span>
                      </button>
                    </div>
                    {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">{error}</div>}
                    <form onSubmit={handleRecordPayment} className="space-y-3">
                      {selectedInvoice.currency !== branchCurrency && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Payment Amount ({selectedInvoice.currency}) *
                          </label>
                          <input
                            type="number"
                            required
                            min="0.01"
                            max={selectedInvoice.outstandingAmount}
                            step="any"
                            placeholder={`Enter amount in ${selectedInvoice.currency}`}
                            value={paymentAmountInput}
                            onChange={(e) => {
                              setPaymentAmountInput(e.target.value);
                              setPaymentAmount(parseFloat(e.target.value) || 0);
                            }}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-sky-600 dark:text-sky-400 font-mono font-bold"
                          />
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                            Outstanding Balance: {selectedInvoice.currency} {selectedInvoice.outstandingAmount.toLocaleString()}
                          </div>
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Amount Received ({branchCurrency}) *
                        </label>
                        <input
                          type="number"
                          required
                          min="0.01"
                          max={selectedInvoice.currency === branchCurrency ? selectedInvoice.outstandingAmount : undefined}
                          step="any"
                          placeholder={`Enter amount received in ${branchCurrency}`}
                          value={paymentReceivedInput}
                          onChange={(e) => {
                            setPaymentReceivedInput(e.target.value);
                            if (selectedInvoice.currency === branchCurrency) {
                              setPaymentAmountInput(e.target.value);
                              setPaymentAmount(parseFloat(e.target.value) || 0);
                            }
                          }}
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono font-bold"
                        />
                        {selectedInvoice.currency === branchCurrency && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                            Outstanding Balance: {branchCurrency} {selectedInvoice.outstandingAmount.toLocaleString()}
                          </div>
                        )}
                        {selectedInvoice?.currency && selectedInvoice.currency !== branchCurrency && paymentAmount > 0 && (parseFloat(paymentReceivedInput) || 0) > 0 && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-mono">
                            Exchange rate: 1 {selectedInvoice.currency} = {((parseFloat(paymentReceivedInput) || 0) / paymentAmount).toFixed(2)} {branchCurrency}
                          </div>
                        )}
                        <div className="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                          Paid in {branchCurrency}: {branchCurrency} {(parseFloat(paymentReceivedInput) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Payment Date *</label>
                          <input
                            type="date"
                            required
                            value={paymentDate}
                            onChange={(e) => setPaymentDate(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Payment Method</label>
                          <select
                            value={paymentMethod}
                            onChange={(e: any) => setPaymentMethod(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                          >
                            <option value="SWISH">Swish</option>
                            <option value="BANKGIRO">Bankgiro</option>
                            <option value="BANK_TRANSFER">Bank Transfer</option>
                            <option value="PAYMENT_LINK_NEXI">Payment Link - Nexi</option>
                            <option value="PAYMENT_LINK_RV">Payment Link - RV</option>
                            <option value="IBAN_TRANSFER">IBAN-Transfer</option>
                            <option value="OTHER">Other</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Bank Reference / Ref #</label>
                        <input
                          type="text"
                          placeholder="e.g. SEB-PAY-98765"
                          value={referenceNumber}
                          onChange={(e) => setReferenceNumber(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setPaymentModalOpen(false)}
                          className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl transition cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={recording}
                          className="px-5 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 transition cursor-pointer disabled:opacity-50"
                        >
                          {recording ? 'Processing...' : 'Submit Payment'}
                        </button>
                      </div>
                    </form>
                  </div>
                ) : emailMode ? (
                  <InlineEmailComposer
                    documentLabel={viewInvoice.invoiceNumber || 'Invoice'}
                    documentFilename={`${viewInvoice.invoiceNumber || 'Invoice'}.pdf`}
                    defaultTo={(() => {
                      const cust = customers.find(
                        (c) =>
                          c.customerId === viewInvoice.customerId ||
                          c._id === viewInvoice.customerId ||
                          (viewInvoice.customerName &&
                            (c.displayName === viewInvoice.customerName || c.fullName === viewInvoice.customerName))
                      );
                      const isValid = (e?: string) => Boolean(e && e.includes('@') && e !== 'customer@season.local');
                      if (isValid(cust?.email)) return cust.email;
                      if (isValid(viewInvoice.customerEmail)) return viewInvoice.customerEmail;
                      return '';
                    })()}
                    defaultSubject={`E-TICKET / RECEIPT - ${selectedCompany?.name || 'Season Travels Scandic'}`}
                    sending={sendingEmailId === viewInvoice._id}
                    onBack={() => setEmailMode(false)}
                    onSend={handleSubmitInvoiceEmail}
                  />
                ) : customerViewMode ? (() => {
                  const cust = customers.find(
                    (c) =>
                      c.customerId === viewInvoice.customerId ||
                      c._id === viewInvoice.customerId ||
                      (viewInvoice.customerName &&
                        (c.displayName === viewInvoice.customerName || c.fullName === viewInvoice.customerName))
                  );
                  const custName = cust?.displayName || cust?.fullName || viewInvoice.customerName || 'Customer';
                  const custEmail = cust?.email || viewInvoice.customerEmail || viewInvoiceQuote?.customerEmail;
                  const custPhone = cust?.mobile || cust?.phone || viewInvoice.customerMobile || viewInvoiceQuote?.customerMobile;
                  return (
                    <InlineCustomerSummary
                      companyId={selectedCompany?._id || ''}
                      customerId={viewInvoice.customerId}
                      customerName={custName}
                      customerEmail={custEmail}
                      customerPhone={custPhone}
                      currency={viewInvoice.currency}
                      customerRecord={cust}
                      onBack={() => setCustomerViewMode(false)}
                      onCustomerUpdated={(updated) => {
                        const nextName = updated.displayName || updated.fullName;
                        setCustomers((prev) =>
                          prev.some((c) => c._id === updated._id)
                            ? prev.map((c) => (c._id === updated._id ? updated : c))
                            : [...prev, updated]
                        );
                        setInvoices((prev) =>
                          prev.map((inv) =>
                            inv.customerId === updated.customerId || inv._id === viewInvoice._id
                              ? {
                                  ...inv,
                                  customerName: nextName || inv.customerName,
                                  customerEmail: updated.email ?? inv.customerEmail,
                                  customerMobile: updated.mobile ?? inv.customerMobile,
                                }
                              : inv
                          )
                        );
                        setViewInvoice((prev: any) =>
                          prev
                            ? {
                                ...prev,
                                customerName: nextName || prev.customerName,
                                customerEmail: updated.email ?? prev.customerEmail,
                                customerMobile: updated.mobile ?? prev.customerMobile,
                              }
                            : prev
                        );
                      }}
                    />
                  );
                })() : (
                <>

                {/* Payments Received Banner (as in reference image) */}
                {(() => {
                  const invPayments = payments.filter((p: any) => p.invoiceId === viewInvoice._id);
                  if (invPayments.length === 0 && !viewInvoice.paidAmount) return null;
                  const payCount = invPayments.length || (viewInvoice.paidAmount > 0 ? 1 : 0);

                  return (
                    <div className="bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 rounded-2xl p-3.5 space-y-2 text-xs text-sky-900 dark:text-sky-200">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2 font-bold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span>Payments Received ({payCount})</span>
                        </div>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          Total Settled: {viewInvoice.currency} {Number(viewInvoice.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          {viewInvoice.currency !== branchCurrency && invPayments.some((p: any) => Number(p.baseAmount) > 0) && (
                            <span className="ml-1.5 text-slate-600 dark:text-slate-300">
                              ({invPayments[0]?.baseCurrency || branchCurrency} {invPayments.reduce((s: number, p: any) => s + (Number(p.baseAmount) || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })})
                            </span>
                          )}
                        </span>
                      </div>
                      {invPayments.length > 0 && (
                        <div className="divide-y divide-sky-200/70 dark:divide-sky-800/50 pt-1">
                          {invPayments.map((p: any) => {
                            const payBaseCurr = p.baseCurrency || branchCurrency;
                            return (
                            <div key={p._id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                              <div className="flex flex-wrap items-center gap-x-2">
                                <span className="font-mono font-semibold">{p.paymentNumber}</span>
                                <span className="text-slate-500 dark:text-slate-400">({p.paymentDate} • {p.paymentMethod})</span>
                                {p.currency && p.currency !== payBaseCurr && Number(p.exchangeRate) > 0 && (
                                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300">
                                    Rate ({p.paymentDate}): 1 {p.currency} = {Number(p.exchangeRate).toFixed(2)} {payBaseCurr}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center space-x-2 shrink-0">
                                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                  {p.currency && p.currency !== payBaseCurr && Number(p.baseAmount) > 0
                                    ? `${payBaseCurr} ${Number(p.baseAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })} (${p.currency} ${Number(p.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })})`
                                    : `${p.currency || viewInvoice.currency} ${Number(p.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePayment(p._id)}
                                  className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                                  title="Delete mistaken payment"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Full White Document Paper (Reference Image Layout) */}
                <div className="relative bg-white text-slate-900 rounded-2xl shadow-lg border border-slate-200 p-8 sm:p-12 max-w-4xl mx-auto overflow-hidden font-sans">
                  {/* Diagonal Green "Paid" Ribbon Stamp (Matching Image 3) */}
                  {(viewInvoice.paymentStatus === 'PAID' || viewInvoice.outstandingAmount <= 0) && (
                    <div className="absolute top-0 left-0 w-36 h-36 overflow-hidden pointer-events-none z-10">
                      <div className="bg-emerald-500 text-white font-bold text-xs uppercase tracking-widest py-1.5 text-center transform -rotate-45 -translate-x-10 translate-y-7 shadow-md w-48">
                        Paid
                      </div>
                    </div>
                  )}

                  {/* Document Header */}
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b border-slate-200 pb-8">
                    {/* Company Address Block */}
                    <div className="text-xs text-slate-600 space-y-1 max-w-md">
                      <div className="font-bold text-slate-900 text-sm">Season Travels</div>
                      <div>Sweden, Denmark, Italy, UAE and Sri Lanka</div>
                      <div>Njalsgade 21F, 2 Copenhagen S 2300</div>
                      <div className="font-mono">eu@seasontravels.com</div>
                      <div className="font-mono">+46 737887845 &nbsp; +39 0599127871</div>
                    </div>

                    {/* Order No & Balance Due Header */}
                    <div className="text-right space-y-2 shrink-0">
                      <div className="font-mono font-black text-slate-900 text-sm">
                        ORDER NO : {viewInvoice.invoiceNumber}
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block uppercase font-bold tracking-wider">Balance Due</span>
                        <span className="text-lg font-black font-mono text-slate-900">
                          {viewInvoice.currency} {Number(viewInvoice.outstandingAmount ?? (viewInvoice.totalAmount - (viewInvoice.paidAmount || 0))).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bill To & Meta Section */}
                  {(() => {
                    const cust = customers.find((c) => c.customerId === viewInvoice.customerId || c._id === viewInvoice.customerId);
                    const custName = cust?.displayName || cust?.fullName || viewInvoice.customerName || viewInvoice.customerId || 'Customer';
                    const custEmail = cust?.email || viewInvoice.customerEmail || viewInvoiceQuote?.customerEmail;
                    const custPhone = cust?.mobile || cust?.phone || viewInvoice.customerMobile || viewInvoiceQuote?.customerMobile;
                    const rawBookingRef = extractPNR(viewInvoice, viewInvoiceQuote);
                    const bookingRef = rawBookingRef === '-' ? 'HOLD' : rawBookingRef;
                    const salesPerson = viewInvoice.salesperson || viewInvoiceQuote?.salesperson || 'Sheron';
                    const subject = viewInvoice.subject || viewInvoiceQuote?.subject;

                    return (
                      <div className="py-6 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                        {/* Left: Bill To */}
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Bill To</span>
                          <button
                            type="button"
                            onClick={() => setCustomerViewMode(true)}
                            className="font-bold text-sky-600 hover:underline text-sm text-left cursor-pointer"
                            title="View Customer Summary"
                          >
                            {custName}
                          </button>
                          {custEmail && <div className="text-slate-600 font-mono">{custEmail}</div>}
                          {custPhone && <div className="text-slate-600 font-mono">{custPhone}</div>}

                          {subject && (
                            <div className="pt-3">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">SUBJECT :</span>
                              <span className="font-bold text-slate-800 text-xs">{subject}</span>
                            </div>
                          )}
                        </div>

                        {/* Right: Date, Booking Ref, Sales Person */}
                        <div className="grid grid-cols-[auto_170px] items-center gap-x-4 gap-y-2.5 text-xs font-mono justify-start sm:justify-end">
                          <span className="text-slate-500 text-right">DATE :</span>
                          <span className="font-bold text-slate-900 text-left">{viewInvoice.invoiceDate}</span>
                          <span className="text-slate-600 font-bold text-right whitespace-nowrap">BOOKING RF. :</span>
                          <div className="w-[170px] h-7 flex items-center">
                            {editingBookingRef ? (
                              <span className="inline-flex items-center gap-1.5 w-full">
                                <input
                                  type="text"
                                  value={bookingRefDraft}
                                  onChange={(e) => setBookingRefDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveBookingRef();
                                    } else if (e.key === 'Escape') {
                                      setEditingBookingRef(false);
                                    }
                                  }}
                                  autoFocus
                                  placeholder="Enter PNR / Ref"
                                  className="w-24 px-2 py-0.5 text-sm font-mono font-bold border border-sky-400 rounded-md bg-white text-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={handleSaveBookingRef}
                                  className="px-2 py-0.5 bg-sky-500 hover:bg-sky-600 text-white rounded-md text-xs font-bold cursor-pointer shrink-0"
                                >
                                  Save
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setBookingRefDraft(bookingRef === '-' ? 'HOLD' : bookingRef);
                                  setEditingBookingRef(true);
                                }}
                                className="text-sm font-extrabold tracking-wide text-slate-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2.5 py-0.5 rounded-md text-left cursor-pointer inline-flex items-center gap-1.5 transition"
                                title="Click to enter or update Booking Ref"
                              >
                                <span>{bookingRef}</span>
                                <Edit3 className="w-3.5 h-3.5 text-sky-600" />
                              </button>
                            )}
                          </div>
                          <span className="text-slate-500 text-right">SALES PERSON :</span>
                          <span className="font-bold text-slate-900 text-left">{salesPerson}</span>
                          <span className="text-slate-500 text-right">STATUS :</span>
                          <span className="font-bold text-slate-900 text-left">
                            {viewInvoice.paymentStatus === 'CREDIT'
                              ? 'CREDIT'
                              : viewInvoice.paymentStatus === 'PAID' || viewInvoice.outstandingAmount <= 0 || viewInvoice.quotePaymentStatus === 'PAID'
                              ? 'PAID'
                              : viewInvoice.quotePaymentStatus === 'HOLD'
                              ? 'HOLD'
                              : viewInvoice.quotePaymentStatus === 'REFUND_PROCESS'
                              ? 'REFUND PROCESS'
                              : viewInvoice.quotePaymentStatus === 'OPEN_TICKET'
                              ? 'OPEN TICKET'
                              : viewInvoice.quotePaymentStatus === 'PARTLY_PAID' || viewInvoice.paymentStatus === 'PARTIALLY_PAID' || (viewInvoice.paidAmount > 0 && viewInvoice.outstandingAmount > 0)
                              ? 'PARTLY PAID'
                              : 'DUE'}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Items Table */}
                  {(() => {
                    const items = (viewInvoice.items && viewInvoice.items.length > 0 && viewInvoice.items[0].description)
                      ? viewInvoice.items
                      : (viewInvoiceQuote?.items && viewInvoiceQuote.items.length > 0)
                      ? viewInvoiceQuote.items
                      : (viewInvoice.items || []);

                    return (
                      <div className="py-6 border-b border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="bg-slate-800 text-white uppercase text-[10px] tracking-wider">
                              <th className="p-3 rounded-l-lg">Item Details</th>
                              <th className="p-3 text-right">Quantity</th>
                              <th className="p-3 text-right">Rate</th>
                              <th className="p-3 text-right rounded-r-lg">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(() => {
                              const getItemCode = (it: any) => {
                                const nameKey = String(it.airlineName || it.itemName || '').trim().toUpperCase();
                                const firstTok = (nameKey.split(/[\s\-_/]+/)[0] || '').trim().toUpperCase();
                                return String(it.airlineCode || (it.flightNumber ? it.flightNumber.slice(0, 2) : '') || (/^[A-Z0-9]{2}$/.test(firstTok) ? firstTok : '')).trim().toUpperCase();
                              };
                              const getItemLogo = (it: any) => {
                                const direct = it.imageUrl || it.logoUrl;
                                if (direct) return direct;
                                const nameKey = String(it.airlineName || it.itemName || '').trim().toUpperCase();
                                const codeKey = getItemCode(it);
                                return itemLogosMap[nameKey] || itemLogosMap[codeKey] || (codeKey ? getAirlineLogoUrl(codeKey) : '');
                              };
                              const anyHasLogo = items.some((x: any) => Boolean(getItemLogo(x)));
                              return items.map((it: any, i: number) => {
                                const airlineCode = it.airlineCode || (it.flightNumber ? it.flightNumber.slice(0, 2) : '');
                                const logoSrc = getItemLogo(it);

                                return (
                                  <tr key={i} className="hover:bg-slate-50/50">
                                    <td className="p-3.5 space-y-1.5 align-top">
                                      <div className="flex items-start space-x-3">
                                        {anyHasLogo && (
                                          <div className="w-10 h-7 flex items-center justify-center shrink-0">
                                            {logoSrc ? (
                                              <img
                                                src={logoSrc}
                                                alt={it.airlineName || 'Logo'}
                                                className="max-w-full max-h-full object-contain"
                                                onError={(e) => {
                                                  const imgEl = e.currentTarget;
                                                  const codeKey = getItemCode(it);
                                                  const fallback = codeKey ? getAirlineLogoUrl(codeKey) : '';
                                                  if (fallback && imgEl.src !== fallback && !imgEl.dataset.retried) {
                                                    imgEl.dataset.retried = '1';
                                                    imgEl.src = fallback;
                                                    return;
                                                  }
                                                  imgEl.style.display = 'none';
                                                }}
                                              />
                                            ) : null}
                                          </div>
                                        )}
                                        <div className="flex-1 min-w-0 space-y-1.5">
                                          <div className="flex items-center space-x-2">
                                            <span className="font-bold text-slate-900 text-[11px]">
                                              {it.airlineName || it.itemName || 'Item'} {airlineCode ? `(${airlineCode})` : ''}
                                            </span>
                                            {it.flightNumber && (
                                              <span className="font-mono text-sky-600 font-bold text-[11px]">
                                                {it.flightNumber}
                                              </span>
                                            )}
                                          </div>

                                          {it.description && (
                                            <div className="bg-slate-50 p-2 rounded-lg font-mono text-[11px] text-slate-700 whitespace-pre-line leading-relaxed">
                                              {it.description}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                  <td className="p-3.5 text-right font-mono text-slate-700 align-top">{it.quantity || 1}</td>
                                  <td className="p-3.5 text-right font-mono text-slate-700 align-top">
                                    {Number(it.rate || it.unitPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="p-3.5 text-right font-mono font-bold text-slate-900 align-top">
                                    {Number(it.total || (it.unitPrice || 0) * (it.quantity || 1)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                </tr>
                              );
                            });
                            })()}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}

                  {/* Financial Totals & Payment Summary */}
                  <div className="py-6 flex flex-col sm:flex-row justify-between items-start gap-6 border-b border-slate-200 text-xs">
                    {/* Left: Payment Notes */}
                    <div className="space-y-1.5 max-w-sm">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Notes</span>
                      <div className="text-slate-600 text-[11px] space-y-1">
                        <div>Thank you for choosing Season Travels.</div>
                        {viewInvoice.paidAmount > 0 && (
                          <div className="text-emerald-700 font-semibold font-mono">
                            Payment received on {viewInvoice.invoiceDate}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Subtotal, Payment Made, Balance Due */}
                    <div className="w-full sm:w-64 space-y-2 text-right">
                      <div className="flex justify-between items-start text-slate-600">
                        <div className="text-left">
                          <div>Sub Total</div>
                          <div className="text-[10px] text-slate-400">(Tax Inclusive)</div>
                        </div>
                        <span className="font-mono text-slate-900">
                          {viewInvoice.currency} {Number(viewInvoice.subtotal || viewInvoice.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-slate-600">
                        <span>Total</span>
                        <span className="font-mono font-bold text-slate-900">
                          {viewInvoice.currency} {Number(viewInvoice.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-slate-600">
                        <span>Payment Made</span>
                        <span className="font-mono font-bold text-rose-600">
                          (-) {Number(viewInvoice.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      <div className="flex justify-between items-center p-2.5 rounded-lg bg-slate-100 border border-slate-200">
                        <span className="font-bold text-slate-900">Balance Due</span>
                        <span className="font-mono font-black text-slate-900 text-sm">
                          {viewInvoice.currency} {Number(viewInvoice.outstandingAmount ?? (viewInvoice.totalAmount - (viewInvoice.paidAmount || 0))).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Document Footer: Terms & Bank */}
                  <div className="pt-6 text-[10px] text-slate-500 space-y-2">
                    <div className="font-bold uppercase tracking-wider text-slate-700">Terms & Conditions:</div>
                    <ul className="list-disc pl-4 space-y-0.5 leading-relaxed">
                      <li>The current schedule can be canceled without prior notice from the airline.</li>
                      <li>The current air ticket itinerary date changes, penalties apply.</li>
                      <li>Non-refundable air fares for all tickets once issued.</li>
                    </ul>
                    <div className="pt-4 border-t border-slate-200 text-center font-mono font-bold text-slate-600 text-xs">
                      WWW.SEASONTRAVELS.COM
                    </div>
                  </div>
                </div>

                {/* Vendor Cost Tracking Panel */}
                <div className="glass-card p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <DollarSign className="w-4 h-4 text-purple-500" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">Vendor Cost / Ticket Cost</h3>
                    </div>
                    {viewInvoice.vendorCostPaid ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-700 flex items-center space-x-1">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Paid to Vendor</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-700 flex items-center space-x-1">
                        <AlertCircle className="w-3 h-3" />
                        <span>Not Paid to Vendor</span>
                      </span>
                    )}
                  </div>

                  {/* Recorded Vendor Item Payments (if any) */}
                  {Array.isArray(viewInvoice.vendorCostItems) && viewInvoice.vendorCostItems.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                        Recorded Vendor Payments
                      </div>
                      <div className="space-y-1.5">
                        {viewInvoice.vendorCostItems.map((vc: any, i: number) => (
                          <div
                            key={i}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 text-xs"
                          >
                            <div className="flex items-center space-x-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {vc.itemName || `Item #${Number(vc.itemIndex) + 1}`}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                → {vc.vendorName || 'Vendor'} ({vc.date || viewInvoice.vendorCostDate || '-'})
                              </span>
                            </div>
                            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                              {vc.currency || branchCurrency} {Number(vc.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {viewInvoice.vendorCostPaid ? (
                    /* Locked Read-Only Summary when all Vendor Items are Paid */
                    <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center space-x-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span>Vendor Payment Completed</span>
                        </span>
                        <span className="font-mono font-black text-sm text-emerald-700 dark:text-emerald-300">
                          {branchCurrency} {Number(viewInvoice.vendorCostAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50">
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Vendor: </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {vendors.find((v) => v._id === viewInvoice.vendorCostVendorId)?.vendorName ||
                             vendors.find((v) => v._id === viewInvoice.vendorCostVendorId)?.name ||
                             'Vendor'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Date: </span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {viewInvoice.vendorCostDate || '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400">Purchase Bill: </span>
                          <span className="font-mono font-semibold text-purple-600 dark:text-purple-400">
                            BILL-{viewInvoice.invoiceNumber}
                          </span>
                        </div>
                        {viewInvoice.vendorCostNote && (
                          <div className="sm:col-span-3">
                            <span className="text-slate-500 dark:text-slate-400">Note: </span>
                            <span className="text-slate-700 dark:text-slate-300">{viewInvoice.vendorCostNote}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* Editable Form with Item Selection + Vendor + Date + Amount + Note */
                    <>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-1">
                        Select items from this invoice to pay the vendor separately, choose payment date and amount.
                      </p>

                      {/* Item Selection Checklist with Per-Item Vendor Cost */}
                      {Array.isArray(viewInvoice.items) && viewInvoice.items.length > 0 && (() => {
                        const paidIdxSet = new Set((viewInvoice.vendorCostItems || []).map((x: any) => x.itemIndex));
                        return (
                          <div className="space-y-1.5">
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              Select Items & Enter Separate Vendor Cost ({branchCurrency})
                            </label>
                            <div className="space-y-2 overflow-visible">
                              {viewInvoice.items.map((it: any, idx: number) => {
                                const alreadyPaid = paidIdxSet.has(idx);
                                const checked = selectedVendorItemIndices.includes(idx);
                                const unpaidListIndices = (viewInvoice.items || [])
                                  .map((_: any, i: number) => i)
                                  .filter((i: number) => !paidIdxSet.has(i));
                                const isFirstUnpaid = unpaidListIndices[0] === idx;
                                const curItemVendorId = itemVendorIds[idx] || '';
                                const curItemVendorName =
                                  vendors.find((v) => v._id === curItemVendorId)?.vendorName ||
                                  vendors.find((v) => v._id === curItemVendorId)?.name ||
                                  '';
                                const isDropdownOpen = activeItemVendorDropdown === idx;
                                const qStr = (itemVendorSearches[idx] || '').trim().toLowerCase();

                                const handleSelectItemVendor = (vId: string) => {
                                  if (isFirstUnpaid) {
                                    // Top item selected -> apply to all unpaid items (user can still override individual items below)
                                    const nextMap: Record<number, string> = { ...itemVendorIds };
                                    unpaidListIndices.forEach((uIdx: number) => {
                                      nextMap[uIdx] = vId;
                                    });
                                    setItemVendorIds(nextMap);
                                    setVendorCostVendorId(vId);
                                  } else {
                                    setItemVendorIds((prev) => ({ ...prev, [idx]: vId }));
                                  }
                                  setItemVendorSearches((prev) => ({ ...prev, [idx]: '' }));
                                  setActiveItemVendorDropdown(null);
                                };

                                return (
                                  <div
                                    key={idx}
                                    className={`grid grid-cols-1 lg:grid-cols-[20px_135px_240px_1fr_124px] items-center gap-2.5 p-2.5 rounded-xl border text-xs ${
                                      alreadyPaid
                                        ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50 opacity-60'
                                        : checked
                                        ? 'bg-purple-50/70 dark:bg-purple-950/30 border-purple-300 dark:border-purple-700'
                                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      disabled={alreadyPaid}
                                      checked={alreadyPaid || checked}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedVendorItemIndices((prev) => [...prev, idx]);
                                        } else {
                                          setSelectedVendorItemIndices((prev) => prev.filter((x) => x !== idx));
                                        }
                                      }}
                                      className="rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                                    />

                                    <div className="min-w-0">
                                      <div className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">
                                        {it.airlineName || it.route || `Item #${idx + 1}`}
                                      </div>
                                      <div className="text-[11px] text-slate-500 font-mono truncate">
                                        Sale: {viewInvoice.currency} {Number(it.total || 0).toLocaleString()}
                                      </div>
                                    </div>

                                    {alreadyPaid ? (
                                      <>
                                        <div className="lg:col-span-2" />
                                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-right">
                                          PAID
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <textarea
                                          rows={1}
                                          disabled={!checked}
                                          value={itemVendorDescriptions[idx] || ''}
                                          onChange={(e) => setItemVendorDescriptions((prev) => ({ ...prev, [idx]: e.target.value }))}
                                          placeholder="Description"
                                          className="w-full h-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2 px-3 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:border-purple-500 disabled:opacity-50 leading-tight resize-y min-h-[36px]"
                                        />

                                        {/* Per-Item Searchable Vendor Selector */}
                                        <div className="relative w-full">
                                          <input
                                            type="text"
                                            disabled={!checked}
                                            placeholder="Select Vendor..."
                                            value={isDropdownOpen ? (itemVendorSearches[idx] || '') : curItemVendorName}
                                            onFocus={() => {
                                              setActiveItemVendorDropdown(idx);
                                              setItemVendorSearches((prev) => ({ ...prev, [idx]: '' }));
                                            }}
                                            onChange={(e) => {
                                              setItemVendorSearches((prev) => ({ ...prev, [idx]: e.target.value }));
                                              setActiveItemVendorDropdown(idx);
                                            }}
                                            onBlur={() => setTimeout(() => setActiveItemVendorDropdown((cur) => (cur === idx ? null : cur)), 180)}
                                            className="w-full h-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg pl-3 pr-7 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-purple-500 disabled:opacity-50 truncate"
                                          />
                                          {curItemVendorId && checked && (
                                            <button
                                              type="button"
                                              onMouseDown={(e) => {
                                                e.preventDefault();
                                                setItemVendorIds((prev) => ({ ...prev, [idx]: '' }));
                                                setItemVendorSearches((prev) => ({ ...prev, [idx]: '' }));
                                              }}
                                              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                              title="Clear vendor"
                                            >
                                              <X className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                          {isDropdownOpen && checked && (
                                            <div className="absolute z-50 left-0 right-0 mt-1 max-h-44 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl divide-y divide-slate-100 dark:divide-slate-800">
                                              {vendors
                                                .filter((v) => {
                                                  if (!qStr) return true;
                                                  return (
                                                    (v.vendorName || '').toLowerCase().includes(qStr) ||
                                                    (v.name || '').toLowerCase().includes(qStr) ||
                                                    (v.displayName || '').toLowerCase().includes(qStr)
                                                  );
                                                })
                                                .map((v) => (
                                                  <button
                                                    key={v._id}
                                                    type="button"
                                                    onMouseDown={(e) => {
                                                      e.preventDefault();
                                                      handleSelectItemVendor(v._id);
                                                    }}
                                                    className={`w-full text-left px-3 py-1.5 text-xs hover:bg-purple-50 dark:hover:bg-purple-950/40 cursor-pointer truncate ${
                                                      curItemVendorId === v._id ? 'bg-purple-50 dark:bg-purple-950/40 font-bold text-purple-700 dark:text-purple-300' : 'text-slate-800 dark:text-slate-200'
                                                    }`}
                                                  >
                                                    {v.vendorName || v.name}
                                                  </button>
                                                ))}
                                            </div>
                                          )}
                                        </div>

                                        <input
                                          type="number"
                                          min="0"
                                          step="any"
                                          disabled={!checked}
                                          value={itemVendorAmounts[idx] ?? ''}
                                          onChange={(e) => {
                                            const raw = e.target.value;
                                            if (raw === '') {
                                              setItemVendorAmounts((prev) => {
                                                const next = { ...prev };
                                                delete next[idx];
                                                return next;
                                              });
                                            } else {
                                              const val = parseFloat(raw);
                                              setItemVendorAmounts((prev) => ({ ...prev, [idx]: isNaN(val) ? 0 : val }));
                                            }
                                          }}
                                          placeholder="Vendor Cost"
                                          className="w-full h-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 text-xs font-mono text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:border-purple-500 disabled:opacity-50"
                                        />
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">

                        {/* Date Selection for Vendor */}
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Vendor Payment Date</label>
                          <input
                            type="date"
                            value={vendorCostDate}
                            onChange={(e) => setVendorCostDate(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl py-1.5 px-3 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-purple-500"
                          />
                        </div>

                        {/* Payment Method */}
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Payment Method</label>
                          <select
                            value={vendorCostPaymentMethod}
                            onChange={(e) => setVendorCostPaymentMethod(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl py-1.5 px-3 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-purple-500 cursor-pointer"
                          >
                            <option value="TRUSTLY_PAYMENT">Trustly Payment</option>
                            <option value="BANK_TRANSFER">Bank Transfer</option>
                            <option value="BANKGIRO">Bankgiro</option>
                            <option value="CARD_PAYMENT">Card Payment</option>
                            <option value="IBAN_TRANSFER">IBAN Transfer</option>
                            <option value="IATA_EASY_PAY">BG-IATA Easy Pay</option>
                          </select>
                        </div>

                        {/* Vendor Bill Number */}
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Vendor Bill Number</label>
                          <input
                            type="text"
                            placeholder={`BILL-${viewInvoice.invoiceNumber}`}
                            value={vendorBillNumber}
                            onChange={(e) => setVendorBillNumber(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl py-1.5 px-3 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:border-purple-500"
                          />
                        </div>
                      </div>

                      {/* Summary row + Save */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-xs space-y-0.5">
                          {(() => {
                            const totalSelectedCost = selectedVendorItemIndices.reduce((s, i) => s + (Number(itemVendorAmounts[i]) || 0), 0);
                            return totalSelectedCost > 0 ? (
                              <div className="text-slate-500 dark:text-slate-400">
                                Total Selected Cost: <span className="font-mono font-bold text-purple-600 dark:text-purple-400">{branchCurrency} {totalSelectedCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                              </div>
                            ) : null;
                          })()}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={savingVendorCost}
                            onClick={() => handleSaveVendorCost(false)}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl shadow-sm transition cursor-pointer whitespace-nowrap disabled:opacity-50 flex items-center space-x-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{savingVendorCost ? 'Processing...' : 'Pay'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingVendorCost}
                            onClick={() => handleSaveVendorCost(true)}
                            className="px-4 py-2 border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-700 dark:text-amber-300 font-semibold text-xs rounded-xl transition cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            {savingVendorCost ? 'Saving...' : 'Save Draft'}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Convert Invoice to Credit Note (between Vendor & Attachments) */}
                <div className="glass-card p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Convert <span className="font-mono font-bold text-slate-900 dark:text-white">{viewInvoice.invoiceNumber}</span> to a Credit Note
                  </div>
                  <button
                    type="button"
                    onClick={() => handleConvertToCreditNote(viewInvoice)}
                    disabled={convertingCreditId === viewInvoice._id}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl shadow-sm transition inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {convertingCreditId === viewInvoice._id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Receipt className="w-3.5 h-3.5" />
                    )}
                    <span>{convertingCreditId === viewInvoice._id ? 'Converting...' : 'Credit Note'}</span>
                  </button>
                </div>

                {/* Invoice Attachments Panel (JPG, PNG, PDF) */}
                <div className="glass-card p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Paperclip className="w-4 h-4 text-sky-500" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                        Attachments (JPG, PNG, PDF)
                      </h3>
                    </div>
                    <label className="px-3 py-1.5 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 text-sky-600 dark:text-sky-400 text-xs font-semibold rounded-xl border border-sky-200 dark:border-sky-800 flex items-center space-x-1.5 cursor-pointer transition">
                      <Plus className="w-3.5 h-3.5" />
                      <span>{uploadingAttachment ? 'Uploading...' : 'Upload Attachment'}</span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                        onChange={handleUploadInvoiceAttachment}
                        disabled={uploadingAttachment}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {Array.isArray(viewInvoice.attachments) && viewInvoice.attachments.length > 0 ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {viewInvoice.attachments.map((att: any, i: number) => {
                          const isSelected = previewAttachment?.dataUrl === att.dataUrl && previewAttachment?.name === att.name;
                          return (
                            <div
                              key={i}
                              onClick={() => setPreviewAttachment(isSelected ? null : att)}
                              className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                                isSelected
                                  ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-400 dark:border-sky-600 ring-1 ring-sky-400/50'
                                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700'
                              }`}
                              title="Click for Quick Look"
                            >
                              <div className="flex items-center space-x-2 min-w-0">
                                <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                  {att.name}
                                </span>
                              </div>
                              <div className="flex items-center space-x-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                                <a
                                  href={att.dataUrl}
                                  download={att.name}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition"
                                  title="Download attachment"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isSelected) setPreviewAttachment(null);
                                    handleRemoveInvoiceAttachment(i);
                                  }}
                                  className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                                  title="Remove attachment"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {previewAttachment && (() => {
                        const isImage =
                          previewAttachment?.mimeType?.startsWith('image/') ||
                          /^data:image\//i.test(previewAttachment?.dataUrl || '') ||
                          /\.(jpe?g|png|webp|gif)(\?.*)?$/i.test(previewAttachment?.name || previewAttachment?.dataUrl || '');
                        const isPdf =
                          previewAttachment?.mimeType === 'application/pdf' ||
                          /^data:application\/pdf/i.test(previewAttachment?.dataUrl || '') ||
                          /\.pdf(\?.*)?$/i.test(previewAttachment?.name || previewAttachment?.dataUrl || '');
                        return (
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs">
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                Quick Look: {previewAttachment.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => setPreviewAttachment(null)}
                                className="px-2 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white rounded-lg cursor-pointer flex items-center gap-1"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Close</span>
                              </button>
                            </div>
                            <div className="p-3 bg-white dark:bg-slate-950">
                              {isImage ? (
                                <img
                                  src={previewAttachment.dataUrl}
                                  alt={previewAttachment.name || 'Attachment preview'}
                                  className="w-full max-h-[520px] object-contain rounded-lg mx-auto"
                                />
                              ) : isPdf ? (
                                <iframe
                                  src={previewAttachment.dataUrl}
                                  title={previewAttachment.name || 'PDF preview'}
                                  className="w-full h-[520px] rounded-lg border border-slate-200 dark:border-slate-800"
                                />
                              ) : (
                                <p className="text-xs text-slate-500 py-2">
                                  Preview not available for this file type. Use Download to view.
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">
                      No attachments uploaded yet. Supported formats: JPG, PNG, PDF.
                    </p>
                  )}
                </div>
                </>
                )}
                </div>
              </div>
            </div>
          ) : (
            /* Full Table View when no single invoice is open */
            <div className="glass-card rounded-2xl overflow-x-auto shadow-sm">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-4 w-10" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={filteredInvoices.length > 0 && filteredInvoices.every((inv) => selectedInvoiceIds.includes(inv._id))}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedInvoiceIds(filteredInvoices.map((inv) => inv._id));
                          } else {
                            setSelectedInvoiceIds([]);
                          }
                        }}
                        className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                        title="Select All Invoices"
                      />
                    </th>
                    <th className="p-4">Date</th>
                    <th className="p-4">Invoice #</th>
                    <th className="p-4">Booking Reference</th>
                    <th className="p-4">Customer</th>
                    <th className="p-4 text-right">Total Amount</th>
                    <th className="p-4 text-right">Paid Amount</th>
                    <th className="p-4 text-right">Outstanding</th>
                    <th className="p-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-400">Loading invoices...</td>
                    </tr>
                  ) : filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-400 italic">
                        {statusFilter !== 'ALL' ? 'No invoices match the selected filter.' : 'No invoices issued for this company yet.'}
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr
                        key={inv._id}
                        onClick={() => handleOpenViewInvoice(inv)}
                        className="hover:bg-sky-50/60 dark:hover:bg-slate-800/40 transition cursor-pointer group"
                      >
                        <td className="p-4 w-10" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedInvoiceIds.includes(inv._id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedInvoiceIds((prev) => [...prev, inv._id]);
                              } else {
                                setSelectedInvoiceIds((prev) => prev.filter((id) => id !== inv._id));
                              }
                            }}
                            className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                          />
                        </td>
                        <td className="p-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          <div className="font-bold text-slate-900 dark:text-slate-100">{inv.invoiceDate}</div>
                          {inv.dueDate && !(inv.paymentStatus === 'PAID' || inv.outstandingAmount <= 0 || inv.quotePaymentStatus === 'PAID') && (
                            <div className={`text-[10px] font-mono ${
                              (() => {
                                const d = getDayDiff(inv.dueDate, todayStr);
                                if (inv.outstandingAmount > 0) {
                                  if (d !== null && d < 0) return 'text-rose-500 font-bold';
                                  if (d === 0) return 'text-sky-500 font-bold';
                                  if (d !== null && d <= 30) return 'text-indigo-500 font-semibold';
                                }
                                return 'text-slate-400';
                              })()
                            }`}>
                              Due: {inv.dueDate}
                            </div>
                          )}
                        </td>
                        <td className="p-4 font-mono font-bold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                          <span className="group-hover:underline">
                            {inv.invoiceNumber}
                          </span>
                        </td>
                        <td className="p-4 font-mono font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {(() => {
                            const ref = extractPNR(inv);
                            return ref === '-' ? 'HOLD' : ref;
                          })()}
                        </td>
                        <td className="p-4">
                          <div className="font-semibold text-xs text-slate-800 dark:text-slate-200">
                            {(() => {
                              const cust = customers.find(c => c.customerId === inv.customerId || c._id === inv.customerId);
                              return cust?.displayName || cust?.fullName || inv.customerName || inv.customerId;
                            })()}
                          </div>
                          {!(inv.paymentStatus === 'PAID' || inv.outstandingAmount <= 0 || inv.quotePaymentStatus === 'PAID') && (
                            <div className="font-mono text-[10px] text-slate-400">
                              {inv.customerId}
                            </div>
                          )}
                        </td>
                        <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{inv.currency} {inv.totalAmount.toLocaleString()}</td>
                        <td className="p-4 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                          {(() => {
                            const invPays = payments.filter((p: any) => p.invoiceId === inv._id);
                            const paidInBranch =
                              inv.currency === branchCurrency
                                ? Number(inv.paidAmount || 0)
                                : invPays.length > 0
                                ? invPays.reduce(
                                    (s: number, p: any) =>
                                      s +
                                      (Number(p.baseAmount) ||
                                        Number(p.amount || 0) * (Number(p.exchangeRate) || 1)),
                                    0
                                  )
                                : Number(inv.basePaidAmount) > 0
                                ? Number(inv.basePaidAmount)
                                : Math.round(
                                    Number(inv.paidAmount || 0) * (Number(inv.exchangeRate) || 1) * 100
                                  ) / 100;
                            return (
                              <>
                                <div>{branchCurrency} {paidInBranch.toLocaleString()}</div>
                                {inv.currency !== branchCurrency && Number(inv.paidAmount || 0) > 0 && (
                                  <div className="text-[10px] text-slate-400 font-normal">
                                    ({inv.currency} {Number(inv.paidAmount || 0).toLocaleString()})
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </td>
                        <td className="p-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">{inv.currency} {inv.outstandingAmount.toLocaleString()}</td>
                        <td className="p-4 text-center">
                          <div className="inline-flex items-center justify-center gap-1.5">
                            {inv.paymentStatus === 'REFUNDED' ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400">
                                REFUNDED
                              </span>
                            ) : inv.paymentStatus === 'CREDIT' ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400">
                                CREDIT
                              </span>
                            ) : inv.quotePaymentStatus === 'HOLD' ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400">
                                HOLD
                              </span>
                            ) : inv.quotePaymentStatus === 'REFUND_PROCESS' ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400">
                                REFUND PROCESS
                              </span>
                            ) : inv.quotePaymentStatus === 'OPEN_TICKET' ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-400">
                                OPEN TICKET
                              </span>
                            ) : inv.quotePaymentStatus === 'PAID' || inv.paymentStatus === 'PAID' || inv.outstandingAmount <= 0 ? (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                                PAID
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400">
                                {inv.quotePaymentStatus === 'PARTLY_PAID' || inv.paymentStatus === 'PARTIALLY_PAID' || (inv.paidAmount > 0 && inv.outstandingAmount > 0)
                                  ? 'BALANCE'
                                  : 'DUE'}
                              </span>
                            )}
                            <span className="w-4 inline-flex items-center justify-center shrink-0">
                              {Array.isArray(inv.attachments) && inv.attachments.length > 0 && (
                                <span
                                  className="inline-flex items-center text-[10px] font-bold text-sky-600 dark:text-sky-400"
                                  title={`${inv.attachments.length} attachment(s)`}
                                >
                                  <Paperclip className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Create Direct Invoice Modal (Without Quote) */}
          {createInvoiceOpen && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                    <Receipt className="w-4 h-4 text-sky-500" />
                    <span>New Invoice (Auto-numbered after previous)</span>
                  </h3>
                  <button onClick={() => setCreateInvoiceOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleCreateDirectInvoice} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Customer *</label>
                      <select
                        required
                        value={newInvCustomerId}
                        onChange={(e) => setNewInvCustomerId(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-800 dark:text-slate-100"
                      >
                        <option value="">-- Select Customer --</option>
                        {customers.map((c) => (
                          <option key={c._id || c.customerId} value={c.customerId}>
                            {c.displayName || c.fullName} ({c.customerId})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Booking Reference / PNR</label>
                      <input
                        type="text"
                        placeholder="e.g. YMFMSY"
                        value={newInvBookingRef}
                        onChange={(e) => setNewInvBookingRef(e.target.value.toUpperCase())}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs font-mono uppercase text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Invoice Date *</label>
                      <input
                        type="date"
                        required
                        value={newInvDate}
                        onChange={(e) => setNewInvDate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Due Date *</label>
                      <input
                        type="date"
                        required
                        value={newInvDueDate}
                        onChange={(e) => setNewInvDueDate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Currency *</label>
                      <select
                        value={newInvCurrency}
                        onChange={(e) => setNewInvCurrency(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-sky-600 dark:text-sky-400"
                      >
                        {['SEK', 'EUR', 'USD', 'GBP', 'DKK', 'NOK', 'AED', 'LKR'].map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Subject</label>
                    <input
                      type="text"
                      placeholder="e.g. Flight Ticket ARN - CMB"
                      value={newInvSubject}
                      onChange={(e) => setNewInvSubject(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Items *</label>
                      <button
                        type="button"
                        onClick={() => setNewInvItems((prev) => [...prev, { airlineName: '', description: '', quantity: 1, unitPrice: 0 }])}
                        className="text-xs font-semibold text-sky-600 hover:underline flex items-center space-x-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Item</span>
                      </button>
                    </div>
                    {newInvItems.map((it, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-start bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                        <input
                          type="text"
                          placeholder="Item Name"
                          value={it.airlineName}
                          onChange={(e) => setNewInvItems((prev) => prev.map((x, i) => i === idx ? { ...x, airlineName: e.target.value.toUpperCase() } : x))}
                          className="col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-1.5 text-xs uppercase"
                        />
                        <input
                          type="text"
                          placeholder="Details / Route"
                          value={it.description}
                          onChange={(e) => setNewInvItems((prev) => prev.map((x, i) => i === idx ? { ...x, description: e.target.value } : x))}
                          className="col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-1.5 text-xs"
                        />
                        <input
                          type="number"
                          min="1"
                          value={it.quantity}
                          onChange={(e) => setNewInvItems((prev) => prev.map((x, i) => i === idx ? { ...x, quantity: Math.max(1, parseInt(e.target.value) || 1) } : x))}
                          className="col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-1.5 text-xs text-right font-mono"
                        />
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Rate"
                          value={it.unitPrice || ''}
                          onChange={(e) => setNewInvItems((prev) => prev.map((x, i) => i === idx ? { ...x, unitPrice: parseFloat(e.target.value) || 0 } : x))}
                          className="col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-1.5 text-xs text-right font-mono"
                        />
                        <div className="col-span-1 flex justify-end pt-1">
                          {newInvItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setNewInvItems((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-500 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-bold font-mono text-slate-900 dark:text-white">
                      Total: {newInvCurrency} {newInvItems.reduce((s, it) => s + (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                    <button
                      type="submit"
                      disabled={creatingInvoice}
                      className="px-5 py-2 bg-sky-500 hover:bg-sky-600 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 transition cursor-pointer disabled:opacity-50"
                    >
                      {creatingInvoice ? 'Creating...' : 'Create Invoice'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

        </main>
      </div>
    </div>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense fallback={null}>
      <InvoicesContent />
    </Suspense>
  );
}
