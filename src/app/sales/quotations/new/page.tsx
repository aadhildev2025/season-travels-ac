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
  const isEditing = Boolean(editId);
  const { selectedCompany, selectedFY, user } = useApp();

  const [customers, setCustomers] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [catalogItems, setCatalogItems] = useState<any[]>([]);
  const [activeDropdownIdx, setActiveDropdownIdx] = useState<number | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);

  // Customer Form State
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');

  // Quotation Meta State
  const [referenceNumber, setReferenceNumber] = useState('');
  const [quotationNumber, setQuotationNumber] = useState('');
  const [quotationDate, setQuotationDate] = useState(new Date().toISOString().split('T')[0]);
  const [validUntil, setValidUntil] = useState(
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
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

    // 3. Fetch Catalog Items from Item section
    fetchApi(`/api/items?companyId=${selectedCompany._id}`).then((res) => {
      if (res.success && Array.isArray(res.data)) {
        setCatalogItems(res.data);
      }
    });

    // 4. If NOT editing, fetch next quotation number
    if (!editId) {
      fetchApi(`/api/quotations?companyId=${selectedCompany._id}&action=next-number`).then((res) => {
        if (res.success && res.data?.quotationNumber) {
          setQuotationNumber(res.data.quotationNumber);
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
                logoUrl: it.logoUrl || '',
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
    if (selectedCompany?.defaultCurrency && !editId) {
      setCurrency(selectedCompany.defaultCurrency);
    }

    // Set default salesperson to logged in user
    if (user?.name && !salesperson) {
      setSalesperson(user.name);
    }

    // Set default terms
    if (selectedCompany?.termsAndConditions && !terms) {
      setTerms(selectedCompany.termsAndConditions);
    } else if (!terms) {
      setTerms('Payment due within 14 days. Prices subject to airline availability.');
    }

    setLoadingInitial(false);
  }, [selectedCompany, user, editId]);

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
    } else {
      setFirstName('');
      setLastName('');
      setCustomerName('');
      setCustomerEmail('');
      setCustomerMobile('');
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
        firstName: newFirstName.trim(),
        lastName: newLastName.trim(),
        companyName: newCompanyName.trim(),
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
      setFirstName(newFirstName.trim());
      setLastName(newLastName.trim());
      setCustomerName(added.displayName || added.fullName);
      setCustomerEmail(newEmail.trim());
      setCustomerMobile(newMobile.trim());
      setCustomerModalOpen(false);

      // Reset modal fields
      setNewFirstName('');
      setNewLastName('');
      setNewCompanyName('');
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

    // Calculate item total: (quantity * rate) - discount
    const qty = Number(current.quantity) || 1;
    const rate = Number(current.rate) || 0;
    const disc = Number(current.discount) || 0;
    current.total = Math.max(0, qty * rate - disc);

    updated[index] = current;
    setItems(updated);
  };

  // Item Name Input in Item Row (handles catalog items + IATA code detection)
  const handleItemNameInput = (index: number, val: string) => {
    const upper = val.toUpperCase();
    const updated = [...items];
    const current = { ...updated[index] };
    const clean = upper.trim();

    current.airlineName = upper;

    // Try to detect airline from item name (e.g. "QR ADULT" → QR logo)
    const detected = detectAirlineFromItemName(clean);
    if (detected) {
      current.airlineCode = detected.iata;
      current.logoUrl = detected.logoUrl;
    } else if (clean.length === 2 && /^[A-Z0-9]{2}$/.test(clean)) {
      // Fallback: 2-char IATA code typed
      const byIata = findAirlineByIata(clean);
      if (byIata) {
        current.airlineCode = byIata.iata;
        current.logoUrl = byIata.logoUrl;
      } else {
        current.airlineCode = clean;
        current.logoUrl = getAirlineLogoUrl(clean);
      }
    } else if (!detected) {
      // No airline detected — clear airline-specific fields
      current.airlineCode = '';
      current.logoUrl = '';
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
    const current = { ...updated[index] };

    current.airlineName = (ci.name || '').toUpperCase();

    // Detect airline from catalog item name
    const detected = detectAirlineFromItemName(ci.name);
    current.airlineCode = detected?.iata || ci.airlineCode || '';
    current.logoUrl = ci.imageUrl || detected?.logoUrl || '';

    // Auto-fill price if catalog item has a price
    if (ci.price && Number(ci.price) > 0) {
      current.rate = Number(ci.price);
      const qty = Number(current.quantity) || 1;
      const disc = Number(current.discount) || 0;
      current.total = Math.max(0, qty * current.rate - disc);
    }

    // Auto-fill description & baggage (e.g. 2-11 YEARS, BAGGAGE **7+40KG**)
    const descParts: string[] = [];
    if (ci.description) {
      descParts.push(ci.description);
    }
    if (ci.baggage) {
      const cleanBag = ci.baggage.replace(/^BAGGAGE\s*\*\*/i, '').replace(/\*\*$/i, '').trim();
      descParts.push(`BAGGAGE **${cleanBag}**`);
      current.baggage = cleanBag;
    }
    if (descParts.length > 0) {
      const newBlock = descParts.join('\n');
      if (current.description) {
        if (!current.description.includes(newBlock)) {
          current.description = `${current.description}\n${newBlock}`.trim();
        }
      } else {
        current.description = newBlock;
      }
    }

    updated[index] = current;
    setItems(updated);
    setActiveDropdownIdx(null);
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
      setError('Quotation Number is required.');
      return;
    }

    setSaving(true);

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
      currency: currency || selectedCompany.defaultCurrency || 'SEK',
      exchangeRate: 1,
      items: items.map((it) => ({
        airlineCode: it.airlineCode,
        airlineName: it.airlineName,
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
      })),
      subtotal,
      discountAmount: totalDiscount,
      totalAmount,
      vendorCostTotal: totalVendorCost,
      profitTotal,
      notes,
      terms,
      status,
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

        <main className="p-8 space-y-6 flex-1 overflow-y-auto max-w-6xl mx-auto w-full">
          {/* Breadcrumb & Navigation */}
          <div className="flex items-center justify-between">
            <Link
              href="/sales/quotations"
              className="flex items-center space-x-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Quotations</span>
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
                <span>{isEditing ? `Edit Quotation: ${quotationNumber}` : 'Create New Price Quotation'}</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isEditing
                  ? 'Update quotation and customer details. Changes reflect on quotation & invoice PDF.'
                  : 'Generate professional air ticket quotes with auto-detected airline logos and baggage inclusions'}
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
                  <span>{saving ? 'Updating...' : 'Update Quotation'}</span>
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
                    <span>Save & Send</span>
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
              <span>Customer & Quotation Details</span>
            </h2>

            <div className="space-y-3">
              {/* 1. Customer Selection with Quick-Add */}
              <div>
                <div className="flex items-center justify-between mb-0.5 max-w-md">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Select Customer Profile
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomerModalOpen(true)}
                    className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 flex items-center space-x-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New Customer</span>
                  </button>
                </div>
                <select
                  value={customerId}
                  onChange={(e) => handleCustomerSelect(e.target.value)}
                  className="w-full max-w-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 cursor-pointer"
                >
                  <option value="">-- Choose Existing Customer --</option>
                  {customers.map((c) => (
                    <option key={c._id || c.customerId} value={c.customerId || c._id}>
                      {c.displayName || c.fullName} {c.companyName ? `(${c.companyName})` : ''} - {c.email || c.mobile}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Customer Details (Appears on Quote & Invoice PDF) — Stacked Downward */}
              <div className="max-w-md bg-slate-100/70 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center space-x-1.5">
                    <User className="w-3.5 h-3.5 text-sky-500" />
                    <span>Customer Details (Appears on Quote & Invoice PDF)</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Display Name = First + Last
                  </span>
                </div>

                <div className="space-y-2">
                  {/* First Name */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      First Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Astrid"
                      value={firstName}
                      onChange={(e) => handleFirstNameChange(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  {/* Last Name */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Last Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Lindgren"
                      value={lastName}
                      onChange={(e) => handleLastNameChange(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  {/* Display Name */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Display Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Astrid Lindgren"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  {/* Email */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      placeholder="e.g. client@gmail.com"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  {/* Phone / Mobile */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      placeholder="e.g. +46 70 123 4567"
                      value={customerMobile}
                      onChange={(e) => setCustomerMobile(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Quote Number (Auto-generated & Editable) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Quote Number *
                </label>
                <input
                  type="text"
                  required
                  value={quotationNumber}
                  onChange={(e) => setQuotationNumber(e.target.value)}
                  placeholder="e.g. QT-1001"
                  className="w-full max-w-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* 4. Booking Reference / PNR */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Booking Reference / PNR
                </label>
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value.toUpperCase())}
                  placeholder="e.g. YMFMSY, XZHFM5, PNR..."
                  className="w-full max-w-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 uppercase font-mono font-bold focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* 5. Quote Date (Current date default) */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Quote Date *
                </label>
                <input
                  type="date"
                  required
                  value={quotationDate}
                  onChange={(e) => setQuotationDate(e.target.value)}
                  className="w-full max-w-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* 6. Expiry Date */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Expiry Date (Valid Until) *
                </label>
                <input
                  type="date"
                  required
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full max-w-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                />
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

              {/* 8. Subject */}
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

              {/* 9. Payment Currency */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
                  Payment Currency *
                </label>
                <div className="flex items-center space-x-2">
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
                  <span className="text-[11px] text-slate-400 hidden sm:inline">
                    Currency applied to all flight items and totals
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Item Table Section */}
          <div className="glass-card p-6 rounded-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center space-x-2">
                  <Plane className="w-4 h-4" />
                  <span>Quotation Flight Items & Options</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Enter Airline code to auto-load official logo. Copy/paste flight segments and append baggage & check-in inclusions.
                </p>
              </div>

              <div className="flex items-center space-x-2.5">
                {/* Currency selector dropdown */}
                <div className="flex items-center space-x-1.5 bg-sky-50/80 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/80 rounded-xl px-2.5 py-1.5 shadow-2xs">
                  <DollarSign className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Currency:
                  </span>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="bg-transparent text-xs font-bold font-mono text-sky-700 dark:text-sky-300 focus:outline-none cursor-pointer"
                    title="Select payment currency"
                  >
                    {PAYMENT_CURRENCIES.map((curr) => (
                      <option
                        key={curr}
                        value={curr}
                        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-bold font-mono"
                      >
                        {curr}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={addItemRow}
                  className="px-3 py-1.5 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 text-sky-600 dark:text-sky-400 font-semibold text-xs rounded-xl flex items-center space-x-1.5 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Item Option</span>
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="p-4 bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3 relative"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center space-x-2">
                      <span className="w-5 h-5 rounded-full bg-sky-500 text-white flex items-center justify-center text-[10px]">
                        {idx + 1}
                      </span>
                      <span>Flight Item / Option #{idx + 1}</span>
                      {item.airlineCode && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/80 text-sky-700 dark:text-sky-400 font-mono text-[10px] font-bold">
                          {item.airlineCode}
                        </span>
                      )}
                    </span>

                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="text-slate-400 hover:text-rose-600 p-1 rounded-lg transition cursor-pointer"
                        title="Remove Item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    {/* Item Name with Logo Preview + Catalog Dropdown */}
                    <div className="md:col-span-5 relative">
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Item Name *
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          placeholder="e.g. QR ADULT, EK CHILD, ticket, Visa Service..."
                          value={item.airlineName}
                          onChange={(e) => handleItemNameInput(idx, e.target.value)}
                          onBlur={() => handleItemNameBlur(idx)}
                          onFocus={() => {
                            if ((item.airlineName || '').trim()) setActiveDropdownIdx(idx);
                          }}
                          className={`w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-900 dark:text-slate-100 uppercase focus:outline-none focus:border-sky-500 ${
                            item.logoUrl ? 'pr-9' : ''
                          }`}
                        />

                        {item.logoUrl && (
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md overflow-hidden bg-white border border-slate-200 p-0.5 flex items-center justify-center shadow-xs pointer-events-none">
                            <img
                              src={item.logoUrl}
                              alt="Logo"
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          </div>
                        )}
                      </div>

                      {/* Catalog Items Dropdown */}
                      {activeDropdownIdx === idx && (item.airlineName || '').trim() && (() => {
                        const filtered = getFilteredCatalogItems(item.airlineName);
                        if (filtered.length === 0) return null;
                        return (
                          <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/60">
                            {filtered.map((ci: any) => {
                              const ciAirline = detectAirlineFromItemName(ci.name);
                              const ciLogo = ci.imageUrl || ciAirline?.logoUrl || '';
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
                    </div>

                    {/* Quantity (Default 1) */}
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Quantity *
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={item.quantity}
                        onChange={(e) => handleItemChange(idx, 'quantity', Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    {/* Rate (Manual Entry) */}
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Rate ({displayCurrency}) *
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        required
                        placeholder="0.00"
                        value={item.rate || ''}
                        onChange={(e) => handleItemChange(idx, 'rate', parseFloat(e.target.value) || 0)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    {/* Discount */}
                    <div className="md:col-span-1">
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Discount
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="0"
                        value={item.discount || ''}
                        onChange={(e) => handleItemChange(idx, 'discount', parseFloat(e.target.value) || 0)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    {/* Item Total (Calculated) */}
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Amount ({displayCurrency})
                      </label>
                      <div className="w-full bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-sky-600 dark:text-sky-400">
                        {item.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>

                  {/* Flight Segments & Description with Baggage / Inclusions Buttons */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        Flight Segments & Inclusions (Paste from website / airline portal)
                      </label>

                      {/* Quick Insert Snippet Actions */}
                      <div className="flex items-center space-x-2 flex-wrap gap-y-1.5">
                        {/* Baggage Allowance Dropdown */}
                        <div className="inline-flex items-center space-x-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-lg px-2.5 py-1 shadow-2xs">
                          <Luggage className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <label className="text-[10px] font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider shrink-0">
                            Baggage:
                          </label>
                          <select
                            value={(() => {
                              const b = (item.baggage || '').replace(/\s+/g, '').toUpperCase();
                              const matched = BAGGAGE_OPTIONS.find((opt) => opt.replace(/\s+/g, '').toUpperCase() === b);
                              return matched || item.baggage || '';
                            })()}
                            onChange={(e) => applyBaggage(idx, e.target.value)}
                            className="bg-transparent text-[11px] font-semibold text-amber-900 dark:text-amber-200 focus:outline-none cursor-pointer"
                          >
                            <option value="" className="text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900">
                              Select Baggage...
                            </option>
                            {BAGGAGE_OPTIONS.map((opt) => (
                              <option key={opt} value={opt} className="text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 font-medium">
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            const updated = [...items];
                            const cur = updated[idx];
                            cur.description = cur.description ? `${cur.description}\nONLINE CHECK IN & SEATS SELECTION INCLUDED` : 'ONLINE CHECK IN & SEATS SELECTION INCLUDED';
                            setItems(updated);
                          }}
                          className="px-2 py-1 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 rounded-lg text-[10px] font-medium transition cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                        >
                          + ONLINE CHECK IN & SEATS SELECTION INCLUDED
                        </button>

                        <button
                          type="button"
                          onClick={() => appendInclusions(idx)}
                          className="px-2.5 py-1 bg-sky-100 dark:bg-sky-950/80 hover:bg-sky-200 text-sky-700 dark:text-sky-300 rounded-lg text-[10px] font-semibold flex items-center space-x-1 transition cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3 text-sky-500" />
                          <span>Auto-Append Inclusions</span>
                        </button>
                      </div>
                    </div>

                    <textarea
                      rows={3}
                      value={item.description}
                      onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-200 font-mono placeholder-slate-400 focus:outline-none focus:border-sky-500 leading-relaxed"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Financial Summary */}
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                <span>{items.length} flight option(s) in quotation</span>
              </div>

              <div className="flex items-center space-x-6 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Subtotal: </span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {displayCurrency} {subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>

                {totalDiscount > 0 && (
                  <div>
                    <span className="text-rose-500">Discount: </span>
                    <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                      -{displayCurrency} {totalDiscount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-1.5 bg-sky-50 dark:bg-sky-950/60 px-3 py-1.5 rounded-xl border border-sky-200 dark:border-sky-800/80">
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
                onChange={(e) => setTerms(e.target.value)}
                placeholder="Payment due within 14 days. Prices subject to airline availability."
                className="w-full max-w-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg py-1.5 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {/* Bottom Action Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <Link
              href="/sales/quotations"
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
                <span>{saving ? 'Updating...' : 'Update Quotation'}</span>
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

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveQuotation('SENT')}
                  className="px-6 py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-md shadow-sky-500/20 transition cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{saving ? 'Sending...' : 'Save & Send'}</span>
                </button>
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

              {/* Names */}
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

              {customerType === 'BUSINESS' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Company Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Acme Corp AB"
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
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
