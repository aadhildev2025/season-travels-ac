'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedApiData } from '@/lib/client-api';
import { generateInvoicePDF } from '@/lib/pdf-generator';
import { exportToExcel } from '@/lib/excel-export';
import { Receipt, DollarSign, Download, Plus, X, CreditCard, ExternalLink, Edit3, Trash2 } from 'lucide-react';

export default function InvoicesPage() {
  const router = useRouter();
  const { selectedCompany, selectedFY } = useApp();

  const [customers, setCustomers] = useState<any[]>([]);

  // Instant render from cache if available
  const [invoices, setInvoices] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      const cached = getCachedApiData(`/api/invoices?companyId=${selectedCompany._id}${fyQuery}`);
      if (cached?.success && cached.data) return cached.data;
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      const cached = getCachedApiData(`/api/invoices?companyId=${selectedCompany._id}${fyQuery}`);
      if (cached?.success && cached.data) return false;
    }
    return true;
  });

  // Payment Modal State
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'CARD' | 'ONLINE' | 'OTHER'>('BANK_TRANSFER');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');

  const loadInvoices = async () => {
    if (!selectedCompany?._id) return;
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    const url = `/api/invoices?companyId=${selectedCompany._id}${fyQuery}`;
    const cached = getCachedApiData(url);
    if (!cached) setLoading(true);
    const res = await fetchApi(url);
    if (res.success) {
      setInvoices(res.data || []);
    }
    setLoading(false);

    // Also load customers to display name & details
    fetchApi(`/api/customers?companyId=${selectedCompany._id}&limit=200`).then((custRes) => {
      if (custRes.success) {
        setCustomers(custRes.data?.customers || []);
      }
    });
  };

  useEffect(() => {
    loadInvoices();
  }, [selectedCompany, selectedFY]);

  const openPaymentModal = (inv: any) => {
    setSelectedInvoice(inv);
    setPaymentAmount(inv.outstandingAmount);
    setPaymentModalOpen(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedCompany?._id || !selectedFY?._id || !selectedInvoice) return;

    setRecording(true);
    const res = await fetchApi('/api/payments', {
      method: 'POST',
      body: JSON.stringify({
        companyId: selectedCompany._id,
        financialYearId: selectedFY._id,
        entityType: 'CUSTOMER',
        entityId: selectedInvoice.customerId,
        invoiceId: selectedInvoice._id,
        amount: Number(paymentAmount),
        currency: selectedInvoice.currency,
        exchangeRate: selectedInvoice.exchangeRate,
        paymentMethod,
        referenceNumber,
      }),
    });

    if (res.success) {
      setPaymentModalOpen(false);
      loadInvoices();
    } else {
      setError(res.error || 'Failed to record payment');
    }
    setRecording(false);
  };

  const handleDownloadPDF = async (inv: any) => {
    let customer: any = customers.find(c => c.customerId === inv.customerId || c._id === inv.customerId);
    if (!customer) {
      const custRes = await fetchApi(`/api/customers?companyId=${selectedCompany?._id}&search=${inv.customerId}`);
      customer = custRes.data?.customers?.find((c: any) => c.customerId === inv.customerId || c._id === inv.customerId) || custRes.data?.customers?.[0];
    }
    if ((!customer || !customer.displayName) && inv.quotationId) {
      const qRes = await fetchApi(`/api/quotations?companyId=${selectedCompany?._id}&id=${inv.quotationId}`);
      if (qRes.success && qRes.data) {
        const q = qRes.data;
        customer = {
          displayName: q.customerName,
          fullName: q.customerName,
          email: q.customerEmail,
          mobile: q.customerMobile,
          companyName: customer?.companyName,
          address: customer?.address,
        };
      }
    }
    const doc = generateInvoicePDF(inv, selectedCompany, customer || {
      displayName: inv.customerName || inv.customerId,
      fullName: inv.customerName || inv.customerId,
      email: inv.customerEmail,
      mobile: inv.customerMobile,
    });
    doc.save(`${inv.invoiceNumber}.pdf`);
  };

  const handleDeleteInvoice = async (id: string, invoiceNumber: string) => {
    if (!confirm(`Are you sure you want to delete invoice ${invoiceNumber}?`)) return;
    const res = await fetchApi(`/api/invoices?id=${id}`, { method: 'DELETE' });
    if (res.success) {
      loadInvoices();
    } else {
      alert(res.error || 'Failed to delete invoice');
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

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-8 space-y-6 flex-1 overflow-y-auto">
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

            <button
              onClick={handleExportExcel}
              className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 flex items-center space-x-2 transition shadow-sm self-start"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Excel</span>
            </button>
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Invoice #</th>
                  <th className="p-4">Customer</th>
                  <th className="p-4">Invoice Date</th>
                  <th className="p-4 text-right">Total Amount</th>
                  <th className="p-4 text-right">Paid Amount</th>
                  <th className="p-4 text-right">Outstanding</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400">Loading invoices...</td>
                  </tr>
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 italic">No invoices issued for this company yet.</td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="p-4 font-mono font-bold text-sky-600 dark:text-sky-400">
                        {inv.quotationId ? (
                          <button
                            type="button"
                            onClick={() => router.push(`/sales/quotations/new?id=${inv.quotationId}`)}
                            title="Click to edit quotation"
                            className="hover:underline flex items-center space-x-1 cursor-pointer text-left font-mono font-bold text-sky-600 dark:text-sky-400 group"
                          >
                            <span>{inv.invoiceNumber}</span>
                            <ExternalLink className="w-3 h-3 opacity-60 group-hover:opacity-100 transition-opacity" />
                          </button>
                        ) : (
                          <span>{inv.invoiceNumber}</span>
                        )}
                      </td>
                      <td className="p-4">
                        <div className="font-semibold text-xs text-slate-800 dark:text-slate-200">
                          {(() => {
                            const cust = customers.find(c => c.customerId === inv.customerId || c._id === inv.customerId);
                            return cust?.displayName || cust?.fullName || inv.customerName || inv.customerId;
                          })()}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {inv.customerId}
                        </div>
                      </td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">{inv.invoiceDate}</td>
                      <td className="p-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{inv.currency} {inv.totalAmount.toLocaleString()}</td>
                      <td className="p-4 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">{inv.currency} {inv.paidAmount.toLocaleString()}</td>
                      <td className="p-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">{inv.currency} {inv.outstandingAmount.toLocaleString()}</td>
                      <td className="p-4 text-center">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          inv.paymentStatus === 'PAID' ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400' : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400'
                        }`}>
                          {inv.paymentStatus}
                        </span>
                      </td>
                      <td className="p-4 text-center space-x-2 whitespace-nowrap">
                        {inv.quotationId && (
                          <button
                            type="button"
                            onClick={() => router.push(`/sales/quotations/new?id=${inv.quotationId}`)}
                            className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-semibold rounded-lg transition border border-slate-200 dark:border-slate-700 inline-flex items-center space-x-1 cursor-pointer"
                            title="Edit Quotation"
                          >
                            <Edit3 className="w-3 h-3 text-sky-500" />
                            <span>Edit Quote</span>
                          </button>
                        )}
                        {inv.outstandingAmount > 0 && (
                          <button
                            onClick={() => openPaymentModal(inv)}
                            className="px-2.5 py-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-[10px] rounded-lg transition shadow-sm cursor-pointer"
                          >
                            Record Payment
                          </button>
                        )}
                        <button
                          onClick={() => handleDownloadPDF(inv)}
                          className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-semibold rounded-lg transition border border-slate-200 dark:border-slate-700 cursor-pointer"
                        >
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteInvoice(inv._id, inv.invoiceNumber)}
                          className="p-1 text-slate-400 hover:text-red-500 rounded-lg transition cursor-pointer"
                          title="Delete Invoice"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Record Payment Modal */}
          {paymentModalOpen && selectedInvoice && (
            <div className="fixed inset-0 bg-slate-950/70 backdrop-blur flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                    <CreditCard className="w-4 h-4 text-sky-500" />
                    <span>Record Payment for {selectedInvoice.invoiceNumber}</span>
                  </h3>
                  <button onClick={() => setPaymentModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-500 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleRecordPayment} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Payment Amount ({selectedInvoice.currency}) *</label>
                    <input
                      type="number"
                      required
                      max={selectedInvoice.outstandingAmount}
                      step="any"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(parseFloat(e.target.value) || 0)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-sky-600 dark:text-sky-400 font-mono font-bold"
                    />
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">Outstanding Balance: {selectedInvoice.currency} {selectedInvoice.outstandingAmount.toLocaleString()}</div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={(e: any) => setPaymentMethod(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="CASH">Cash</option>
                      <option value="CARD">Credit / Debit Card</option>
                      <option value="ONLINE">Online Payment</option>
                      <option value="OTHER">Other</option>
                    </select>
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

                  <button
                    type="submit"
                    disabled={recording}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {recording ? 'Processing...' : 'Submit Payment'}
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
