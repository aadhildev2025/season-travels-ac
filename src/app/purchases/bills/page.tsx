'use client';

import React, { useEffect, useState, useMemo, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { getAirlineLogoUrl } from '@/lib/countries';
import { uploadAttachmentFile } from '@/lib/file-upload';
import { IBill, IVendor } from '@/types';
import { SEASON_TRAVELS_LOGO_BASE64 } from '@/lib/pdf-assets';
import { createZipBlob, triggerBlobDownload } from '@/lib/zip-export';
import {
  ShoppingBag,
  Plus,
  Search,
  Filter,
  DollarSign,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  Trash2,
  Edit2,
  X,
  Save,
  Download,
  Building,
  Eye,
  Check,
  Mail,
  Paperclip,
} from 'lucide-react';

function BillsContent() {
  const router = useRouter();
  const { selectedCompany, selectedFY, user, itemLogosMap } = useApp();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const currency = selectedCompany?.defaultCurrency || 'SEK';

  const openLinkedInvoice = (orderRef: string) => {
    const trimmed = String(orderRef).trim();
    if (!trimmed) return;
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('openInvoiceRef', trimmed);
    }
    router.push(`/sales/invoices?invoice=${encodeURIComponent(trimmed)}`);
  };

  const [bills, setBills] = useState<IBill[]>([]);
  const [vendors, setVendors] = useState<IVendor[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'PAID' | 'DRAFT'>('ALL');

  // Modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [viewBill, setViewBill] = useState<IBill | null>(null);

  useEffect(() => {
    const onNavReset = (e: any) => {
      if (!e?.detail || e.detail === '/purchases/bills') {
        setViewBill(null);
        setCreateModalOpen(false);
      }
    };
    window.addEventListener('sidebar-nav-reset', onNavReset);
    return () => window.removeEventListener('sidebar-nav-reset', onNavReset);
  }, []);
  const [editingBill, setEditingBill] = useState<IBill | null>(null);
  const [saving, setSaving] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [error, setError] = useState('');
  const [notification, setNotification] = useState('');
  const [selectedBillIds, setSelectedBillIds] = useState<string[]>([]);
  const [bulkDownloading, setBulkDownloading] = useState(false);

  // Record Vendor Payment modal state (supports split/partial payments)
  const [payModalBill, setPayModalBill] = useState<IBill | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState('TRUSTLY_PAYMENT');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [recordingPay, setRecordingPay] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);

  const handleUploadBillAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !viewBill?._id) return;

    const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
    const extAllowed = /\.(jpe?g|png|pdf)$/i.test(file.name);
    if (!allowed.includes(file.type) && !extAllowed) {
      alert('Unsupported format. Please upload JPG, PNG, or PDF files.');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      alert('Attachment size must be under 15MB.');
      return;
    }

    setUploadingAttachment(true);
    try {
      const uploaded = await uploadAttachmentFile(file, 'bills');

      const currentAtts = Array.isArray(viewBill.attachments) ? viewBill.attachments : [];
      const nextAtts = [
        ...currentAtts,
        {
          name: uploaded.name,
          mimeType: uploaded.mimeType,
          dataUrl: uploaded.url,
          uploadedAt: new Date().toISOString().split('T')[0],
        },
      ];

      const res = await fetchApi('/api/bills', {
        method: 'PUT',
        body: JSON.stringify({ _id: viewBill._id, attachments: nextAtts }),
      });

      if (res.success && res.data) {
        const savedAtts = Array.isArray(res.data.attachments) ? res.data.attachments : nextAtts;
        const updatedBill = { ...viewBill, attachments: savedAtts };
        setViewBill(updatedBill);
        setBills((prev) => prev.map((b) => (b._id === viewBill._id ? updatedBill : b)));
        setNotification(`✓ Attached "${file.name}"`);
        setTimeout(() => setNotification(''), 3000);
      } else {
        alert(res.error || 'Failed to upload attachment');
      }
    } catch (err: any) {
      alert(err?.message || 'Failed to upload attachment.');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleDeleteBillAttachment = async (attIdx: number) => {
    if (!viewBill?._id) return;
    const currentAtts = Array.isArray(viewBill.attachments) ? viewBill.attachments : [];
    const nextAtts = currentAtts.filter((_, idx) => idx !== attIdx);
    const res = await fetchApi('/api/bills', {
      method: 'PUT',
      body: JSON.stringify({ _id: viewBill._id, attachments: nextAtts }),
    });
    if (res.success && res.data) {
      const savedAtts = Array.isArray(res.data.attachments) ? res.data.attachments : nextAtts;
      const updatedBill = { ...viewBill, attachments: savedAtts };
      setViewBill(updatedBill);
      setBills((prev) => prev.map((b) => (b._id === viewBill._id ? updatedBill : b)));
    }
  };

  const openRecordPaymentModal = (bill: IBill) => {
    const total = Number(bill.totalAmount) || 0;
    const paid = bill.status === 'PAID' ? total : (Number(bill.paidAmount) || 0);
    const due = Math.max(0, total - paid);
    setPayModalBill(bill);
    setPayAmount(due);
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayMethod('TRUSTLY_PAYMENT');
    setPayRef('');
    setPayNotes('');
  };

  const handleSubmitVendorPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalBill?._id) return;
    if (payAmount <= 0) {
      alert('Payment amount must be greater than 0.');
      return;
    }
    setRecordingPay(true);
    const res = await fetchApi('/api/bills', {
      method: 'PUT',
      body: JSON.stringify({
        _id: payModalBill._id,
        recordPayment: true,
        paymentAmount: payAmount,
        paymentDate: payDate,
        paymentMethod: payMethod,
        referenceNumber: payRef.trim(),
        notes: payNotes.trim(),
      }),
    });
    if (res.success && res.data) {
      setPayModalBill(null);
      if (viewBill?._id === res.data._id) {
        setViewBill(res.data);
      }
      setNotification('✓ Vendor payment recorded!');
      setTimeout(() => setNotification(''), 3500);
      loadData();
    } else {
      alert(res.error || 'Failed to record payment');
    }
    setRecordingPay(false);
  };

  const handleBulkDownloadCombinedPDF = async () => {
    const selected = filteredBills.filter((b) => b._id && selectedBillIds.includes(b._id));
    if (selected.length === 0) return;
    setBulkDownloading(true);
    try {
      const { generateBillPDF } = await import('@/lib/pdf-generator');
      let combinedDoc: any = null;
      for (const b of selected) {
        const doc = await generateBillPDF(
          b,
          selectedCompany,
          combinedDoc ? { download: false, existingDoc: combinedDoc } : { download: false }
        );
        if (!combinedDoc) combinedDoc = doc;
        const atts = b.attachments || [];
        for (const att of atts) {
          if (att?.dataUrl && /^data:image\/(png|jpe?g)/i.test(att.dataUrl)) {
            const imgType = /image\/png/i.test(att.dataUrl) ? 'PNG' : 'JPEG';
            combinedDoc.addPage();
            combinedDoc.setFontSize(10);
            combinedDoc.setTextColor(100, 116, 139);
            combinedDoc.text(`Attachment (${b.billNumber || b._id}): ${att.name || 'image'}`, 14, 14);
            combinedDoc.addImage(att.dataUrl, imgType, 14, 20, 182, 250, undefined, 'FAST');
          }
        }
      }
      if (combinedDoc) {
        combinedDoc.save(`Bills-Combined-${new Date().toISOString().split('T')[0]}.pdf`);
      }
    } finally {
      setBulkDownloading(false);
    }
  };

  const handleBulkDownloadZip = async () => {
    const selected = filteredBills.filter((b) => b._id && selectedBillIds.includes(b._id));
    if (selected.length === 0) return;
    setBulkDownloading(true);
    try {
      const { generateBillPDF } = await import('@/lib/pdf-generator');
      const entries: { name: string; data: Uint8Array }[] = [];
      for (const b of selected) {
        const doc = await generateBillPDF(b, selectedCompany, { download: false });
        const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
        entries.push({ name: `${b.billNumber || b._id}.pdf`, data: pdfBytes });
        const atts = b.attachments || [];
        atts.forEach((att, idx) => {
          if (att?.dataUrl && att.dataUrl.includes(',')) {
            const base64 = att.dataUrl.split(',')[1];
            const bin = atob(base64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            entries.push({
              name: `${b.billNumber || b._id}-attachment-${idx + 1}-${att.name || 'file'}`,
              data: bytes,
            });
          }
        });
      }
      const zipBlob = createZipBlob(entries);
      triggerBlobDownload(zipBlob, `Bills-${new Date().toISOString().split('T')[0]}.zip`);
    } finally {
      setBulkDownloading(false);
    }
  };

  const handleBulkDeleteBills = async () => {
    if (selectedBillIds.length === 0) return;
    if (!confirm(`Are you sure you want to delete ${selectedBillIds.length} selected bill(s)?`)) return;
    const idsToDelete = [...selectedBillIds];
    setBulkDownloading(true);
    setBills((prev) => prev.filter((b) => !idsToDelete.includes(b._id || '')));
    setSelectedBillIds([]);
    if (viewBill && idsToDelete.includes(viewBill._id || '')) {
      setViewBill(null);
    }
    try {
      await Promise.all(
        idsToDelete.map((id) => fetchApi(`/api/bills?id=${id}`, { method: 'DELETE' }))
      );
      setNotification(`✓ Deleted ${idsToDelete.length} bill(s)`);
      setTimeout(() => setNotification(''), 3500);
      loadData();
    } finally {
      setBulkDownloading(false);
    }
  };

  // Form states for new/edit bill
  const [billNumber, setBillNumber] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [billDate, setBillDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [status, setStatus] = useState<'DRAFT' | 'OPEN' | 'PAID'>('OPEN');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<{ description: string; quantity: number; unitPrice: number; total: number }[]>([
    { description: 'Flight Tickets Purchase / Booking', quantity: 1, unitPrice: 0, total: 0 },
  ]);

  const loadData = async () => {
    const compId = selectedCompany?._id || 'ALL';
    const billsUrl = `/api/bills?companyId=${compId}`;
    if (!hasCachedApiData(billsUrl)) {
      setLoading(true);
    }

    const billsPromise = fetchApi<IBill[]>(billsUrl).then((billsRes) => {
      if (billsRes.success && Array.isArray(billsRes.data)) {
        setBills(billsRes.data);
      }
      setLoading(false);
      return billsRes;
    });

    const [billsRes, vendorsRes, payRes] = await Promise.all([
      billsPromise,
      fetchApi<{ vendors: IVendor[] } | IVendor[]>(`/api/vendors?companyId=${compId}`),
      fetchApi<any[]>(`/api/payments?companyId=${compId}`),
    ]);

    const payList = payRes.success && Array.isArray(payRes.data) ? payRes.data : [];
    const payByBillId = new Map<string, any[]>();
    payList.forEach((p: any) => {
      if (p.entityType === 'VENDOR' && p.invoiceId) {
        const k = String(p.invoiceId);
        const arr = payByBillId.get(k) || [];
        arr.push(p);
        payByBillId.set(k, arr);
      }
    });

    if (billsRes.success && Array.isArray(billsRes.data) && payByBillId.size > 0) {
      setBills(
        billsRes.data.map((b: any) => {
          const matchedPays = payByBillId.get(String(b._id));
          return matchedPays && matchedPays.length > 0 && !(Array.isArray(b.payments) && b.payments.length > 0)
            ? { ...b, payments: matchedPays }
            : b;
        })
      );
    }
    if (vendorsRes.success) {
      let vData = Array.isArray(vendorsRes.data) ? vendorsRes.data : (vendorsRes.data as any)?.vendors || [];
      try {
        const rawOrder = localStorage.getItem(`season_travels_vendor_order_${compId || 'all'}`);
        if (rawOrder) {
          const savedIds: string[] = JSON.parse(rawOrder);
          if (Array.isArray(savedIds) && savedIds.length > 0) {
            const orderMap = new Map(savedIds.map((id, idx) => [id, idx]));
            vData = [...vData].sort((a: any, b: any) => {
              const idxA = a._id && orderMap.has(a._id) ? orderMap.get(a._id)! : Number.MAX_SAFE_INTEGER;
              const idxB = b._id && orderMap.has(b._id) ? orderMap.get(b._id)! : Number.MAX_SAFE_INTEGER;
              return idxA - idxB;
            });
          }
        }
      } catch {
        // ignore storage errors
      }
      setVendors(vData);
    }
    setLoading(false);
  };

  useEffect(() => {
    setViewBill(null);
    const compId = selectedCompany?._id || 'ALL';
    const cachedBills = getCachedData(`/api/bills?companyId=${compId}`);
    if (Array.isArray(cachedBills) && cachedBills.length > 0) {
      setBills(cachedBills);
      setLoading(false);
    }
    const cachedVendors = getCachedData(`/api/vendors?companyId=${compId}`) || getCachedData(`/api/vendors?companyId=${compId}&search=`);
    if (cachedVendors) {
      setVendors(Array.isArray(cachedVendors) ? cachedVendors : (cachedVendors?.vendors || []));
    }
    loadData();
  }, [selectedCompany?._id]);

  useEffect(() => {
    if (!viewBill?._id) return;
    const needsHydration =
      (Array.isArray(viewBill.attachments) && viewBill.attachments.some((a: any) => !a.dataUrl)) ||
      (Array.isArray(viewBill.items) && viewBill.items.some((it: any) => !it.imageUrl && !it.logoUrl));
    if (needsHydration) {
      fetchApi(`/api/bills?id=${viewBill._id}`).then((fullRes) => {
        if (fullRes.success && fullRes.data) {
          setViewBill((prev: any) => (prev?._id === viewBill._id ? { ...prev, ...fullRes.data } : prev));
        }
      });
    }
  }, [viewBill?._id]);

  const handleOpenCreate = () => {
    setEditingBill(null);
    const nextNum = `BILL-${String(bills.length + 1).padStart(4, '0')}`;
    setBillNumber(nextNum);
    setVendorId(vendors[0]?._id || '');
    setBillDate(new Date().toISOString().slice(0, 10));
    const due = new Date();
    due.setDate(due.getDate() + 30);
    setDueDate(due.toISOString().slice(0, 10));
    setOrderNumber('');
    setStatus('OPEN');
    setNotes('');
    setItems([{ description: 'Flight Tickets Purchase', quantity: 1, unitPrice: 0, total: 0 }]);
    setError('');
    setCreateModalOpen(true);
  };

  const handleOpenEditBill = (b: IBill) => {
    setEditingBill(b);
    setBillNumber(b.billNumber || '');
    setVendorId(b.vendorId || vendors[0]?._id || '');
    setBillDate(b.billDate || new Date().toISOString().slice(0, 10));
    setDueDate(b.dueDate || b.billDate || '');
    setOrderNumber(b.orderNumber || '');
    setStatus((b.status as any) || 'OPEN');
    setNotes(b.notes || '');
    setItems(
      Array.isArray(b.items) && b.items.length > 0
        ? b.items.map((it: any) => ({
            description: it.description || it.itemName || '',
            quantity: Number(it.quantity) || 1,
            unitPrice: Number(it.unitPrice) || 0,
            total: Number(it.total) || 0,
          }))
        : [{ description: '', quantity: 1, unitPrice: 0, total: 0 }]
    );
    setError('');
    setViewBill(null);
    setCreateModalOpen(true);
  };

  const handleItemChange = (index: number, field: string, val: any) => {
    const updated = [...items];
    const item = { ...updated[index], [field]: val };
    const q = Number(item.quantity) || 0;
    const p = Number(item.unitPrice) || 0;
    item.total = q * p;
    updated[index] = item;
    setItems(updated);
  };

  const addItemRow = () => {
    setItems([...items, { description: '', quantity: 1, unitPrice: 0, total: 0 }]);
  };

  const removeItemRow = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const subtotal = useMemo(() => items.reduce((sum, it) => sum + (it.total || 0), 0), [items]);

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billNumber.trim() || !vendorId) {
      setError('Please provide Bill Number and select a Vendor');
      return;
    }

    setSaving(true);
    setError('');

    const vendorObj = vendors.find((v) => v._id === vendorId || v.vendorId === vendorId);
    const vendorName = vendorObj?.vendorName || vendorObj?.displayName || 'Vendor';

    const cleanItems = (Array.isArray(items) ? items : []).map((it: any) => {
      const rawImg = String(it?.imageUrl || it?.logoUrl || '');
      const safeImg = rawImg.startsWith('data:') && rawImg.length > 8192 ? '' : rawImg;
      return { ...it, imageUrl: safeImg, logoUrl: safeImg };
    });

    const payload = {
      ...(editingBill?._id ? { _id: editingBill._id } : {}),
      billNumber: billNumber.trim(),
      vendorId,
      vendorName,
      companyId: selectedCompany?._id,
      financialYearId: selectedFY?._id,
      billDate,
      dueDate,
      orderNumber,
      currency,
      items: cleanItems,
      subtotal,
      totalAmount: subtotal,
      paidAmount: status === 'PAID' ? subtotal : (editingBill ? Number(editingBill.paidAmount) || 0 : 0),
      status,
      notes,
    };

    const res = await fetchApi('/api/bills', {
      method: editingBill?._id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    });

    if (res.success) {
      if (res.data) {
        if (editingBill?._id) {
          setBills((prev) => prev.map((b) => (b._id === editingBill._id ? { ...b, ...res.data } : b)));
          if (viewBill?._id === editingBill._id) {
            setViewBill({ ...viewBill, ...res.data, items: viewBill.items });
          }
        } else {
          setBills((prev) => [res.data, ...prev]);
        }
      }
      setCreateModalOpen(false);
      setEditingBill(null);
      setNotification(`✓ Bill ${billNumber} ${editingBill?._id ? 'updated' : 'created'} successfully!`);
      setTimeout(() => setNotification(''), 4000);
      loadData();
    } else {
      setError(res.error || 'Failed to save bill');
    }
    setSaving(false);
  };

  const handleMarkAsPaid = async (bill: IBill) => {
    const due = Math.max(0, (Number(bill.totalAmount) || 0) - (Number(bill.paidAmount) || 0));
    const res = await fetchApi('/api/bills', {
      method: 'PUT',
      body: JSON.stringify(
        due > 0
          ? {
              _id: bill._id,
              recordPayment: true,
              paymentAmount: due,
              paymentDate: new Date().toISOString().slice(0, 10),
              paymentMethod: (bill as any).paymentMethod || 'TRUSTLY_PAYMENT',
            }
          : {
              _id: bill._id,
              status: 'PAID',
              paidAmount: bill.totalAmount,
            }
      ),
    });
    if (res.success) {
      setNotification(`✓ Bill ${bill.billNumber} marked as PAID`);
      setTimeout(() => setNotification(''), 4000);
      if (viewBill?._id === bill._id) {
        setViewBill({ ...viewBill, status: 'PAID', paidAmount: bill.totalAmount } as IBill);
      }
      loadData();
    } else {
      alert(res.error || 'Failed to update bill');
    }
  };

  const handleSendBillEmail = async (bill: IBill) => {
    const matchedVendor = vendors.find((v) => v._id === bill.vendorId);
    let toEmail = matchedVendor?.email || '';
    if (!toEmail) {
      toEmail = window.prompt(`Enter email address for ${bill.vendorName || 'Vendor'}:`) || '';
      if (!toEmail.trim()) return;
    }

    setSendingEmail(true);
    try {
      const { generateBillPDF } = await import('@/lib/pdf-generator');
      const doc = await generateBillPDF(bill, selectedCompany, { download: false });
      const dataUri = doc.output('datauristring');
      const base64 = dataUri.split(',')[1] || '';

      const res = await fetchApi('/api/email/send', {
        method: 'POST',
        body: JSON.stringify({
          companyId: bill.companyId || selectedCompany?._id,
          toEmail: toEmail.trim(),
          subject: `Vendor Bill ${bill.billNumber} - ${selectedCompany?.name || 'Season Travels'}`,
          htmlContent: `<div style="font-family: Arial, Helvetica, sans-serif; color: #0f172a;"><p>Dear ${bill.vendorName || 'Vendor'},</p><p>Please find attached vendor bill <strong>${bill.billNumber}</strong> (${bill.currency}${Number(bill.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}).</p><p>Regards,<br/>${selectedCompany?.name || 'Season Travels'}</p><div style="margin-top: 20px;"><img src="cid:seasontravels_logo" alt="SEASON TRAVELS" style="height: 32px; width: auto; display: block;" /></div></div>`,
          includeFooterLogo: true,
          attachmentName: `${bill.billNumber || 'Bill'}.pdf`,
          attachmentBase64: base64,
        }),
      });

      if (res.success) {
        setNotification(`✓ Bill ${bill.billNumber} sent to ${toEmail.trim()}`);
        setTimeout(() => setNotification(''), 4000);
      } else {
        alert(res.error || 'Failed to send email');
      }
    } catch (err: any) {
      alert(err?.message || 'Failed to send email');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleDeleteBill = async (id: string, num: string) => {
    if (!confirm(`Are you sure you want to delete bill ${num}?`)) return;
    setBills((prev) => prev.filter((b) => b._id !== id));
    if (viewBill?._id === id) setViewBill(null);
    const res = await fetchApi(`/api/bills?id=${id}`, { method: 'DELETE' });
    if (res.success) {
      setNotification(`✓ Bill ${num} deleted`);
      setTimeout(() => setNotification(''), 4000);
      loadData();
    } else {
      loadData();
      alert(res.error || 'Failed to delete bill');
    }
  };

  const handleExport = async () => {
    const { exportToExcel } = await import('@/lib/excel-export');
    const exportData = bills.map((b) => ({
      'Bill Number': b.billNumber,
      'Vendor': b.vendorName,
      'Date': b.billDate,
      'Due Date': b.dueDate || '-',
      'Order Ref': b.orderNumber || '-',
      'Currency': b.currency,
      'Total Amount': b.totalAmount,
      'Paid Amount': b.paidAmount,
      'Status': b.status,
    }));
    exportToExcel(`Bills_${selectedCompany?.name || 'All'}`, 'Bills', exportData);
  };

  // KPIs
  const totalBillsAmount = bills.reduce((sum, b) => sum + (Number(b.totalAmount) || 0), 0);
  const openBills = bills.filter((b) => b.status === 'OPEN');
  const openAmount = openBills.reduce((sum, b) => sum + ((Number(b.totalAmount) || 0) - (Number(b.paidAmount) || 0)), 0);
  const paidBills = bills.filter((b) => b.status === 'PAID');
  const paidAmount = paidBills.reduce((sum, b) => sum + (Number(b.paidAmount) || 0), 0);

  const filteredBills = bills.filter((b) => {
    if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
    if (search.trim()) {
      const s = search.toLowerCase();
      return (
        b.billNumber?.toLowerCase().includes(s) ||
        b.vendorName?.toLowerCase().includes(s) ||
        b.orderNumber?.toLowerCase().includes(s)
      );
    }
    return true;
  }).sort((a: any, b: any) => {
    const parseKey = (x: any) => {
      const raw = String(x.orderNumber || x.billNumber || '').trim().toUpperCase();
      const m = raw.match(/(\d+)(?:-(\d+))?$/);
      return { base: m ? parseInt(m[1], 10) : 0, sub: m && m[2] ? parseInt(m[2], 10) : 0, raw };
    };
    const ka = parseKey(a);
    const kb = parseKey(b);
    if (kb.base !== ka.base) return kb.base - ka.base;
    if (ka.sub !== kb.sub) return ka.sub - kb.sub;
    return kb.raw.localeCompare(ka.raw);
  });

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        {notification && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 transition-all duration-300">
            <div className="flex items-center space-x-2 px-5 py-3 bg-emerald-600 text-white font-semibold text-xs rounded-2xl shadow-xl border border-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notification}</span>
            </div>
          </div>
        )}

        <main className="p-4 lg:p-5 space-y-3 flex-1 overflow-y-auto overflow-x-hidden">
          {/* Header */}
          {(!viewBill || createModalOpen) && (
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <ShoppingBag className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Vendor Bills</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Manage vendor invoices, ticket supplier purchases, and accounts payable
              </p>
            </div>

            <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto shrink-0">
              {!viewBill && selectedBillIds.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={bulkDownloading}
                    onClick={handleBulkDownloadCombinedPDF}
                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>{bulkDownloading ? 'Preparing...' : `Download 1 PDF (${selectedBillIds.length})`}</span>
                  </button>
                  <button
                    type="button"
                    disabled={bulkDownloading}
                    onClick={handleBulkDownloadZip}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" />
                    <span>{bulkDownloading ? 'Preparing...' : `Download ZIP (${selectedBillIds.length})`}</span>
                  </button>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      disabled={bulkDownloading}
                      onClick={handleBulkDeleteBills}
                      className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-semibold rounded-lg flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete ({selectedBillIds.length})</span>
                    </button>
                  )}
                </>
              )}
              <button
                onClick={handleExport}
                className="px-2.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 flex items-center space-x-1 transition shadow-sm cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span>Export</span>
              </button>
              <button
                onClick={handleOpenCreate}
                className="flex items-center space-x-1 px-2.5 py-1.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold rounded-lg text-[11px] shadow-sm shadow-sky-500/20 transition cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>New Bill</span>
              </button>
            </div>
          </div>
          )}

          {/* KPI Cards (hidden when a bill detail view is open) */}
          {!viewBill && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="glass-card p-4 rounded-2xl border-l-4 border-l-sky-500 space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Purchases</span>
              <div className="text-xl font-extrabold text-slate-900 dark:text-white font-mono">
                {currency} {totalBillsAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-slate-400">{bills.length} total bill(s)</span>
            </div>

            <div className="glass-card p-4 rounded-2xl border-l-4 border-l-amber-500 space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Unpaid / Open</span>
              <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 font-mono">
                {currency} {openAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-slate-400">{openBills.length} pending payment</span>
            </div>

            <div className="glass-card p-4 rounded-2xl border-l-4 border-l-emerald-500 space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Paid to Vendors</span>
              <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                {currency} {paidAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-slate-400">{paidBills.length} settled bill(s)</span>
            </div>
          </div>
          )}

          {/* Filters & Search */}
          {(!viewBill || createModalOpen) && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search bills by number, vendor, order ref..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-9 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition"
              />
              {search && (
                <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center space-x-2">
              {(['ALL', 'OPEN', 'PAID', 'DRAFT'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    statusFilter === st
                      ? 'bg-sky-500 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          )}

          {/* View Mode: Split Master-Detail View when a bill is clicked, or Full Table View */}
          {!createModalOpen && (viewBill ? (() => {
            const billTotal = Number(viewBill.totalAmount) || 0;
            const billPaid = viewBill.status === 'PAID' ? billTotal : (Number(viewBill.paidAmount) || 0);
            const balanceDue = Math.max(0, billTotal - billPaid);
            const isBillPaid = viewBill.status === 'PAID' || balanceDue <= 0;

            return (
              <div className="flex flex-col lg:flex-row gap-5 items-stretch lg:h-[calc(100vh-105px)]">
                {/* Left Column: All Bills List (Zoho Master View) */}
                <div className="w-full lg:w-60 xl:w-64 glass-card rounded-2xl overflow-hidden shrink-0 flex flex-col max-h-[380px] lg:max-h-none lg:h-full shadow-sm border border-slate-200 dark:border-slate-800">
                  <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950/70 flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-xs text-slate-900 dark:text-white">All Bills</span>
                      <span className="text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-400 px-2 py-0.5 rounded-full border border-sky-500/20">
                        {filteredBills.length}
                      </span>
                    </div>
                    <button
                      onClick={() => setViewBill(null)}
                      className="text-xs text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 font-semibold flex items-center space-x-1 cursor-pointer"
                    >
                      <span>Table View</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 flex-1">
                    {filteredBills.map((b) => {
                      const isActive = viewBill._id === b._id;
                      const bPaid = b.status === 'PAID' || (Number(b.totalAmount) - Number(b.paidAmount || 0)) <= 0;
                      return (
                        <div
                          key={b._id}
                          onClick={() => setViewBill(b)}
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
                            <span className="font-bold text-xs text-slate-900 dark:text-white truncate max-w-[140px]">
                              {b.vendorName || 'Vendor'}
                            </span>
                            <span className="font-mono font-bold text-xs text-slate-900 dark:text-white shrink-0 ml-2">
                              {b.currency} {Number(b.totalAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                          <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            <span className="font-bold text-sky-600 dark:text-sky-400">{b.billNumber}</span>
                            <span>•</span>
                            <span>{b.billDate}</span>
                          </div>
                          <div className="flex items-center justify-between mt-2 pt-1">
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                bPaid
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800'
                                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-800'
                              }`}
                            >
                              {b.status}
                            </span>
                            {Array.isArray(b.attachments) && b.attachments.length > 0 && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-600 dark:text-sky-400"
                                title={`${b.attachments.length} attachment(s)`}
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                                <span>{b.attachments.length}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Zoho-Style Bill Preview & Actions Panel */}
                <div className="flex-1 min-w-0 flex flex-col gap-4 lg:h-full">
                  {/* Top Action Bar (Fixed at Top) */}
                  <div className="shrink-0 bg-white dark:bg-slate-950 px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-2 overflow-x-auto">
                    <div className="flex items-center gap-2 shrink-0">
                      {viewBill.orderNumber ? (
                        <button
                          type="button"
                          onClick={() => openLinkedInvoice(viewBill.orderNumber!)}
                          className="text-base font-black font-mono text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-sky-400 whitespace-nowrap cursor-pointer transition"
                          title={`Open Invoice ${viewBill.orderNumber}`}
                        >
                          {viewBill.orderNumber}
                        </button>
                      ) : (
                        <h2 className="text-base font-black font-mono text-slate-900 dark:text-white whitespace-nowrap">
                          {viewBill.billNumber}
                        </h2>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isBillPaid && (
                        <button
                          onClick={() => openRecordPaymentModal(viewBill)}
                          className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-bold cursor-pointer transition whitespace-nowrap"
                        >
                          Record Payment
                        </button>
                      )}
                      <button
                        onClick={() => handleOpenEditBill(viewBill)}
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition whitespace-nowrap"
                      >
                        <Edit2 className="w-3 h-3 text-sky-500" />
                        <span>Edit</span>
                      </button>
                      <button
                        onClick={() => handleSendBillEmail(viewBill)}
                        disabled={sendingEmail}
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-slate-700 dark:text-slate-200 rounded-xl text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition whitespace-nowrap"
                      >
                        <Mail className="w-3 h-3 text-sky-500" />
                        <span>{sendingEmail ? 'Sending...' : 'Send Email'}</span>
                      </button>
                      <button
                        onClick={async () => {
                          const { generateBillPDF } = await import('@/lib/pdf-generator');
                          await generateBillPDF(viewBill, selectedCompany);
                        }}
                        className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-[11px] font-semibold flex items-center space-x-1 cursor-pointer transition whitespace-nowrap"
                      >
                        <Download className="w-3 h-3 text-sky-500" />
                        <span>PDF / Print</span>
                      </button>
                      <label
                        className="p-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sky-600 dark:text-sky-400 rounded-xl transition cursor-pointer"
                        title="Attach JPG, PNG or PDF"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                          onChange={handleUploadBillAttachment}
                          disabled={uploadingAttachment}
                          className="hidden"
                        />
                      </label>
                      {isSuperAdmin && (
                        <button
                          onClick={() => handleDeleteBill(viewBill._id!, viewBill.billNumber)}
                          className="p-1.5 border border-rose-200 dark:border-rose-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 rounded-xl transition cursor-pointer"
                          title="Delete Bill"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setPayModalBill(null);
                          setViewBill(null);
                        }}
                        className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                        title="Close Preview"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Independent Scrollable Document & Summary Area */}
                  <div className="flex-1 overflow-y-auto space-y-4 pr-1">

                  {payModalBill ? (
                    <div className="glass-card rounded-2xl p-6 space-y-4 border border-slate-200 dark:border-slate-800 max-w-xl">
                      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                        <div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">
                            Payment for {payModalBill.orderNumber || payModalBill.billNumber}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {payModalBill.vendorName || 'Vendor'} • Bill# {payModalBill.billNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPayModalBill(null)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer flex items-center space-x-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Back</span>
                        </button>
                      </div>

                      <form onSubmit={handleSubmitVendorPayment} className="space-y-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-rose-600 dark:text-rose-400 mb-1">
                            Payment Made * ({payModalBill.currency || currency})
                          </label>
                          <input
                            type="number"
                            required
                            min="0.01"
                            step="any"
                            value={payAmount}
                            onChange={(e) => setPayAmount(parseFloat(e.target.value) || 0)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                          />
                          <div className="text-[11px] text-slate-500 mt-1">
                            Remaining Due: {payModalBill.currency || currency}{' '}
                            {Math.max(
                              0,
                              (Number(payModalBill.totalAmount) || 0) -
                                (payModalBill.status === 'PAID'
                                  ? Number(payModalBill.totalAmount) || 0
                                  : Number(payModalBill.paidAmount) || 0)
                            ).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Payment Mode
                          </label>
                          <select
                            value={payMethod}
                            onChange={(e) => setPayMethod(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 cursor-pointer"
                          >
                            <option value="TRUSTLY_PAYMENT">Trustly Payment</option>
                            <option value="BANK_TRANSFER">Bank Transfer</option>
                            <option value="BANKGIRO">Bankgiro</option>
                            <option value="CARD_PAYMENT">Card Payment</option>
                            <option value="IBAN_TRANSFER">IBAN Transfer</option>
                            <option value="IATA_EASY_PAY">BG-IATA Easy Pay</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-rose-600 dark:text-rose-400 mb-1">
                              Payment Date *
                            </label>
                            <input
                              type="date"
                              required
                              value={payDate}
                              onChange={(e) => setPayDate(e.target.value)}
                              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Reference#
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. TXN-98765"
                              value={payRef}
                              onChange={(e) => setPayRef(e.target.value)}
                              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono text-slate-800 dark:text-slate-100"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Notes
                          </label>
                          <textarea
                            rows={2}
                            value={payNotes}
                            onChange={(e) => setPayNotes(e.target.value)}
                            placeholder="Optional payment notes..."
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                          />
                        </div>

                        <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setPayModalBill(null)}
                            className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={recordingPay}
                            className="px-5 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-sm cursor-pointer"
                          >
                            {recordingPay ? 'Saving...' : 'Record Payment'}
                          </button>
                        </div>
                      </form>
                    </div>
                  ) : (
                  <>
                  {/* Printable Bill Document */}
                  <div className="relative bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-lg p-8 sm:p-10 space-y-6">
                    {isBillPaid && (
                      <div className="flex justify-center -mt-2 mb-1">
                        <span className="border-2 border-emerald-600 text-emerald-700 px-3 py-0.5 text-xs font-bold tracking-widest uppercase">
                          PAID
                        </span>
                      </div>
                    )}

                    {/* Header Row: Company Details (left) & Bill Title (right) */}
                    <div className="flex justify-between items-start gap-6">
                      <div className="text-xs text-slate-600 space-y-0.5 pl-4">
                        <img
                          src={selectedCompany?.pdfSettings?.customLogoUrl || SEASON_TRAVELS_LOGO_BASE64}
                          alt={selectedCompany?.name || 'Season Travels'}
                          className="h-7 w-auto object-contain mb-2"
                        />
                        <div className="font-bold text-sm text-slate-900 uppercase">
                          {selectedCompany?.name || 'Season Travels'}
                        </div>
                        {selectedCompany?.address && <div>{selectedCompany.address}</div>}
                        {selectedCompany?.country && <div>{selectedCompany.country}</div>}
                        {selectedCompany?.phone && <div>{selectedCompany.phone}</div>}
                        {selectedCompany?.email && <div>{selectedCompany.email}</div>}
                      </div>

                      <div className="text-right space-y-2">
                        <div>
                          <div className="text-3xl font-light text-slate-900 tracking-tight">Bill</div>
                          <div className="text-xs font-bold text-slate-800 mt-0.5 font-mono">
                            Order#{' '}
                            {viewBill.orderNumber ? (
                              <button
                                type="button"
                                onClick={() => openLinkedInvoice(viewBill.orderNumber!)}
                                className="text-sky-600 hover:underline cursor-pointer"
                                title={`Open Invoice ${viewBill.orderNumber}`}
                              >
                                {viewBill.orderNumber}
                              </button>
                            ) : (
                              '-'
                            )}
                          </div>
                        </div>
                        <div className="pt-1">
                          <div className="text-[11px] font-semibold text-slate-500">Balance Due</div>
                          <div className="text-base font-black text-slate-900 font-mono">
                            {viewBill.currency}{balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bill From & Meta Dates Row */}
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 pt-4">
                      <div className="text-xs space-y-0.5">
                        <div className="text-slate-500 font-medium">Bill From</div>
                        <div className="font-bold text-sm text-slate-900 uppercase">
                          {viewBill.vendorName || 'Vendor'}
                        </div>
                      </div>

                      <div className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1.5 text-xs font-mono justify-start sm:justify-end">
                        <span className="text-slate-500 text-right">Booking Ref :</span>
                        <span className="font-bold text-slate-900 text-left">{(viewBill as any).bookingReference || (viewBill as any).pnr || '-'}</span>
                        <span className="text-slate-500 text-right">Vendor Bill :</span>
                        <span className="font-semibold text-slate-800 text-left">{viewBill.billNumber || '-'}</span>
                        <span className="text-slate-500 text-right">Bill Date :</span>
                        <span className="font-semibold text-slate-800 text-left">{viewBill.billDate}</span>
                        <span className="text-slate-500 text-right">Due Date :</span>
                        <span className="font-semibold text-slate-800 text-left">{viewBill.dueDate || viewBill.billDate}</span>
                        <span className="text-slate-500 text-right">Terms :</span>
                        <span className="font-semibold text-slate-800 text-left">Due On Receipt</span>
                      </div>
                    </div>

                    {/* Items Table */}
                    <div className="border-b border-slate-300">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-[#3d3d3d] text-white">
                            <th className="py-2.5 px-3 text-center w-10 font-semibold">#</th>
                            <th className="py-2.5 px-3 text-left font-semibold">Item & Description</th>
                            <th className="py-2.5 px-3 text-right w-16 font-semibold">Qty</th>
                            <th className="py-2.5 px-3 text-right w-24 font-semibold">Rate</th>
                            <th className="py-2.5 px-3 text-right w-28 font-semibold">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {(() => {
                            const getItemLogo = (it: any) => {
                              const direct = it.imageUrl || it.logoUrl;
                              if (direct) return direct;
                              const nameKey = String(it.itemName || it.airlineName || '').trim().toUpperCase();
                              const codeKey = String(it.airlineCode || (it.flightNumber ? it.flightNumber.slice(0, 2) : '') || (nameKey.split(/\s+/)[0] || '')).trim().toUpperCase();
                              return itemLogosMap[nameKey] || itemLogosMap[codeKey] || '';
                            };
                            const anyHasLogo = (viewBill.items || []).some((x: any) => Boolean(getItemLogo(x)));
                            return (viewBill.items || []).map((it: any, idx: number) => {
                              const qty = Number(it.quantity || 1);
                              const total = Number(it.total || 0);
                              const rate = Number(it.unitPrice ?? (qty > 0 ? total / qty : total));
                              const rawDesc = it.itemName && it.description && !String(it.description).startsWith(it.itemName)
                                ? `${it.itemName}\n${it.description}`
                                : (it.description || it.itemName || 'Item');
                              const [firstLine, ...restLines] = String(rawDesc).split('\n');
                              const logoSrc = getItemLogo(it);

                              return (
                                <tr key={idx}>
                                  <td className="py-4 px-3 text-center text-slate-600 align-top">{idx + 1}</td>
                                  <td className="py-4 px-3 text-slate-800 align-top">
                                    <div className="flex items-start space-x-3">
                                      {anyHasLogo && (
                                        <div className="w-10 h-10 shrink-0 mt-0.5 flex items-center justify-center">
                                          {logoSrc ? (
                                            <img
                                              src={logoSrc}
                                              alt={firstLine}
                                              className="w-10 h-10 object-contain"
                                              onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                                            />
                                          ) : null}
                                        </div>
                                      )}
                                      <div>
                                        <div className="font-semibold text-slate-900">{firstLine}</div>
                                        {restLines.length > 0 && (
                                          <div className="text-[11px] text-slate-500 whitespace-pre-line mt-0.5 leading-relaxed">
                                            {restLines.join('\n')}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-4 px-3 text-right font-mono text-slate-700 align-top">
                                    {qty.toFixed(2)}
                                  </td>
                                  <td className="py-4 px-3 text-right font-mono text-slate-700 align-top">
                                    {rate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </td>
                                  <td className="py-4 px-3 text-right font-mono font-semibold text-slate-900 align-top">
                                    {total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </td>
                                </tr>
                              );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>

                    {/* Totals Block */}
                    <div className="flex justify-end">
                      <div className="w-full max-w-xs text-xs space-y-2">
                        <div className="flex justify-between px-3">
                          <span className="text-slate-600">Sub Total</span>
                          <span className="font-mono text-slate-800">
                            {Number(viewBill.subtotal || billTotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex justify-between px-3 font-bold text-slate-900">
                          <span>Total</span>
                          <span className="font-mono">
                            {viewBill.currency}{billTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                        {billPaid > 0 && (
                          <div className="flex justify-between px-3">
                            <span className="text-slate-600">Payments Made</span>
                            <span className="font-mono text-rose-600 font-semibold">
                              (-) {billPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between px-3 py-2 bg-slate-100 rounded font-bold text-slate-900">
                          <span>Balance Due</span>
                          <span className="font-mono">
                            {viewBill.currency}{balanceDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {(viewBill.notes || (Array.isArray((viewBill as any).payments) && (viewBill as any).payments.length > 0)) && (
                      <div className="pt-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
                        <div className="font-semibold text-slate-700">Notes:</div>
                        {Array.isArray((viewBill as any).payments) && (viewBill as any).payments.map((p: any, i: number) => (
                          <div key={i}>
                            {p.paymentDate || viewBill.billDate || '-'} - Paid {viewBill.currency} {Number(p.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{p.paymentMethod ? ` [${p.paymentMethod === 'IATA_EASY_PAY' ? 'BG-IATA Easy Pay' : String(p.paymentMethod).replace(/_/g, ' ')}]` : ''}
                          </div>
                        ))}
                        {viewBill.notes && (
                          <div className="whitespace-pre-line">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">Additional Note: </span>
                            {viewBill.notes}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Bill Attachments Panel (JPG, PNG, PDF) */}
                  <div className="glass-card p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center space-x-2">
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>Bill Attachments (JPG, PNG, PDF)</span>
                      </h3>
                      <label className="px-3 py-1.5 bg-sky-500 hover:bg-sky-600 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 transition cursor-pointer">
                        <Plus className="w-3.5 h-3.5" />
                        <span>{uploadingAttachment ? 'Uploading...' : 'Attach File'}</span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                          onChange={handleUploadBillAttachment}
                          disabled={uploadingAttachment}
                          className="hidden"
                        />
                      </label>
                    </div>
                    {Array.isArray(viewBill.attachments) && viewBill.attachments.length > 0 ? (
                      <div className="space-y-4">
                        {viewBill.attachments.map((att: any, idx: number) => {
                          const isImage =
                            att?.mimeType?.startsWith('image/') ||
                            /^data:image\//i.test(att?.dataUrl || '') ||
                            /\.(jpe?g|png|webp|gif)(\?.*)?$/i.test(att?.name || att?.dataUrl || '');
                          const isPdf =
                            att?.mimeType === 'application/pdf' ||
                            /^data:application\/pdf/i.test(att?.dataUrl || '') ||
                            /\.pdf(\?.*)?$/i.test(att?.name || att?.dataUrl || '');
                          return (
                            <div
                              key={idx}
                              className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
                            >
                              <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 text-xs">
                                <div className="flex items-center gap-2 min-w-0">
                                  <Paperclip className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                    {att.name}
                                  </span>
                                  {att.uploadedAt && (
                                    <span className="text-[10px] text-slate-400 shrink-0">
                                      ({att.uploadedAt})
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <a
                                    href={att.dataUrl}
                                    download={att.name}
                                    className="px-2 py-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg flex items-center gap-1 transition"
                                    title="Download attachment"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Download</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteBillAttachment(idx)}
                                    className="p-1 text-slate-400 hover:text-rose-500 transition cursor-pointer"
                                    title="Remove attachment"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="p-3 bg-white dark:bg-slate-950">
                                {isImage ? (
                                  <img
                                    src={att.dataUrl}
                                    alt={att.name || 'Attached image'}
                                    className="w-full max-h-[520px] object-contain rounded-lg mx-auto"
                                  />
                                ) : isPdf ? (
                                  <iframe
                                    src={att.dataUrl}
                                    title={att.name || 'Attached PDF'}
                                    className="w-full h-[520px] rounded-lg border border-slate-200 dark:border-slate-800"
                                  />
                                ) : (
                                  <p className="text-xs text-slate-500 py-2">
                                    Preview not available for this file type. Use Download above to view.
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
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
            );
          })() : (
          <div className="glass-card rounded-2xl overflow-hidden shadow-sm">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4 w-10" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={filteredBills.length > 0 && filteredBills.every((b) => b._id && selectedBillIds.includes(b._id))}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedBillIds(filteredBills.map((b) => b._id).filter(Boolean) as string[]);
                        } else {
                          setSelectedBillIds([]);
                        }
                      }}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                      title="Select All Bills"
                    />
                  </th>
                  <th className="p-4">Date / Due Date</th>
                  <th className="p-4">Order Ref</th>
                  <th className="p-4">Booking Ref</th>
                  <th className="p-4">Vendor</th>
                  <th className="p-4 text-right">Total Amount</th>
                  <th className="p-4 text-right">Due Balance</th>
                  <th className="p-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400">Loading bills...</td>
                  </tr>
                ) : filteredBills.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-12 text-center text-slate-400">
                      <ShoppingBag className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      <p>No bills found. Click "New Bill" to record a vendor purchase.</p>
                    </td>
                  </tr>
                ) : (
                  [...filteredBills]
                    .sort((a, b) => {
                      const dateA = String(a.billDate || '').slice(0, 10);
                      const dateB = String(b.billDate || '').slice(0, 10);
                      if (dateA !== dateB) return dateB.localeCompare(dateA);
                      const createdA = String(a.createdAt || '');
                      const createdB = String(b.createdAt || '');
                      if (createdA !== createdB) return createdB.localeCompare(createdA);
                      return String(b.orderNumber || b.billNumber || '').localeCompare(String(a.orderNumber || a.billNumber || ''));
                    })
                    .map((b) => {
                    const totalAmt = Number(b.totalAmount || 0);
                    const paidAmt = b.status === 'PAID' ? totalAmt : Number(b.paidAmount || 0);
                    const dueBal = Math.max(0, totalAmt - paidAmt);
                    const displayStatus = b.status === 'DRAFT' ? 'DRAFT' : (b.status === 'PAID' || dueBal <= 0 ? 'PAID' : 'DUE');

                    return (
                    <tr
                      key={b._id}
                      onClick={() => setViewBill(b)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition cursor-pointer"
                    >
                      <td className="p-4 w-10" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={Boolean(b._id && selectedBillIds.includes(b._id))}
                          onChange={(e) => {
                            if (!b._id) return;
                            const orderStr = String(b.orderNumber || '').trim().toUpperCase();
                            const isBaseOrderBill = Boolean(orderStr) && !/-\d+$/.test(orderStr);
                            const relatedIds = isBaseOrderBill
                              ? (filteredBills
                                  .filter((x) => x._id && String(x.orderNumber || '').trim().toUpperCase().replace(/-\d+$/, '') === orderStr)
                                  .map((x) => x._id!) as string[])
                              : [b._id!];
                            if (e.target.checked) {
                              setSelectedBillIds((prev) => Array.from(new Set([...prev, ...relatedIds])));
                            } else {
                              const removeSet = new Set(relatedIds);
                              setSelectedBillIds((prev) => prev.filter((id) => !removeSet.has(id)));
                            }
                          }}
                          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                        />
                      </td>
                      <td className="p-4 text-slate-500 font-mono">
                        <div className="font-bold text-slate-900 dark:text-slate-100">{b.billDate}</div>
                        {b.dueDate && !(b.status === 'PAID' || dueBal <= 0) && (
                          <div className="text-[10px] text-slate-400">Due: {b.dueDate}</div>
                        )}
                      </td>
                      <td className="p-4 font-mono">
                        {b.orderNumber ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openLinkedInvoice(b.orderNumber!);
                            }}
                            className="font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                            title={`Open Invoice ${b.orderNumber}`}
                          >
                            {b.orderNumber}
                          </button>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="p-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {(b as any).bookingReference || '-'}
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center space-x-1.5">
                          <Building className="w-3.5 h-3.5 text-slate-400" />
                          <span>{b.vendorName || 'Vendor'}</span>
                        </div>
                      </td>
                      <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        {b.currency} {totalAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                        {b.currency} {dueBal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-4 text-center">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                            displayStatus === 'PAID'
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                              : displayStatus === 'DUE'
                              ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          {displayStatus}
                        </span>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          ))}

      {/* Inline Create / Edit Bill Form */}
      {createModalOpen && (
        <div className="glass-card rounded-2xl w-full max-w-4xl shadow-sm overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center space-x-2">
                <ShoppingBag className="w-4 h-4 text-sky-500" />
                <span>{editingBill ? 'Edit Vendor Bill' : 'Create Vendor Bill'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer flex items-center space-x-1.5"
              >
                <X className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            </div>

            {error && (
              <div className="mx-6 mt-4 p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSaveBill} className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Bill Number *</label>
                  <input
                    type="text"
                    required
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Vendor *</label>
                  <select
                    required
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="">Select Vendor...</option>
                    {vendors.map((v) => (
                      <option key={v._id} value={v._id}>
                        {v.vendorName || v.displayName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Bill Date *</label>
                  <input
                    type="date"
                    required
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Order / Ref #</label>
                  <input
                    type="text"
                    placeholder="e.g. PO-987"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* Items Section */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Bill Items</span>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="text-xs font-semibold text-sky-500 hover:text-sky-600 flex items-center space-x-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {items.map((it, idx) => (
                    <div key={idx} className="flex items-start space-x-2">
                      <textarea
                        rows={3}
                        placeholder="Item description..."
                        value={it.description}
                        onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                        className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs leading-relaxed resize-y min-h-[72px]"
                      />
                      <input
                        type="number"
                        min="1"
                        placeholder="Qty"
                        value={it.quantity}
                        onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                        className="w-16 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono"
                      />
                      <input
                        type="number"
                        step="any"
                        placeholder="Price"
                        value={it.unitPrice}
                        onChange={(e) => handleItemChange(idx, 'unitPrice', e.target.value)}
                        className="w-28 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono"
                      />
                      <div className="w-24 text-right font-mono font-bold text-xs pt-2">
                        {currency} {it.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="p-2 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end items-center pt-2 border-t border-slate-100 dark:border-slate-800 space-x-3">
                  <span className="text-xs text-slate-500 font-semibold">Total Amount:</span>
                  <span className="text-sm font-mono font-bold text-sky-600 dark:text-sky-400">
                    {currency} {subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Additional bill notes or payment instructions..."
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-sky-500 hover:bg-sky-600 text-white rounded-xl text-xs font-semibold transition disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingBill ? 'Update Bill' : 'Save Bill'}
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

export default function BillsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Loading Bills...</div>}>
      <BillsContent />
    </Suspense>
  );
}
