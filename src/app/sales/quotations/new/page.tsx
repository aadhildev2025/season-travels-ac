'use client';

import React, { useEffect, useState, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi, getCachedData } from '@/lib/client-api';
import {
  findAirlineByIata,
  getAirlineLogoUrl,
  detectAirlineFromItemName,
} from '@/lib/countries';
import {
  FileText,
  Plus,
  Trash2,
  ArrowLeft,
  Save,
  Send,
  UserPlus,
  X,
  Sparkles,
  Plane,
  CheckCircle2,
  Calendar,
  DollarSign,
  Briefcase,
  User,
  Tag,
  Luggage,
  Image as ImageIcon,
  GripVertical,
} from 'lucide-react';

const BAGGAGE_OPTIONS = [
  '7+46 KG',
  '7+40 KG',
  '8+40 KG',
  '7+45 KG',
  '7+25 KG',
  '8+20 KG',
];

const PAYMENT_CURRENCIES = [
  'SEK',
  'DKK',
  'EUR',
  'NOK',
  'AED',
  'CHF',
  'USD',
  'LKR',
  'GBP',
];

interface QuotationItemRow {
  airlineCode: string;
  airlineName: string;
  logoUrl?: string;
  imageUrl?: string;
  flightNumber: string;
  description: string;
  baggage: string;
  inclusions: string;
  quantity: number;
  rate: number;
  discount: number;
  total: number;
  vendorCost: number;
}

function QuotationFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('id') || searchParams.get('edit') || null;
  const invoiceEditId = searchParams.get('invoiceId') || null;
  const isEditingInvoice = Boolean(invoiceEditId);
  const isEditing = Boolean(editId) || isEditingInvoice;
  const isInvoiceMode = searchParams.get('mode') === 'invoice' || isEditingInvoice;
  const { selectedCompany, selectedFY, user } = useApp();
  const descRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});

  const [customers, setCustomers] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [itemLogosMap, setItemLogosMap] = useState<Record<string, string>>({});
  const [activeDropdownIdx, setActiveDropdownIdx] = useState<number | null>(null);
  const [draggedItemIdx, setDraggedItemIdx] = useState<number | null>(null);
  const [dragOverItemIdx, setDragOverItemIdx] = useState<number | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);

  // Customer Form State
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerCompanyName, setCustomerCompanyName] = useState('');

  // Quotation Meta State
  const [referenceNumber, setReferenceNumber] = useState('');
  const [quotationNumber, setQuotationNumber] = useState('');
  const [quotationDate, setQuotationDate] = useState(new Date().toISOString().split('T')[0]);
  const [validUntil, setValidUntil] = useState(
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [expiryHours, setExpiryHours] = useState<number>(24);
  const [quotePaymentStatus, setQuotePaymentStatus] = useState<string>('DUE');
  const [hideTotalOnPdf, setHideTotalOnPdf] = useState<boolean>(false);
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState<boolean>(false);
  const [existingStatus, setExistingStatus] = useState<string>('');
  const [convertedInvoiceId, setConvertedInvoiceId] = useState<string>('');
  const [currency, setCurrency] = useState('SEK');
  const [salesperson, setSalesperson] = useState('');
  const [subject, setSubject] = useState('');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');

  // Item rows
  const [items, setItems] = useState<QuotationItemRow[]>([
    {
      airlineCode: '',
      airlineName: '',
      logoUrl: '',
      flightNumber: '',
      description: '',
      baggage: '',
      inclusions: '',
      quantity: 1,
      rate: 0,
      discount: 0,
      total: 0,
      vendorCost: 0,
    },
  ]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [topNotification, setTopNotification] = useState<string | null>(null);

  // Quick Add Customer Modal
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [customerType, setCustomerType] = useState<'INDIVIDUAL' | 'BUSINESS'>('INDIVIDUAL');
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newOrgNumber, setNewOrgNumber] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerModalError, setCustomerModalError] = useState('');

  // Load initial data
  useEffect(() => {
    if (!selectedCompany?._id) return;

    // 1. Fetch Customers
    fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=200`).then((res) => {
      if (res.success) {
        setCustomers(res.data?.customers || []);
      }
    });

    // 2. Fetch Users (for Salesperson dropdown)
    fetchApi('/api/users').then((res) => {
      if (res.success) {
        setUsersList(res.data || []);
      }
    });

    // 3. Fetch Catalog Items from Item section (preserving custom drag-and-drop order)
    const applyCatalogOrder = (list: any[]) => {
      let ordered = list;
      try {
        const rawOrder = localStorage.getItem(`season_travels_item_order_${selectedCompany._id || 'all'}`);
        if (rawOrder) {
          const savedIds: string[] = JSON.parse(rawOrder);
          if (Array.isArray(savedIds) && savedIds.length > 0) {
            const orderMap = new Map(savedIds.map((id, idx) => [id, idx]));
            ordered = [...list].sort((a: any, b: any) => {
              const idxA = a._id && orderMap.has(a._id) ? orderMap.get(a._id)! : Number.MAX_SAFE_INTEGER;
              const idxB = b._id && orderMap.has(b._id) ? orderMap.get(b._id)! : Number.MAX_SAFE_INTEGER;
              return idxA - idxB;
            });
          }
        }
      } catch {}
      return ordered;
    };
    const itemsUrl = `/api/items?companyId=${selectedCompany._id}`;
    const itemsLiteUrl = `/api/items?companyId=${selectedCompany._id}&excludeImages=1`;
    let initialLogos: Record<string, string> = {};
    try {
      const raw = localStorage.getItem(`st_item_logos_${selectedCompany._id}`);
      if (raw) {
        initialLogos = JSON.parse(raw);
        setItemLogosMap(initialLogos);
      }
    } catch {}
    fetchApi(`/api/items?action=logos&companyId=${selectedCompany._id}`).then((lRes) => {
      if (lRes.success && lRes.data && typeof lRes.data === 'object') {
        setItemLogosMap(lRes.data);
        try {
          localStorage.setItem(`st_item_logos_${selectedCompany._id}`, JSON.stringify(lRes.data));
        } catch {}
      }
    });

    const cachedItems = getCachedData<any[]>(itemsLiteUrl) || getCachedData<any[]>(itemsUrl);
    if (Array.isArray(cachedItems) && cachedItems.length > 0) {
      setCatalogItems(applyCatalogOrder(cachedItems));
    }
    fetchApi(itemsLiteUrl).then((liteRes) => {
      if (liteRes.success && Array.isArray(liteRes.data)) {
        setCatalogItems(applyCatalogOrder(liteRes.data));
      }
    });

    // 4. If NOT editing, fetch next quotation or invoice number
    if (!editId && !invoiceEditId) {
      if (isInvoiceMode) {
        fetchApi(`/api/invoices?companyId=${selectedCompany._id}&action=next-number`).then((res) => {
          if (res.success && res.data?.invoiceNumber) {
            setQuotationNumber(res.data.invoiceNumber);
          }
        });
        setValidUntil(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
      } else {
        fetchApi(`/api/quotations?companyId=${selectedCompany._id}&action=next-number`).then((res) => {
          if (res.success && res.data?.quotationNumber) {
            setQuotationNumber(res.data.quotationNumber);
          }
        });
      }
    }

    // 4b. If EDITING INVOICE, fetch existing invoice
    if (invoiceEditId) {
      fetchApi(`/api/invoices?companyId=${selectedCompany._id}&id=${invoiceEditId}`).then((res) => {
        if (res.success && res.data) {
          const inv = res.data;
          setQuotationNumber(inv.invoiceNumber || '');
          setReferenceNumber(inv.bookingReference || inv.pnr || '');
          setQuotationDate(inv.invoiceDate || '');
          setValidUntil(inv.dueDate || '');
          setQuotePaymentStatus(inv.quotePaymentStatus || inv.paymentStatus || 'DUE');
          setSalesperson(inv.salesperson || '');
          setSubject(inv.subject || '');
          setNotes(inv.notes || '');
          setTerms(inv.terms || '');
          if (inv.currency) {
            setCurrency(inv.currency);
          }
          setCustomerId(inv.customerId || '');
          setCustomerName(inv.customerName || '');
          setCustomerEmail(inv.customerEmail || '');
          setCustomerMobile(inv.customerMobile || '');

          if (inv.customerName) {
            const parts = inv.customerName.trim().split(/\s+/);
            setFirstName(parts[0] || '');
            setLastName(parts.slice(1).join(' ') || '');
          }

          if (inv.items && inv.items.length > 0) {
            setItems(
              inv.items.map((it: any) => ({
                airlineCode: it.airlineCode || '',
                airlineName: it.airlineName || '',
                logoUrl: it.imageUrl || it.logoUrl || '',
                imageUrl: it.imageUrl || it.logoUrl || '',
                flightNumber: it.flightNumber || '',
                description: it.description || it.route || '',
                baggage: it.baggage || '',
                inclusions: it.inclusions || '',
                quantity: it.quantity || 1,
                rate: it.rate || it.unitPrice || 0,
                discount: it.discount || 0,
                total: it.total || 0,
                vendorCost: it.vendorCost || 0,
              }))
            );
          }
        }
      });
    }

    // 4. If EDITING, fetch existing quotation
    if (editId) {
      fetchApi(`/api/quotations?companyId=${selectedCompany._id}&id=${editId}`).then((res) => {
        if (res.success && res.data) {
          const q = res.data;
          setQuotationNumber(q.quotationNumber || '');
          setReferenceNumber(q.referenceNumber || '');
          setQuotationDate(q.quotationDate || '');
          setValidUntil(q.validUntil || '');
          setExpiryHours(
            q.expiryHours !== undefined && q.expiryHours !== null && !isNaN(Number(q.expiryHours))
              ? Number(q.expiryHours)
              : 24
          );
          setQuotePaymentStatus(q.quotePaymentStatus || 'DUE');
          setHideTotalOnPdf(Boolean(q.hideTotalOnPdf));
          setExistingStatus(q.status || '');
          setConvertedInvoiceId(q.convertedInvoiceId || '');
          setSalesperson(q.salesperson || '');
          setSubject(q.subject || '');
          setNotes(q.notes || '');
          setTerms(q.terms || '');
          if (q.currency) {
            setCurrency(q.currency);
          }
          setCustomerId(q.customerId || '');
          setCustomerName(q.customerName || '');
          setCustomerEmail(q.customerEmail || '');
          setCustomerMobile(q.customerMobile || '');

          // Split name into first & last name
          let fn = '';
          let ln = '';
          if (q.customerName) {
            const parts = q.customerName.trim().split(/\s+/);
            fn = parts[0] || '';
            ln = parts.slice(1).join(' ') || '';
          }
          setFirstName(fn);
          setLastName(ln);

          if (q.items && q.items.length > 0) {
            setItems(
              q.items.map((it: any) => ({
                airlineCode: it.airlineCode || '',
                airlineName: it.airlineName || '',
                logoUrl: it.logoUrl || it.imageUrl || '',
                flightNumber: it.flightNumber || '',
                description: it.description || it.route || '',
                baggage: it.baggage || '',
                inclusions: it.inclusions || '',
                quantity: it.quantity || 1,
                rate: it.rate || it.unitPrice || 0,
                discount: it.discount || 0,
                total: it.total || 0,
                vendorCost: it.vendorCost || 0,
              }))
            );
          }
        }
      });
    }

    // Set default currency from company
    if (selectedCompany?.defaultCurrency && !editId && !invoiceEditId) {
      setCurrency(selectedCompany.defaultCurrency);
    }

    // Set default salesperson to logged in user
    if (user?.name && !salesperson) {
      setSalesperson(user.name);
    }

    // Set default terms (prefer user's last saved Terms & Conditions until changed)
    if (!editId && !invoiceEditId && typeof window !== 'undefined') {
      const savedTerms = localStorage.getItem(`st_saved_terms_${selectedCompany?._id || 'default'}`);
      if (savedTerms !== null && savedTerms !== '') {
        setTerms(savedTerms);
      } else if (selectedCompany?.termsAndConditions && !terms) {
        setTerms(selectedCompany.termsAndConditions);
      } else if (!terms) {
        setTerms('Payment due within 14 days. Prices subject to airline availability.');
      }
    } else if (selectedCompany?.termsAndConditions && !terms) {
      setTerms(selectedCompany.termsAndConditions);
    } else if (!terms) {
      setTerms('Payment due within 14 days. Prices subject to airline availability.');
    }

    setLoadingInitial(false);
  }, [selectedCompany, user, editId, invoiceEditId]);

  // When first name changes: auto-derive Display Name (first + last name)
  const handleFirstNameChange = (val: string) => {
    setFirstName(val);
    const full = [val.trim(), lastName.trim()].filter(Boolean).join(' ');
    setCustomerName(full);
  };

  // When last name changes: auto-derive Display Name (first + last name)
  const handleLastNameChange = (val: string) => {
    setLastName(val);
    const full = [firstName.trim(), val.trim()].filter(Boolean).join(' ');
    setCustomerName(full);
  };

  // When customer is selected from dropdown
  const handleCustomerSelect = (id: string) => {
    setCustomerId(id);
    const selected = customers.find((c) => c._id === id || c.customerId === id);
    if (selected) {
      let fn = selected.firstName || '';
      let ln = selected.lastName || '';
      if (!fn && !ln && (selected.displayName || selected.fullName)) {
        const parts = (selected.displayName || selected.fullName).trim().split(/\s+/);
        fn = parts[0] || '';
        ln = parts.slice(1).join(' ') || '';
      }
      setFirstName(fn);
      setLastName(ln);
      const displayName = selected.displayName || selected.fullName || [fn, ln].filter(Boolean).join(' ');
      setCustomerName(displayName);
      setCustomerEmail(selected.email || '');
      setCustomerMobile(selected.mobile || '');
      setCustomerCompanyName(selected.companyName || '');
    } else {
      setFirstName('');
      setLastName('');
      setCustomerName('');
      setCustomerEmail('');
      setCustomerMobile('');
      setCustomerCompanyName('');
    }
  };

  // Auto update Display Name in Quick Add Customer Modal
  useEffect(() => {
    if (customerType === 'INDIVIDUAL') {
      const full = [newFirstName.trim(), newLastName.trim()].filter(Boolean).join(' ');
      setNewDisplayName(full);
    } else {
      setNewDisplayName(newCompanyName.trim() || newFirstName.trim());
    }
  }, [newFirstName, newLastName, newCompanyName, customerType]);

  // Quick Add Customer Handler
  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDisplayName.trim()) {
      setCustomerModalError('Please enter customer first name or display name.');
      return;
    }
    if (!selectedCompany?._id) {
      setCustomerModalError('No company selected.');
      return;
    }
    setSavingCustomer(true);
    setCustomerModalError('');

    const res = await fetchApi('/api/customers', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        customerType,
        firstName: customerType === 'BUSINESS' ? '' : newFirstName.trim(),
        lastName: customerType === 'BUSINESS' ? '' : newLastName.trim(),
        companyName: newCompanyName.trim(),
        organizationNumber: newOrgNumber.trim(),
        displayName: newDisplayName.trim(),
        fullName: newDisplayName.trim(),
        email: newEmail.trim(),
        mobile: newMobile.trim(),
        preferredCurrency: currency || selectedCompany.defaultCurrency || 'SEK',
        country: selectedCompany.country || 'Sweden',
        address: '',
      }),
    });

    if (res.success && res.data) {
      const added = res.data;
      setCustomers((prev) => [added, ...prev]);
      setCustomerId(added.customerId || added._id);
      setFirstName(customerType === 'BUSINESS' ? '' : newFirstName.trim());
      setLastName(customerType === 'BUSINESS' ? '' : newLastName.trim());
      setCustomerName(added.displayName || added.fullName);
      setCustomerCompanyName(added.companyName || newCompanyName.trim());
      setCustomerEmail(newEmail.trim());
      setCustomerMobile(newMobile.trim());
      setCustomerModalOpen(false);

      // Reset modal fields
      setNewFirstName('');
      setNewLastName('');
      setNewCompanyName('');
      setNewOrgNumber('');
      setNewDisplayName('');
      setNewEmail('');
      setNewMobile('');
      setCustomerType('INDIVIDUAL');
    } else {
      setCustomerModalError(res.error || 'Failed to save customer');
    }
    setSavingCustomer(false);
  };

  // Item table handlers
  const handleItemChange = (index: number, field: keyof QuotationItemRow, value: any) => {
    const updated = [...items];
    const current = { ...updated[index], [field]: value };
    if (field === 'description' && !/baggage/i.test(String(value || ''))) {
      current.baggage = '';
    }

    // Calculate item total: (quantity * rate) - discount
    const qty = Number(current.quantity) || 1;
    const rate = Number(current.rate) || 0;
    const disc = Number(current.discount) || 0;
    current.total = Math.max(0, qty * rate - disc);

    updated[index] = current;
    setItems(updated);
  };

  // Hydrate missing item logos from catalogItems or itemLogosMap when editing
  useEffect(() => {
    if (catalogItems.length === 0 && Object.keys(itemLogosMap).length === 0) return;
    setItems((prev) => {
      let changed = false;
      const next = prev.map((it) => {
        if (it.logoUrl) return it;
        const cleanName = (it.airlineName || '').trim().toUpperCase();
        const codeKey = String(it.airlineCode || (cleanName.split(/\s+/)[0] || '')).trim().toUpperCase();
        const cat = catalogItems.find(
          (ci: any) =>
            (cleanName && (ci.name || '').trim().toUpperCase() === cleanName) ||
            (it.airlineCode && ci.airlineCode && String(ci.airlineCode).toUpperCase() === String(it.airlineCode).toUpperCase())
        );
        const resolved = cat?.imageUrl || itemLogosMap[cleanName] || itemLogosMap[codeKey] || '';
        if (resolved) {
          changed = true;
          return { ...it, logoUrl: resolved, imageUrl: resolved };
        }
        return it;
      });
      return changed ? next : prev;
    });
  }, [catalogItems, itemLogosMap]);

  // Apply catalog item fields (uploaded logo, price, description) to an item row
  const applyCatalogItemToRow = (current: QuotationItemRow, ci: any): QuotationItemRow => {
    const next = { ...current };
    const cleanName = (ci.name || '').trim().toUpperCase();
    const codeKey = String(ci.airlineCode || (cleanName.split(/\s+/)[0] || '')).trim().toUpperCase();
    const resolvedLogo = ci.imageUrl || itemLogosMap[cleanName] || itemLogosMap[codeKey] || '';
    next.airlineName = cleanName;
    next.airlineCode = ci.airlineCode || '';
    next.logoUrl = resolvedLogo;
    next.imageUrl = resolvedLogo;

    if (ci.price && Number(ci.price) > 0) {
      next.rate = Number(ci.price);
      const qty = Number(next.quantity) || 1;
      const disc = Number(next.discount) || 0;
      next.total = Math.max(0, qty * next.rate - disc);
    }

    const descParts: string[] = [];
    if (ci.description && ci.description.trim()) {
      descParts.push(ci.description.trim());
    }
    if (ci.baggage && ci.baggage.trim()) {
      const cleanBag = ci.baggage.replace(/^BAGGAGE\s*\*\*/i, '').replace(/\*\*$/i, '').trim();
      if (cleanBag) {
        descParts.push(cleanBag);
        next.baggage = cleanBag;
      }
    }
    if (descParts.length > 0) {
      const newBlock = descParts.join('\n');
      if (next.description && !next.description.includes(newBlock)) {
        next.description = `${next.description}\n${newBlock}`;
      } else if (!next.description) {
        // Leave blank lines at the top so the user can type flight details above the catalog description
        next.description = `\n\n${newBlock}`;
      }
    }
    return next;
  };

  const focusDescriptionTop = (index: number) => {
    requestAnimationFrame(() => {
      const el = descRefs.current[index];
      if (el) {
        el.focus();
        el.setSelectionRange(0, 0);
        el.scrollTop = 0;
      }
    });
  };

  // Item Name Input in Item Row (auto-matches catalog items from Item section)
  const handleItemNameInput = (index: number, val: string) => {
    const upper = val.toUpperCase();
    const updated = [...items];
    let current = { ...updated[index] };
    const clean = upper.trim();

    current.airlineName = upper;

    const exactMatch = clean
      ? catalogItems.find((ci: any) => (ci.name || '').trim().toUpperCase() === clean)
      : null;

    if (exactMatch) {
      current = applyCatalogItemToRow(current, exactMatch);
    } else {
      current.airlineCode = '';
      current.logoUrl = '';
      current.imageUrl = '';
    }

    // Show catalog dropdown when typing
    if (clean.length > 0) {
      setActiveDropdownIdx(index);
    } else {
      setActiveDropdownIdx(null);
    }

    updated[index] = current;
    setItems(updated);
  };

  // Select a catalog item from the dropdown
  const selectCatalogItem = (index: number, ci: any) => {
    const updated = [...items];
    updated[index] = applyCatalogItemToRow(updated[index], ci);
    setItems(updated);
    setActiveDropdownIdx(null);
    focusDescriptionTop(index);
  };

  const handleItemNameBlur = (index: number) => {
    // Delay closing dropdown so click on dropdown item can register
    setTimeout(() => {
      setActiveDropdownIdx((prev) => (prev === index ? null : prev));
    }, 200);
  };

  // Built-in presets for CHILD and INFANT
  const PRESET_SPECIAL_ITEMS = [
    {
      _id: 'preset-child',
      name: 'CHILD',
      description: '2-11 YEARS',
      baggage: '7+40KG',
      price: 0,
    },
    {
      _id: 'preset-infant',
      name: 'INFANT',
      description: '',
      baggage: '10KG',
      price: 0,
    },
  ];

  // Get filtered catalog items matching user input
  const getFilteredCatalogItems = (query: string) => {
    const q = query.trim().toUpperCase();
    if (!q) return [];

    // Combine database catalog items with built-in presets
    const allItems = [...catalogItems];
    if (!allItems.some((ci) => (ci.name || '').toUpperCase().trim() === 'CHILD')) {
      allItems.push(PRESET_SPECIAL_ITEMS[0]);
    }
    if (!allItems.some((ci) => (ci.name || '').toUpperCase().trim() === 'INFANT')) {
      allItems.push(PRESET_SPECIAL_ITEMS[1]);
    }

    return allItems.filter((ci: any) => {
      const name = (ci.name || '').toUpperCase();
      const desc = (ci.description || '').toUpperCase();
      const bag = (ci.baggage || '').toUpperCase();
      return (
        name.includes(q) ||
        desc.includes(q) ||
        bag.includes(q) ||
        q.includes(name) ||
        (name === 'CHILD' && (q.includes('CH') || q.includes('KID') || q.includes('CHILD'))) ||
        (name === 'INFANT' && (q.includes('INF') || q.includes('BABY') || q.includes('INFANT')))
      );
    });
  };

  // Apply Baggage Allowance from Dropdown
  const applyBaggage = (index: number, baggageText: string) => {
    if (!baggageText) return;
    const updated = [...items];
    const current = { ...updated[index] };
    const baggageLine = `Baggage ** ${baggageText.replace(/\s+/g, '')} **`;

    // Smart replace or append in description
    let desc = current.description || '';
    const baggageRegex = /Baggage\s*\*\*[^*]+\*\*/i;
    if (baggageRegex.test(desc)) {
      desc = desc.replace(baggageRegex, baggageLine);
    } else {
      desc = desc.trim() ? `${desc.trim()}\n${baggageLine}` : baggageLine;
    }

    current.description = desc;
    current.baggage = baggageText;
    updated[index] = current;
    setItems(updated);
  };

  // Smart snippet inclusion appender
  const appendInclusions = (index: number) => {
    const updated = [...items];
    const current = { ...updated[index] };
    const bagChoice = current.baggage || '7+40 KG';
    const baggageLine = `Baggage ** ${bagChoice.replace(/\s+/g, '')} **`;
    const checkinLine = 'ONLINE CHECK IN & SEATS SELECTION INCLUDED';

    let desc = (current.description || '').trim();
    const baggageRegex = /Baggage\s*\*\*[^*]+\*\*/i;
    if (baggageRegex.test(desc)) {
      desc = desc.replace(baggageRegex, baggageLine);
    } else if (!desc.toLowerCase().includes('baggage')) {
      desc = desc ? `${desc}\n${baggageLine}` : baggageLine;
    }

    if (!desc.includes(checkinLine)) {
      desc = desc ? `${desc}\n${checkinLine}` : checkinLine;
    }

    current.description = desc;
    current.baggage = bagChoice;
    current.inclusions = checkinLine;
    updated[index] = current;
    setItems(updated);
  };

  const addItemRow = () => {
    setItems([
      ...items,
      {
        airlineCode: '',
        airlineName: '',
        logoUrl: '',
        flightNumber: '',
        description: '',
        baggage: '',
        inclusions: '',
        quantity: 1,
        rate: 0,
        discount: 0,
        total: 0,
        vendorCost: 0,
      },
    ]);
  };

  const removeItemRow = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  // Totals
  const subtotal = items.reduce((acc, it) => acc + (Number(it.quantity) || 1) * (Number(it.rate) || 0), 0);
  const totalDiscount = items.reduce((acc, it) => acc + (Number(it.discount) || 0), 0);
  const totalAmount = Math.max(0, subtotal - totalDiscount);
  const totalVendorCost = items.reduce((acc, it) => acc + (Number(it.vendorCost) || 0), 0);
  const profitTotal = Math.max(0, totalAmount - totalVendorCost);
  const displayCurrency = currency || selectedCompany?.defaultCurrency || 'SEK';

  // Submit Handler: Draft vs Sent
  const handleSaveQuotation = async (status: 'DRAFT' | 'SENT') => {
    setError('');

    if (!selectedCompany?._id || !selectedFY?._id) {
      setError('Please select a company and an active Financial Year.');
      return;
    }

    const finalCustomerName = (customerName || [firstName, lastName].filter(Boolean).join(' ')).trim();
    if (!finalCustomerName) {
      setError('Please enter a customer first name, last name, or display name.');
      return;
    }

    if (!quotationNumber.trim()) {
      setError(isInvoiceMode ? 'Invoice Number is required.' : 'Quote Number is required.');
      return;
    }

    setSaving(true);

    if (isInvoiceMode) {
      const invoicePayload = {
        companyId: selectedCompany._id,
        financialYearId: selectedFY._id,
        invoiceNumber: quotationNumber.trim(),
        customerId: customerId || `WALKIN-${Date.now()}`,
        customerName: finalCustomerName,
        customerEmail: customerEmail.trim(),
        customerMobile: customerMobile.trim(),
        bookingReference: referenceNumber.trim(),
        pnr: referenceNumber.trim(),
        salesperson: salesperson.trim(),
        subject: subject.trim(),
        invoiceDate: quotationDate,
        dueDate: validUntil,
        quotePaymentStatus,
        paymentStatus: status === 'DRAFT' ? 'DRAFT' : quotePaymentStatus,
        currency: currency || selectedCompany.defaultCurrency || 'SEK',
        exchangeRate: 1,
        items: items.map((it) => {
          const rawImg = it.imageUrl || it.logoUrl || '';
          const safeImg = rawImg.startsWith('data:') && rawImg.length > 8192 ? '' : rawImg;
          return {
          airlineCode: it.airlineCode,
          airlineName: it.airlineName,
          imageUrl: safeImg,
          flightNumber: it.flightNumber,
          description: it.description,
          baggage: it.baggage,
          inclusions: it.inclusions,
          quantity: Number(it.quantity) || 1,
          rate: Number(it.rate) || 0,
          unitPrice: Number(it.rate) || 0,
          discount: Number(it.discount) || 0,
          total: Number(it.total) || 0,
          vendorCost: Number(it.vendorCost) || 0,
          passengerName: finalCustomerName || 'Passenger',
          route: (() => {
            const firstLine = it.description ? it.description.split('\n')[0].trim() : '';
            const isValidRoute = firstLine && !firstLine.toLowerCase().includes('baggage') && !firstLine.toLowerCase().includes('online check');
            return isValidRoute ? firstLine.slice(0, 60) : (it.airlineName ? `${it.airlineName} Flight` : 'Flight Option');
          })(),
          };
        }),
        subtotal,
        discountAmount: totalDiscount,
        totalAmount,
        notes,
        terms,
      };

      const invRes = await fetchApi('/api/invoices', {
        method: isEditingInvoice ? 'PUT' : 'POST',
        body: JSON.stringify(
          isEditingInvoice
            ? { id: invoiceEditId, editInvoice: true, ...invoicePayload }
            : invoicePayload
        ),
      });

      if (invRes.success) {
        setTopNotification(
          isEditingInvoice
            ? `✓ Invoice ${invRes.data?.invoiceNumber || quotationNumber} updated successfully`
            : `✓ Invoice ${invRes.data?.invoiceNumber || quotationNumber} created successfully`
        );
        setTimeout(() => {
          router.push('/sales/invoices');
        }, 700);
      } else {
        setError(invRes.error || (isEditingInvoice ? 'Failed to update invoice.' : 'Failed to create invoice.'));
        setSaving(false);
      }
      return;
    }

    const isAlreadyInvoiced =
      existingStatus === 'INVOICED' ||
      existingStatus === 'CONVERTED' ||
      Boolean(convertedInvoiceId);
    const finalStatus = isAlreadyInvoiced ? 'INVOICED' : status;

    const payload = {
      companyId: selectedCompany._id,
      financialYearId: selectedFY._id,
      quotationNumber: quotationNumber.trim(),
      referenceNumber: referenceNumber.trim(),
      bookingReference: referenceNumber.trim(),
      pnr: referenceNumber.trim(),
      customerId,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      displayName: finalCustomerName,
      customerName: finalCustomerName,
      customerEmail: customerEmail.trim(),
      customerMobile: customerMobile.trim(),
      salesperson: salesperson.trim(),
      subject: subject.trim(),
      quotationDate,
      validUntil,
      expiryHours,
      quotePaymentStatus,
      hideTotalOnPdf,
      currency: currency || selectedCompany.defaultCurrency || 'SEK',
      exchangeRate: 1,
      items: items.map((it) => {
        const rawImg = it.imageUrl || it.logoUrl || '';
        const safeImg = rawImg.startsWith('data:') && rawImg.length > 8192 ? '' : rawImg;
        return {
        airlineCode: it.airlineCode,
        airlineName: it.airlineName,
        imageUrl: safeImg,
        flightNumber: it.flightNumber,
        description: it.description,
        baggage: it.baggage,
        inclusions: it.inclusions,
        quantity: Number(it.quantity) || 1,
        rate: Number(it.rate) || 0,
        discount: Number(it.discount) || 0,
        total: Number(it.total) || 0,
        vendorCost: Number(it.vendorCost) || 0,
        passengerName: finalCustomerName || 'Passenger',
        route: (() => {
          const firstLine = it.description ? it.description.split('\n')[0].trim() : '';
          const isValidRoute = firstLine && !firstLine.toLowerCase().includes('baggage') && !firstLine.toLowerCase().includes('online check');
          return isValidRoute ? firstLine.slice(0, 60) : (it.airlineName ? `${it.airlineName} Flight` : 'Flight Option');
        })(),
        };
      }),
      subtotal,
      discountAmount: totalDiscount,
      totalAmount,
      vendorCostTotal: totalVendorCost,
      profitTotal,
      notes,
      terms,
      status: finalStatus,
    };

    const method = isEditing ? 'PUT' : 'POST';
    const bodyPayload = isEditing ? { id: editId, ...payload } : payload;

    const res = await fetchApi('/api/quotations', {
      method,
      body: JSON.stringify(bodyPayload),
    });

    if (res.success) {
      setTopNotification(
        isEditing
          ? '✓ Quotation & customer details updated successfully'
          : status === 'DRAFT'
          ? '✓ Quotation saved as Draft successfully'
          : '✓ Quotation saved and marked as Sent'
      );
      setTimeout(() => {
        router.push(`/sales/quotations?saved=${status.toLowerCase()}`);
      }, 900);
    } else {
      setError(res.error || 'Failed to save quotation.');
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        {/* Top Slide-down Notification Popup */}
        {topNotification && (
          <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 animate-in fade-in slide-in-from-top-4">
            <div className="flex items-center space-x-2 px-5 py-3 bg-emerald-600 text-white font-semibold text-xs rounded-2xl shadow-xl shadow-emerald-600/30 border border-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              <span>{topNotification}</span>
            </div>
          </div>
        )}

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto max-w-6xl mx-auto w-full">
          {/* Breadcrumb & Navigation */}
          <div className="flex items-center justify-between">
            <Link
              href={isInvoiceMode ? '/sales/invoices' : '/sales/quotations'}
              className="flex items-center space-x-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isInvoiceMode ? 'Back to Invoices' : 'Back to Quotes'}</span>
            </Link>

            <div className="flex items-center space-x-2">
              <CountryFlag country={selectedCompany?.country} code={selectedCompany?.code} size="sm" />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {selectedCompany?.name} ({selectedCompany?.defaultCurrency})
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <FileText className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>
                  {isEditingInvoice
                    ? `Edit Invoice: ${quotationNumber}`
                    : isEditing
                    ? `Edit Quote: ${quotationNumber}`
                    : isInvoiceMode
                    ? 'Create New Invoice'
                    : 'Create New Price Quote'}
                </span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isEditingInvoice
                  ? 'Update invoice and customer details. Changes reflect on the invoice & PDF.'
                  : isEditing
                  ? 'Update quote and customer details. Changes reflect on quote & invoice PDF.'
                  : isInvoiceMode
                  ? 'Create a direct invoice without a quote — invoice number continues sequentially.'
                  : 'Generate professional air ticket quotes with item details and baggage inclusions'}
              </p>
            </div>

            {/* Top Quick Actions */}
            <div className="flex items-center space-x-2.5">
            {isEditing ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveQuotation('SENT')}
                  className="px-5 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Updating...' : isEditingInvoice ? 'Update Invoice' : 'Update Quote'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveQuotation('DRAFT')}
                    className="px-4 py-2 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs rounded-xl flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5 text-amber-500" />
                    <span>Save as Draft</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveQuotation('SENT')}
                    className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isInvoiceMode ? 'Create Invoice' : 'Save'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs rounded-xl">
              {error}
            </div>
          )}

          {/* Quotation Header & Meta Form */}
          <div className="glass-card p-6 rounded-2xl space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center space-x-2">
              <User className="w-4 h-4" />
              <span>Customer & Quote Details</span>
            </h2>

            <div className="space-y-3">
              {/* 1. Searchable Customer Selection with Quick-Add */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Search Existing Customer
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="relative w-full max-w-md shrink-0">
                    <input
                      type="text"
                      value={customerDropdownOpen ? customerSearch : (customerName ? `${customerName}${customerCompanyName ? ` (${customerCompanyName})` : ''}` : customerSearch)}
                      onFocus={() => {
                        setCustomerDropdownOpen(true);
                        setCustomerSearch('');
                      }}
                      onBlur={() => setTimeout(() => setCustomerDropdownOpen(false), 180)}
                      onChange={(e) => {
                        setCustomerSearch(e.target.value);
                        setCustomerDropdownOpen(true);
                      }}
                      placeholder="Type customer name, company, email or phone..."
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                    {customerDropdownOpen && (() => {
                      const q = customerSearch.trim().toLowerCase();
                      const matched = customers.filter((c) => {
                        if (!q) return true;
                        return (
                          (c.displayName || '').toLowerCase().includes(q) ||
                          (c.fullName || '').toLowerCase().includes(q) ||
                          (c.companyName || '').toLowerCase().includes(q) ||
                          (c.email || '').toLowerCase().includes(q) ||
                          (c.mobile || '').toLowerCase().includes(q) ||
                          (c.customerId || '').toLowerCase().includes(q)
                        );
                      });
                      return (
                        <div className="absolute z-50 left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl max-h-64 flex flex-col overflow-hidden">
                          <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-slate-800">
                            {matched.length === 0 ? (
                              <div className="p-3 text-center text-xs text-slate-500">
                                No matching customer found
                              </div>
                            ) : (
                              matched.slice(0, 50).map((c) => (
                                <button
                                  key={c._id || c.customerId}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleCustomerSelect(c.customerId || c._id);
                                    setCustomerSearch('');
                                    setCustomerDropdownOpen(false);
                                  }}
                                  className="w-full text-left px-3 py-2 hover:bg-sky-50 dark:hover:bg-sky-950/40 transition flex items-center justify-between gap-2 cursor-pointer"
                                >
                                  <div className="min-w-0">
                                    <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                                      {c.displayName || c.fullName} {c.companyName ? `(${c.companyName})` : ''}
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-mono truncate">
                                      {c.email || c.mobile || c.customerId}
                                    </div>
                                  </div>
                                </button>
                              ))
                            )}
                          </div>
                          <div className="border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shrink-0">
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                if (matched.length === 0 && customerSearch.trim()) {
                                  const parts = customerSearch.trim().split(/\s+/);
                                  setNewFirstName(parts[0] || '');
                                  setNewLastName(parts.slice(1).join(' ') || '');
                                }
                                setCustomerDropdownOpen(false);
                                setCustomerModalOpen(true);
                              }}
                              className="w-full text-left px-3 py-2.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 flex items-center space-x-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>
                                {matched.length === 0 && customerSearch.trim()
                                  ? `Add "${customerSearch.trim()}"`
                                  : 'New Customer'}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {customerName && (
                    <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/70 text-[11px] text-slate-700 dark:text-slate-300">
                      <span className="font-bold text-slate-900 dark:text-white">{customerName}</span>
                      {customerCompanyName && <span>({customerCompanyName})</span>}
                      {customerEmail && <span className="font-mono text-slate-500">• {customerEmail}</span>}
                      {customerMobile && <span className="font-mono text-slate-500">• {customerMobile}</span>}
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Quote / Invoice Number (Auto-generated & Editable) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  {isInvoiceMode ? 'Invoice Number *' : 'Quote Number *'}
                </label>
                <input
                  type="text"
                  required
                  value={quotationNumber}
                  onChange={(e) => setQuotationNumber(e.target.value)}
                  placeholder={isInvoiceMode ? 'e.g. SVE-1001' : 'e.g. QT-1001'}
                  className="w-full max-w-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* 4. Payment Currency */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Payment Currency *
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full max-w-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs font-bold font-mono text-sky-600 dark:text-sky-400 focus:outline-none focus:border-sky-500 cursor-pointer"
                >
                  {PAYMENT_CURRENCIES.map((curr) => (
                    <option key={curr} value={curr} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono font-medium">
                      {curr}
                    </option>
                  ))}
                </select>
              </div>

              {/* 5 & 6. Quote/Invoice Date + Expiry/Due Date on one row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl">
                {/* Date */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                    {isInvoiceMode ? 'Invoice Date *' : 'Quote Date *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={quotationDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setQuotationDate(nextDate);
                      if (!isInvoiceMode && nextDate) {
                        const base = new Date(`${nextDate}T00:00:00Z`);
                        if (!isNaN(base.getTime())) {
                          const days = Math.floor(expiryHours / 24);
                          base.setUTCDate(base.getUTCDate() + days);
                          setValidUntil(base.toISOString().split('T')[0]);
                        }
                      }
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Expiry / Due Date */}
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                    {isInvoiceMode ? 'Due Date *' : 'Expiry Date (Valid Until) *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Quote Expiry Hours (only in quote mode) */}
                {!isInvoiceMode && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Fare Validity
                    </label>
                    <select
                      value={expiryHours}
                      onChange={(e) => {
                        const hrs = Number(e.target.value);
                        setExpiryHours(hrs);
                        const baseDateStr = quotationDate || new Date().toISOString().split('T')[0];
                        const base = new Date(`${baseDateStr}T00:00:00Z`);
                        if (!isNaN(base.getTime())) {
                          const days = Math.floor(hrs / 24);
                          base.setUTCDate(base.getUTCDate() + days);
                          setValidUntil(base.toISOString().split('T')[0]);
                        }
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 cursor-pointer"
                    >
                      {[6, 12, 24, 48, 72].map((h) => (
                        <option key={h} value={h}>{h} Hours</option>
                      ))}
                      <option value={0}>Immediate Ticketing</option>
                    </select>
                  </div>
                )}
              </div>

              {/* 7. Salesperson (Users of system) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Salesperson
                </label>
                <select
                  value={salesperson}
                  onChange={(e) => setSalesperson(e.target.value)}
                  className="w-full max-w-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 cursor-pointer"
                >
                  <option value="">-- Select Salesperson --</option>
                  {usersList.length > 0 ? (
                    usersList.map((u) => (
                      <option key={u._id} value={u.name}>
                        {u.name} ({u.role})
                      </option>
                    ))
                  ) : (
                    <option value={user?.name || 'Administrator'}>
                      {user?.name || 'Administrator'}
                    </option>
                  )}
                </select>
              </div>

              {/* 8. Booking Reference / PNR & Status (Up) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                    Booking Reference / PNR
                  </label>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. YMFMSY, XZHFM5, PNR..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 uppercase font-mono font-bold focus:outline-none focus:border-sky-500"
                  />
                </div>

                {isInvoiceMode && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Status
                    </label>
                    <select
                      value={quotePaymentStatus}
                      onChange={(e) => setQuotePaymentStatus(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 cursor-pointer"
                    >
                      <option value="DUE">Due</option>
                      <option value="HOLD">Hold</option>
                      <option value="PARTLY_PAID">Partly Paid</option>
                      <option value="REFUND_PROCESS">Refund process</option>
                      <option value="OPEN_TICKET">Open ticket</option>
                      <option value="PAID">Paid</option>
                    </select>
                  </div>
                )}
              </div>

              {/* 9. Subject (Down) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Flight Booking Inquiry ARN to CMB"
                  className="w-full max-w-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
          </div>

          {/* Item Table Section */}
          <div className="glass-card p-6 rounded-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center space-x-2">
                  <Plane className="w-4 h-4" />
                  <span>Quote Flight Items & Options</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Copy/paste flight segments and append baggage &amp; check-in inclusions.
                </p>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-visible bg-white dark:bg-slate-950">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-1.5 w-7 border-r border-slate-200 dark:border-slate-800" />
                    <th className="py-2.5 px-3 text-left border-r border-slate-200 dark:border-slate-800 w-[45%]">
                      Item Details
                    </th>
                    <th className="py-2.5 px-3 text-right border-r border-slate-200 dark:border-slate-800 w-[12%]">
                      Quantity
                    </th>
                    <th className="py-2.5 px-3 text-right border-r border-slate-200 dark:border-slate-800 w-[15%]">
                      Rate ({displayCurrency})
                    </th>
                    <th className="py-2.5 px-3 text-right border-r border-slate-200 dark:border-slate-800 w-[12%]">
                      Discount
                    </th>
                    <th className="py-2.5 px-3 text-right w-[15%]">
                      Amount
                    </th>
                    {items.length > 1 && <th className="py-2.5 px-2 w-8" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {items.map((item, idx) => (
                    <tr
                      key={idx}
                      draggable
                      onDragStart={() => setDraggedItemIdx(idx)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverItemIdx !== idx) setDragOverItemIdx(idx);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedItemIdx !== null && draggedItemIdx !== idx) {
                          const next = [...items];
                          const [moved] = next.splice(draggedItemIdx, 1);
                          next.splice(idx, 0, moved);
                          setItems(next);
                        }
                        setDraggedItemIdx(null);
                        setDragOverItemIdx(null);
                      }}
                      onDragEnd={() => {
                        setDraggedItemIdx(null);
                        setDragOverItemIdx(null);
                      }}
                      className={`align-top group ${draggedItemIdx === idx ? 'opacity-40' : ''} ${
                        dragOverItemIdx === idx && draggedItemIdx !== idx ? 'border-t-2 border-t-sky-500' : ''
                      }`}
                    >
                      <td className="p-2 border-r border-slate-200 dark:border-slate-800 text-center align-middle text-slate-400">
                        <span title="Drag to reorder" className="cursor-grab active:cursor-grabbing inline-flex items-center justify-center hover:text-sky-500">
                          <GripVertical className="w-4 h-4" />
                        </span>
                      </td>
                      {/* ITEM DETAILS */}
                      <td className="p-2.5 border-r border-slate-200 dark:border-slate-800 relative">
                        <div className="flex items-start gap-2.5">
                          {/* Item Logo Thumbnail or Placeholder */}
                          <div className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center shrink-0 overflow-hidden mt-0.5">
                            {item.logoUrl ? (
                              <img
                                src={item.logoUrl}
                                alt="Logo"
                                className="w-full h-full object-contain p-0.5"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                }}
                              />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-slate-300 dark:text-slate-600" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0 space-y-1.5">
                            <input
                              type="text"
                              required
                              placeholder="Type or click to select an item."
                              value={item.airlineName}
                              onChange={(e) => handleItemNameInput(idx, e.target.value)}
                              onBlur={() => handleItemNameBlur(idx)}
                              onFocus={() => setActiveDropdownIdx(idx)}
                              onClick={() => setActiveDropdownIdx(idx)}
                              className="w-full bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 placeholder-slate-400 uppercase focus:outline-none py-1"
                            />
                            <textarea
                              ref={(el) => { descRefs.current[idx] = el; }}
                              rows={4}
                              placeholder="Flight segments, dates, baggage & inclusions..."
                              value={item.description}
                              onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                              className="w-full bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 rounded-lg px-2 py-1.5 text-[11px] text-slate-700 dark:text-slate-300 font-mono placeholder-slate-400 focus:outline-none focus:border-sky-500 leading-snug resize-y min-h-[72px]"
                            />
                          </div>
                        </div>

                        {/* Catalog Items Dropdown */}
                        {activeDropdownIdx === idx && (() => {
                          const filtered = (item.airlineName || '').trim()
                            ? getFilteredCatalogItems(item.airlineName)
                            : catalogItems.slice(0, 12);
                          if (filtered.length === 0) return null;
                          return (
                            <div className="absolute z-50 left-2 right-2 top-12 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/60">
                              {filtered.map((ci: any) => {
                                const ciName = String(ci.name || '').trim().toUpperCase();
                                const ciCode = String(ci.airlineCode || (ciName.split(/\s+/)[0] || '')).trim().toUpperCase();
                                const ciLogo = ci.imageUrl || itemLogosMap[ciName] || itemLogosMap[ciCode] || '';
                                return (
                                  <button
                                    key={ci._id}
                                    type="button"
                                    onMouseDown={(e) => { e.preventDefault(); selectCatalogItem(idx, ci); }}
                                    className="w-full flex items-start gap-2.5 px-3 py-2.5 hover:bg-sky-50 dark:hover:bg-sky-900/30 transition text-left cursor-pointer"
                                  >
                                    {ciLogo ? (
                                      <div className="w-6 h-6 rounded-md overflow-hidden bg-white border border-slate-200 p-0.5 flex-shrink-0 flex items-center justify-center mt-0.5">
                                        <img src={ciLogo} alt="" className="w-full h-full object-contain" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                                      </div>
                                    ) : (
                                      <div className="w-6 h-6 rounded-md bg-slate-100 dark:bg-slate-700 flex-shrink-0 flex items-center justify-center mt-0.5">
                                        <Tag className="w-3 h-3 text-slate-400" />
                                      </div>
                                    )}
                                    <div className="flex-1 min-w-0">
                                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                                        {ci.name}
                                      </div>
                                      {ci.description && (
                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-tight mt-0.5">
                                          {ci.description}
                                        </div>
                                      )}
                                      {ci.baggage && (
                                        <div className="text-[11px] font-bold text-sky-600 dark:text-sky-400 font-mono leading-tight mt-0.5">
                                          BAGGAGE **{ci.baggage.replace(/^BAGGAGE\s*\*\*/i, '').replace(/\*\*$/i, '').trim()}**
                                        </div>
                                      )}
                                    </div>
                                    {ci.price > 0 && (
                                      <span className="ml-auto text-[10px] font-mono text-sky-600 dark:text-sky-400 whitespace-nowrap self-center">
                                        {Number(ci.price).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </td>

                      {/* QUANTITY */}
                      <td className="p-2.5 border-r border-slate-200 dark:border-slate-800">
                        <input
                          type="number"
                          min="1"
                          required
                          value={item.quantity}
                          onChange={(e) => handleItemChange(idx, 'quantity', Math.max(1, parseInt(e.target.value) || 1))}
                          className="w-full bg-transparent text-right text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none py-1"
                        />
                      </td>

                      {/* RATE */}
                      <td className="p-2.5 border-r border-slate-200 dark:border-slate-800">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          required
                          placeholder="0.00"
                          value={item.rate || ''}
                          onChange={(e) => handleItemChange(idx, 'rate', parseFloat(e.target.value) || 0)}
                          className="w-full bg-transparent text-right text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none py-1"
                        />
                      </td>

                      {/* DISCOUNT */}
                      <td className="p-2.5 border-r border-slate-200 dark:border-slate-800">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="0"
                          value={item.discount || ''}
                          onChange={(e) => handleItemChange(idx, 'discount', parseFloat(e.target.value) || 0)}
                          className="w-full bg-transparent text-right text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none py-1"
                        />
                      </td>

                      {/* AMOUNT */}
                      <td className="p-2.5 text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-3.5">
                        {item.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>

                      {/* REMOVE */}
                      {items.length > 1 && (
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeItemRow(idx)}
                            className="text-slate-400 hover:text-rose-600 p-1 rounded-lg transition cursor-pointer mt-1"
                            title="Remove Item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Financial Summary & Add Item Button (Bottom Left) */}
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center space-x-3">
                <button
                  type="button"
                  onClick={addItemRow}
                  className="px-3 py-1.5 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 text-sky-600 dark:text-sky-400 font-semibold text-xs rounded-xl flex items-center space-x-1.5 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Item</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setItems([
                      {
                        airlineCode: '',
                        airlineName: '',
                        logoUrl: '',
                        imageUrl: '',
                        flightNumber: '',
                        description: '',
                        baggage: '',
                        inclusions: '',
                        quantity: 1,
                        rate: 0,
                        discount: 0,
                        total: 0,
                        vendorCost: 0,
                      },
                    ]);
                    setActiveDropdownIdx(null);
                  }}
                  className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-600 dark:text-rose-400 font-semibold text-xs rounded-xl flex items-center space-x-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {items.length} flight option(s) in quotation
                </span>
              </div>

              <div className="flex items-center gap-3 text-xs whitespace-nowrap">
                {!isInvoiceMode && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hideTotalOnPdf}
                    onClick={() => setHideTotalOnPdf((prev) => !prev)}
                    className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none transition shrink-0"
                    title="Toggle to hide total on Quotation PDF"
                  >
                    <span
                      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                        hideTotalOnPdf ? 'bg-sky-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                          hideTotalOnPdf ? 'translate-x-3.5' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                    <span>Hide Total in PDF</span>
                  </button>
                )}

                <div className="shrink-0">
                  <span className="text-slate-500 dark:text-slate-400">Subtotal: </span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {displayCurrency} {subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>

                {totalDiscount > 0 && (
                  <div className="shrink-0">
                    <span className="text-rose-500">Discount: </span>
                    <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                      -{displayCurrency} {totalDiscount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-1.5 bg-sky-50 dark:bg-sky-950/60 px-3 py-1.5 rounded-xl border border-sky-200 dark:border-sky-800/80 shrink-0">
                  <span>Grand Total:</span>
                  <span className="text-sky-600 dark:text-sky-400 font-mono">
                    {displayCurrency} {totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Notes & Terms — Stacked Downward */}
          <div className="space-y-3">
            <div className="glass-card p-4 rounded-xl space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Customer Notes (Printed on Quote)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Special baggage instructions, check-in instructions, meal requests..."
                className="w-full max-w-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="glass-card p-4 rounded-xl space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Terms & Conditions
              </label>
              <textarea
                rows={2}
                value={terms}
                onChange={(e) => {
                  const val = e.target.value;
                  setTerms(val);
                  if (typeof window !== 'undefined') {
                    localStorage.setItem(`st_saved_terms_${selectedCompany?._id || 'default'}`, val);
                  }
                }}
                placeholder="Payment due within 14 days. Prices subject to airline availability."
                className="w-full max-w-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {/* Bottom Action Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <Link
              href={isInvoiceMode ? '/sales/invoices' : '/sales/quotations'}
              className="px-4 py-2.5 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Cancel
            </Link>

            {isEditing ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveQuotation('SENT')}
                className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-xs rounded-xl flex items-center space-x-1.5 shadow-md transition cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Updating...' : isEditingInvoice ? 'Update Invoice' : 'Update Quote'}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveQuotation('DRAFT')}
                  className="px-5 py-2.5 border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-700 dark:text-amber-300 font-semibold text-xs rounded-xl flex items-center space-x-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4 text-amber-500" />
                  <span>{saving ? 'Saving...' : 'Save as Draft'}</span>
                </button>

                {isInvoiceMode && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveQuotation('SENT')}
                    className="px-6 py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-md shadow-sky-500/20 transition cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Create Invoice'}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Quick Add Customer Modal */}
      {customerModalOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <UserPlus className="w-4 h-4 text-sky-500" />
                <span>Add New Customer</span>
              </h3>
              <button
                type="button"
                onClick={() => setCustomerModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {customerModalError && (
              <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs rounded-xl">
                {customerModalError}
              </div>
            )}

            <form onSubmit={handleQuickAddCustomer} className="space-y-3.5">
              {/* Customer Type Radio: Individual vs Business */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Customer Type *
                </label>
                <div className="flex items-center space-x-4">
                  <label className="flex items-center space-x-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="radio"
                      name="customerType"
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
                      name="customerType"
                      value="BUSINESS"
                      checked={customerType === 'BUSINESS'}
                      onChange={() => setCustomerType('BUSINESS')}
                      className="text-sky-500 focus:ring-sky-500"
                    />
                    <span>Business</span>
                  </label>
                </div>
              </div>

              {/* Names: Individual (First + Last) vs Business (Company Name + Organization Number) */}
              {customerType === 'INDIVIDUAL' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      First Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Astrid"
                      value={newFirstName}
                      onChange={(e) => setNewFirstName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Last Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Lindgren"
                      value={newLastName}
                      onChange={(e) => setNewLastName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Company Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Acme Corp AB"
                      value={newCompanyName}
                      onChange={(e) => setNewCompanyName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Organization Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 556123-4567"
                      value={newOrgNumber}
                      onChange={(e) => setNewOrgNumber(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              )}

              {/* Display Name (Auto-populated from First Name + selectable) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Display Name (Shown on Quotes & Invoices) *
                </label>
                <input
                  type="text"
                  required
                  list="display-name-suggestions"
                  placeholder="e.g. Astrid Lindgren"
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-sky-500"
                />
                <datalist id="display-name-suggestions">
                  {newFirstName && <option value={newFirstName} />}
                  {newFirstName && newLastName && <option value={`${newFirstName} ${newLastName}`} />}
                  {newFirstName && newLastName && <option value={`${newLastName}, ${newFirstName}`} />}
                  {newCompanyName && <option value={newCompanyName} />}
                </datalist>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  This exact name will be saved and shown on your quotes table.
                </p>
              </div>

              {/* Email & Mobile */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. client@gmail.com"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Mobile / Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. +46 70 123 4567"
                    value={newMobile}
                    onChange={(e) => setNewMobile(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCustomerModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCustomer}
                  className="px-5 py-2 bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold rounded-xl shadow-sm transition disabled:opacity-50"
                >
                  {savingCustomer ? 'Saving...' : 'Save & Select Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function NewQuotationPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Loading form...</div>}>
      <QuotationFormContent />
    </Suspense>
  );
}
