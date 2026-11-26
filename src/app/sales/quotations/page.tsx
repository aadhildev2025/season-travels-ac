'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { generateQuotationPDF } from '@/lib/pdf-generator';
import {
  FileText,
  Plus,
  Download,
  CheckCircle,
  UserPlus,
  X,
  Plane,
  Sparkles,
  Search,
  DollarSign
} from 'lucide-react';

export default function QuotationsPage() {
  const { selectedCompany, selectedFY } = useApp();

  const getQuotationsUrl = () => {
    if (!selectedCompany?._id) return '';
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    return `/api/quotations?companyId=${selectedCompany._id}${fyQuery}`;
  };

  const [quotations, setQuotations] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return getCachedData(`/api/quotations?companyId=${selectedCompany._id}${fyQuery}`) || [];
    }
    return [];
  });
  const [customers, setCustomers] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const cached = getCachedData(`/api/customers?companyId=${selectedCompany._id}&limit=200`);
      return cached?.customers || [];
    }
    return [];
  });
  const [airlines, setAirlines] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      return getCachedData('/api/airlines') || [];
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/quotations?companyId=${selectedCompany._id}${fyQuery}`);
    }
    return true;
  });
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Quotation Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [autoQuotationNumber, setAutoQuotationNumber] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [quotationDate, setQuotationDate] = useState(new Date().toISOString().split('T')[0]);
  const [validUntil, setValidUntil] = useState(
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [notes, setNotes] = useState('Includes 30kg checked baggage. Seat selection subject to availability.');
  const [terms, setTerms] = useState('');

  // Items State (First ticket/segment item)
  const [airlineName, setAirlineName] = useState('Qatar Airways');
  const [flightNumber, setFlightNumber] = useState('QR168');
  const [route, setRoute] = useState('ARN -> DOH -> CMB');
  const [passengerName, setPassengerName] = useState('');
  const [departureDate, setDepartureDate] = useState(new Date().toISOString().split('T')[0]);
  const [arrivalDate, setArrivalDate] = useState(new Date().toISOString().split('T')[0]);
  const [sellingPrice, setSellingPrice] = useState<number>(10000);
  const [vendorCost, setVendorCost] = useState<number>(8200);
  const [taxes, setTaxes] = useState<number>(0);
  const [discount, setDiscount] = useState<number>(0);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Quick Add Customer Modal State
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustCompany, setNewCustCompany] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');
  const [newCustMobile, setNewCustMobile] = useState('');
  const [newCustCountry, setNewCustCountry] = useState('Sweden');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerError, setCustomerError] = useState('');

  const loadQuotations = async () => {
    const url = getQuotationsUrl();
    if (!url) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const res = await fetchApi(url);
    if (res.success) {
      setQuotations(res.data || []);
    }
    setLoading(false);
  };

  const loadDependencies = async () => {
    if (!selectedCompany?._id) return;
    const [custRes, airRes] = await Promise.all([
      fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=200`),
      fetchApi('/api/airlines'),
    ]);
    if (custRes.success) setCustomers(custRes.data?.customers || []);
    if (airRes.success) setAirlines(airRes.data || []);
  };

  useEffect(() => {
    loadQuotations();
    loadDependencies();
  }, [selectedCompany, selectedFY]);

  // Open Quotation Modal & fetch auto-generated quotation number
  const handleOpenCreateModal = async () => {
    if (!selectedCompany?._id) return;
    setError('');

    // Fetch live next quotation number
    const res = await fetchApi(`/api/quotations?companyId=${selectedCompany._id}&action=next-number`);
    if (res.success && res.data?.quotationNumber) {
      setAutoQuotationNumber(res.data.quotationNumber);
    } else {
      const prefix = selectedCompany.prefixes?.quotation || 'QT';
      setAutoQuotationNumber(`${prefix}-${1001 + quotations.length}`);
    }

    // Default terms from company
    setTerms(selectedCompany.termsAndConditions || 'Payment due within 14 days. Prices subject to airline availability.');

    // Reset customer selection
    if (customers.length > 0) {
      selectCustomer(customers[0]);
    } else {
      setCustomerId('');
      setCustomerEmail('');
      setCustomerMobile('');
      setPassengerName('');
    }

    setModalOpen(true);
  };

  const selectCustomer = (cust: any) => {
    if (!cust) return;
    setCustomerId(cust.customerId);
    setCustomerEmail(cust.email || '');
    setCustomerMobile(cust.mobile || '');
    if (!passengerName) {
      setPassengerName(cust.fullName || '');
    }
  };

  const handleCustomerChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const cid = e.target.value;
    setCustomerId(cid);
    const matched = customers.find((c) => c.customerId === cid);
    if (matched) {
      selectCustomer(matched);
    }
  };

  // Quick Customer Creation
  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?._id) return;

    setSavingCustomer(true);
    setCustomerError('');

    const res = await fetchApi('/api/customers', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        fullName: newCustName,
        companyName: newCustCompany,
        email: newCustEmail,
        mobile: newCustMobile,
        address: newCustAddress || 'Registered Address',
        country: newCustCountry || selectedCompany.country || 'Sweden',
        preferredCurrency: selectedCompany.defaultCurrency || 'SEK',
      }),
    });

    if (res.success && res.data) {
      const created = res.data;
      setCustomers((prev) => [created, ...prev]);
      selectCustomer(created);
      setCustomerModalOpen(false);
      setNewCustName('');
      setNewCustCompany('');
      setNewCustEmail('');
      setNewCustMobile('');
      setNewCustAddress('');
    } else {
      setCustomerError(res.error || 'Failed to create customer');
    }
    setSavingCustomer(false);
  };

  // Create Quotation
  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedCompany?._id || !selectedFY?._id) {
      setError('Please ensure an active Company and Financial Year are selected in the header.');
      return;
    }

    if (!customerId || !customerEmail) {
      setError('Please select or add a customer with a valid email.');
      return;
    }

    if (!passengerName) {
      setError('Passenger name is required.');
      return;
    }

    const price = Number(sellingPrice) || 0;
    const cost = Number(vendorCost) || 0;
    const taxAmt = Number(taxes) || 0;
    const discAmt = Number(discount) || 0;
    const total = price + taxAmt - discAmt;

    setSaving(true);

    const quotationPayload = {
      companyId: selectedCompany._id,
      financialYearId: selectedFY._id,
      customerId,
      customerEmail,
      customerMobile: customerMobile || 'N/A',
      quotationDate,
      validUntil,
      currency: selectedCompany.defaultCurrency,
      exchangeRate: 1,
      items: [
        {
          airlineName,
          flightNumber,
          route,
          departureAirport: route.split('->')[0]?.trim() || 'ARN',
          arrivalAirport: route.split('->').pop()?.trim() || 'CMB',
          departureDate,
          arrivalDate,
          passengerName,
          quantity: 1,
          baseFare: price,
          taxes: taxAmt,
          serviceFee: 0,
          discount: discAmt,
          total,
          vendorCost: cost,
          profit: total - cost,
        },
      ],
      subtotal: price,
      taxAmount: taxAmt,
      discountAmount: discAmt,
      totalAmount: total,
      notes,
      terms,
    };

    const res = await fetchApi('/api/quotations', {
      method: 'POST',
      body: JSON.stringify(quotationPayload),
    });

    if (res.success) {
      setModalOpen(false);
      loadQuotations();
    } else {
      setError(res.error || 'Failed to create quotation.');
    }
    setSaving(false);
  };

  const handleConvert = async (quotationId: string) => {
    setConvertingId(quotationId);
    const res = await fetchApi(`/api/quotations/${quotationId}/convert`, { method: 'POST' });
    if (res.success) {
      loadQuotations();
    } else {
      alert(`Conversion error: ${res.error}`);
    }
    setConvertingId(null);
  };

  const handleDownloadPDF = (quotation: any) => {
    if (!selectedCompany) return;
    const cust = customers.find((c) => c.customerId === quotation.customerId) || {
      fullName: quotation.customerId,
      email: quotation.customerEmail,
      mobile: quotation.customerMobile,
    };
    const doc = generateQuotationPDF(quotation, selectedCompany, cust);
    doc.save(`${quotation.quotationNumber}.pdf`);
  };

  const filteredQuotations = quotations.filter((q) => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      q.quotationNumber?.toLowerCase().includes(s) ||
      q.customerEmail?.toLowerCase().includes(s) ||
      q.customerId?.toLowerCase().includes(s)
    );
  });

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-8 space-y-6 flex-1 overflow-y-auto">
          {/* Header & Add Quotation Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <FileText className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Quotation Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center space-x-1.5 flex-wrap">
                <span>Air ticket price quotations, PDF downloads, and 1-click conversion to Invoices for</span>
                <CountryFlag country={selectedCompany?.country} code={selectedCompany?.code} size="sm" />
                <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedCompany?.name}</span>
              </p>
            </div>

            <button
              onClick={handleOpenCreateModal}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-2 shadow-sm shadow-sky-500/20 transition self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Quotation</span>
            </button>
          </div>

          {/* Search Filter */}
          <div className="glass-panel p-3 rounded-xl flex items-center space-x-3">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search by Quotation #, Customer Email, Customer ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500 transition"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            </div>
          </div>

          {/* Quotations Table */}
          <div className="glass-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-4">Quotation #</th>
                    <th className="p-4">Customer Email</th>
                    <th className="p-4">Date</th>
                    <th className="p-4">Valid Until</th>
                    <th className="p-4 text-right">Total Amount</th>
                    <th className="p-4 text-right">Vendor Cost</th>
                    <th className="p-4 text-right">Est. Profit</th>
                    <th className="p-4 text-center">Status</th>
                    <th className="p-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-400 dark:text-slate-500">Loading quotations...</td>
                    </tr>
                  ) : filteredQuotations.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-400 dark:text-slate-500 italic">
                        {search ? `No quotations matching "${search}"` : 'No quotations created yet. Click "Add Quotation" above to create one.'}
                      </td>
                    </tr>
                  ) : (
                    filteredQuotations.map((q) => (
                      <tr key={q._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                        <td className="p-4 font-mono font-bold text-sky-600 dark:text-sky-400">{q.quotationNumber}</td>
                        <td className="p-4 text-slate-800 dark:text-slate-200">{q.customerEmail}</td>
                        <td className="p-4 text-slate-500 dark:text-slate-400">{q.quotationDate}</td>
                        <td className="p-4 text-slate-500 dark:text-slate-400">{q.validUntil}</td>
                        <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{q.currency} {q.totalAmount.toLocaleString()}</td>
                        <td className="p-4 text-right font-mono text-slate-500 dark:text-slate-400">{q.currency} {(q.vendorCostTotal || 0).toLocaleString()}</td>
                        <td className="p-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">{q.currency} {(q.profitTotal || 0).toLocaleString()}</td>
                        <td className="p-4 text-center">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            q.status === 'CONVERTED'
                              ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                              : 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-400'
                          }`}>
                            {q.status}
                          </span>
                        </td>
                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center space-x-2">
                            <button
                              onClick={() => handleDownloadPDF(q)}
                              title="Download Quotation PDF"
                              className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg transition"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>

                            {q.status !== 'CONVERTED' ? (
                              <button
                                onClick={() => handleConvert(q._id)}
                                disabled={convertingId === q._id}
                                className="px-2.5 py-1 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-[10px] rounded-lg transition shadow-sm"
                              >
                                {convertingId === q._id ? 'Converting...' : 'Convert to Invoice'}
                              </button>
                            ) : (
                              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center space-x-1">
                                <CheckCircle className="w-3 h-3" />
                                <span>Converted</span>
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ==================== CREATE QUOTATION MODAL ==================== */}
          {modalOpen && (
            <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-2xl space-y-5 shadow-2xl my-8">
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                      <FileText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <span>Create New Quotation</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Issue an official travel price quotation for {selectedCompany?.name}
                    </p>
                  </div>
                  <button
                    onClick={() => setModalOpen(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && (
                  <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs rounded-xl">
                    {error}
                  </div>
                )}

                <form onSubmit={handleCreateQuotation} className="space-y-4">
                  {/* Row 1: Auto Quotation # & Dates */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Quotation #</label>
                        <span className="text-[10px] text-sky-600 dark:text-sky-400 font-medium flex items-center">
                          <Sparkles className="w-3 h-3 mr-0.5" /> Auto-Generated
                        </span>
                      </div>
                      <input
                        type="text"
                        disabled
                        value={autoQuotationNumber}
                        className="w-full bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-sky-600 dark:text-sky-400 font-mono font-bold cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Quotation Date *</label>
                      <input
                        type="date"
                        required
                        value={quotationDate}
                        onChange={(e) => setQuotationDate(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Valid Until *</label>
                      <input
                        type="date"
                        required
                        value={validUntil}
                        onChange={(e) => setValidUntil(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  {/* Row 2: Customer Name dropdown with "+ Add Customer" button */}
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800/80 rounded-xl space-y-2.5">
                    <div className="flex justify-between items-center">
                      <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                        Customer Name *
                      </label>
                      <button
                        type="button"
                        onClick={() => setCustomerModalOpen(true)}
                        className="inline-flex items-center space-x-1 px-2.5 py-1 bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30 rounded-lg text-xs font-semibold transition"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>+ Add Customer</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-1">
                        <select
                          required
                          value={customerId}
                          onChange={handleCustomerChange}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:border-sky-500 cursor-pointer"
                        >
                          <option value="">-- Choose Customer --</option>
                          {customers.map((c) => (
                            <option key={c._id} value={c.customerId}>
                              {c.fullName} ({c.customerId})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <input
                          type="email"
                          required
                          placeholder="Customer Email *"
                          value={customerEmail}
                          onChange={(e) => setCustomerEmail(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                        />
                      </div>

                      <div>
                        <input
                          type="text"
                          placeholder="Customer Mobile *"
                          value={customerMobile}
                          onChange={(e) => setCustomerMobile(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Ticket / Flight Itinerary Details */}
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800/80 rounded-xl space-y-3">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center space-x-2">
                      <Plane className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      <span>Flight & Route Information</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Passenger Name *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Lars Anders Svensson"
                          value={passengerName}
                          onChange={(e) => setPassengerName(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Airline</label>
                        <select
                          value={airlineName}
                          onChange={(e) => setAirlineName(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 cursor-pointer"
                        >
                          {airlines.length > 0 ? (
                            airlines.map((al) => (
                              <option key={al._id} value={al.name}>
                                {al.name} ({al.iataCode})
                              </option>
                            ))
                          ) : (
                            <>
                              <option value="Qatar Airways">Qatar Airways</option>
                              <option value="Emirates">Emirates</option>
                              <option value="SriLankan Airlines">SriLankan Airlines</option>
                              <option value="Turkish Airlines">Turkish Airlines</option>
                            </>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Flight Number</label>
                        <input
                          type="text"
                          placeholder="e.g. QR168"
                          value={flightNumber}
                          onChange={(e) => setFlightNumber(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Route / Airports *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. ARN -> DOH -> CMB"
                          value={route}
                          onChange={(e) => setRoute(e.target.value)}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-sky-500"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Travel Date</label>
                        <input
                          type="date"
                          value={departureDate}
                          onChange={(e) => {
                            setDepartureDate(e.target.value);
                            setArrivalDate(e.target.value);
                          }}
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row 4: Pricing, Vendor Cost, Profit */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800/80 rounded-xl items-center">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Quotation Price ({selectedCompany?.defaultCurrency}) *
                      </label>
                      <input
                        type="number"
                        required
                        min="0"
                        step="any"
                        value={sellingPrice}
                        onChange={(e) => setSellingPrice(parseFloat(e.target.value) || 0)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono font-bold focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Vendor / GDS Cost ({selectedCompany?.defaultCurrency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={vendorCost}
                        onChange={(e) => setVendorCost(parseFloat(e.target.value) || 0)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-center">
                      <div className="text-[10px] uppercase font-bold text-emerald-600 dark:text-emerald-400">
                        Estimated Profit
                      </div>
                      <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
                        {selectedCompany?.defaultCurrency} {(Number(sellingPrice || 0) - Number(vendorCost || 0)).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Notes / Inclusions</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. 30kg checked baggage included"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-3 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{saving ? 'Creating Quotation...' : 'Create & Save Quotation'}</span>
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ==================== QUICK ADD CUSTOMER MODAL ==================== */}
          {customerModalOpen && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                    <UserPlus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>Add New Customer</span>
                  </h3>
                  <button
                    onClick={() => setCustomerModalOpen(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {customerError && (
                  <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs rounded-xl">
                    {customerError}
                  </div>
                )}

                <form onSubmit={handleCreateCustomer} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Customer Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Johan Bergström"
                      value={newCustName}
                      onChange={(e) => setNewCustName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Company Name (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Nordic Voyages AB"
                      value={newCustCompany}
                      onChange={(e) => setNewCustCompany(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="johan@nordic.se"
                        value={newCustEmail}
                        onChange={(e) => setNewCustEmail(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Mobile Phone *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="+46 70 123 4567"
                        value={newCustMobile}
                        onChange={(e) => setNewCustMobile(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Country
                    </label>
                    <input
                      type="text"
                      placeholder="Sweden"
                      value={newCustCountry}
                      onChange={(e) => setNewCustCountry(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingCustomer}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {savingCustomer ? 'Saving Customer...' : 'Save & Select Customer'}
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
