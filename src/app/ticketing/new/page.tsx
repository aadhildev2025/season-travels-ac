'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi } from '@/lib/client-api';
import { findAirlineByName, findAirlineByIata, getAirlineLogoUrl, AIRLINE_DIRECTORY } from '@/lib/countries';
import { Plane, Plus, Trash2, ArrowLeft, Save } from 'lucide-react';

export default function NewTicketPage() {
  const router = useRouter();
  const { selectedCompany, selectedFY } = useApp();

  const [customers, setCustomers] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [ticketNumber, setTicketNumber] = useState('');
  const [pnr, setPnr] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [vendorId, setVendorId] = useState('');
  const [passengerName, setPassengerName] = useState('');
  const [passportNumber, setPassportNumber] = useState('');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [travelDate, setTravelDate] = useState(new Date().toISOString().split('T')[0]);
  const [vendorCost, setVendorCost] = useState<number>(0);
  const [sellingPrice, setSellingPrice] = useState<number>(0);
  const [profit, setProfit] = useState<number>(0);
  const [segments, setSegments] = useState<any[]>([
    {
      airlineName: '',
      airlineIata: '',
      flightNumber: '',
      departureAirport: '',
      arrivalAirport: '',
      departureDate: new Date().toISOString().split('T')[0],
      departureTime: '12:00',
      arrivalDate: new Date().toISOString().split('T')[0],
      arrivalTime: '18:00',
      cabinClass: 'ECONOMY',
    },
  ]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (selectedCompany?._id) {
      fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=100`).then((res) => {
        if (res.success) setCustomers(res.data?.customers || []);
      });
      fetchApi(`/api/vendors?companyId=${selectedCompany._id}`).then((res) => {
        if (res.success) setVendors(res.data?.vendors || (Array.isArray(res.data) ? res.data : []));
      });
    }
  }, [selectedCompany]);

  useEffect(() => {
    setProfit(Number((sellingPrice - vendorCost).toFixed(2)));
  }, [vendorCost, sellingPrice]);

  const addSegment = () => {
    setSegments([
      ...segments,
      {
        airlineName: '',
        airlineIata: '',
        flightNumber: '',
        departureAirport: '',
        arrivalAirport: '',
        departureDate: travelDate,
        departureTime: '12:00',
        arrivalDate: travelDate,
        arrivalTime: '18:00',
        cabinClass: 'ECONOMY',
      },
    ]);
  };

  const removeSegment = (index: number) => {
    setSegments(segments.filter((_, i) => i !== index));
  };

  const handleSegmentChange = (index: number, field: string, value: any) => {
    const updated = [...segments];
    updated[index][field] = value;
    setSegments(updated);
  };

  const handleSegmentAirlineChange = (index: number, val: string) => {
    const updated = [...segments];
    const current = { ...updated[index] };
    const clean = val.trim();

    // 1. If 2 characters (e.g. "EK", "QR", "UL", "6E", "BA", "TK")
    if (clean.length === 2) {
      const byIata = findAirlineByIata(clean);
      if (byIata && byIata.name !== byIata.iata) {
        current.airlineName = byIata.name;
        current.airlineIata = byIata.iata;
        if (!current.flightNumber || /^[A-Z]{2}$/i.test(current.flightNumber)) {
          current.flightNumber = byIata.iata;
        }
        updated[index] = current;
        setSegments(updated);
        return;
      }
    }

    // 2. If name or alias matches
    const byName = findAirlineByName(clean);
    if (byName) {
      current.airlineName = byName.name;
      current.airlineIata = byName.iata;
      if (!current.flightNumber || /^[A-Z]{2}$/i.test(current.flightNumber)) {
        current.flightNumber = byName.iata;
      }
      updated[index] = current;
      setSegments(updated);
      return;
    }

    // Default: update raw name while typing
    current.airlineName = val;
    updated[index] = current;
    setSegments(updated);
  };

  const handleSegmentAirlineBlur = (index: number) => {
    const updated = [...segments];
    const current = { ...updated[index] };
    const clean = (current.airlineName || '').trim();
    if (!clean) return;

    // Check IATA first
    const byIata = findAirlineByIata(clean);
    if (byIata && byIata.name !== byIata.iata) {
      current.airlineName = byIata.name;
      current.airlineIata = byIata.iata;
      updated[index] = current;
      setSegments(updated);
      return;
    }

    // Check Name
    const byName = findAirlineByName(clean);
    if (byName) {
      current.airlineName = byName.name;
      current.airlineIata = byName.iata;
      updated[index] = current;
      setSegments(updated);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedCompany?._id || !selectedFY?._id) {
      setError('Please select a company and an active Financial Year in the header dropdown.');
      return;
    }

    if (!ticketNumber || !pnr || !customerId || !vendorId || !passengerName) {
      setError('Ticket number, PNR, Customer, Vendor, and Passenger name are required.');
      return;
    }

    setSaving(true);
    const res = await fetchApi('/api/tickets', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        financialYearId: selectedFY._id,
        customerId,
        vendorId,
        ticketNumber,
        pnr,
        passengerName,
        passportNumber,
        issueDate,
        travelDate,
        segments,
        currency: selectedCompany.defaultCurrency,
        vendorCost: Number(vendorCost),
        sellingPrice: Number(sellingPrice),
      }),
    });

    if (res.success) {
      router.push('/ticketing/tickets');
    } else {
      setError(res.error || 'Failed to issue ticket.');
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto max-w-5xl">
          <div className="flex items-center justify-between">
            <button
              onClick={() => router.back()}
              className="flex items-center space-x-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Tickets</span>
            </button>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Create New Air Ticket Sale</h1>
          </div>

          {error && (
            <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-600 dark:text-red-400 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Primary Details Card */}
            <div className="glass-card p-6 rounded-2xl space-y-4">
              <h2 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">Ticket & Passenger Information</h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Ticket Number *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 795-1234567890"
                    value={ticketNumber}
                    onChange={(e) => setTicketNumber(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Booking Reference / PNR *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Q8X9PL"
                    value={pnr}
                    onChange={(e) => setPnr(e.target.value.toUpperCase())}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-emerald-600 dark:text-emerald-400 focus:outline-none focus:border-emerald-500 font-mono font-bold uppercase"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Passenger Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Lars Anders Svensson"
                    value={passengerName}
                    onChange={(e) => setPassengerName(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Customer *</label>
                  <select
                    required
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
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
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Select Vendor / Supplier *</label>
                  <select
                    required
                    value={vendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  >
                    <option value="">-- Choose GDS / Vendor --</option>
                    {vendors.map((v) => (
                      <option key={v._id} value={v.vendorId}>
                        {v.vendorName} ({v.vendorId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Passport Ref (Optional)</label>
                  <input
                    type="text"
                    placeholder="Passport #"
                    value={passportNumber}
                    onChange={(e) => setPassportNumber(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Issue Date</label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Departure Travel Date</label>
                  <input
                    type="date"
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
            </div>

            {/* Flight Segments Builder */}
            <div className="glass-card p-6 rounded-2xl space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider flex items-center space-x-2">
                  <Plane className="w-4 h-4" />
                  <span>Flight Segments</span>
                </h2>
                <button
                  type="button"
                  onClick={addSegment}
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-600 dark:text-sky-400 text-xs font-semibold rounded-lg flex items-center space-x-1.5 transition border border-slate-200 dark:border-slate-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Segment</span>
                </button>
              </div>

              {segments.map((seg, idx) => (
                <div key={idx} className="p-4 bg-slate-50/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 relative">
                  <div className="flex justify-between items-center text-xs font-bold text-slate-600 dark:text-slate-400">
                    <span>Segment #{idx + 1}</span>
                    {segments.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSegment(idx)}
                        className="text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">Airline</label>
                        {seg.airlineIata && (
                          <span className="text-[10px] font-mono font-bold text-sky-600 dark:text-sky-400">
                            {seg.airlineIata}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          list={`airline-options-${idx}`}
                          value={seg.airlineName}
                          onChange={(e) => handleSegmentAirlineChange(idx, e.target.value)}
                          onBlur={() => handleSegmentAirlineBlur(idx)}
                          placeholder="e.g. Qatar Airways or QR"
                          className={`w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-sky-500 ${
                            seg.airlineIata ? 'pr-8' : ''
                          }`}
                        />
                        <datalist id={`airline-options-${idx}`}>
                          {AIRLINE_DIRECTORY.map((al) => (
                            <option key={al.iata} value={al.name}>
                              {al.iata} ({al.icao}) • {al.country}
                            </option>
                          ))}
                        </datalist>
                        {seg.airlineIata && (
                          <div className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-md overflow-hidden bg-white border border-slate-200 p-0.5 flex items-center justify-center shadow-xs pointer-events-none">
                            <img
                              src={getAirlineLogoUrl(seg.airlineIata)}
                              alt={seg.airlineName}
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Flight Number</label>
                      <input
                        type="text"
                        value={seg.flightNumber}
                        onChange={(e) => handleSegmentChange(idx, 'flightNumber', e.target.value)}
                        placeholder="e.g. QR168"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Departure Airport</label>
                      <input
                        type="text"
                        value={seg.departureAirport}
                        onChange={(e) => handleSegmentChange(idx, 'departureAirport', e.target.value.toUpperCase())}
                        placeholder="e.g. ARN"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-xs text-slate-800 dark:text-slate-200 uppercase font-mono focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Arrival Airport</label>
                      <input
                        type="text"
                        value={seg.arrivalAirport}
                        onChange={(e) => handleSegmentChange(idx, 'arrivalAirport', e.target.value.toUpperCase())}
                        placeholder="e.g. DOH"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2 text-xs text-slate-800 dark:text-slate-200 uppercase font-mono focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Financial Pricing & Profit Engine */}
            <div className="glass-card p-6 rounded-2xl space-y-4">
              <h2 className="text-sm font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">Pricing & Profit Engine</h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Vendor Ticket Cost ({selectedCompany?.defaultCurrency}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={vendorCost}
                    onChange={(e) => setVendorCost(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-sm text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Customer Selling Price ({selectedCompany?.defaultCurrency}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-sm text-sky-600 dark:text-sky-400 font-mono font-bold focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
                  <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold uppercase">Calculated Ticket Profit</div>
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono mt-1">
                    {selectedCompany?.defaultCurrency} {profit.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Selling Price minus Vendor Cost</div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-sm rounded-xl shadow-sm shadow-sky-500/20 transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Recording Ticket Sale...' : 'Save Ticket Sale'}</span>
            </button>
          </form>
        </main>
      </div>
    </div>
  );
}
