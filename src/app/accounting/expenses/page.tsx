'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { fetchApi, getCachedData, hasCachedApiData } from '@/lib/client-api';
import { Calculator, Edit2, Plus, Trash2, X } from 'lucide-react';

export default function ExpensesPage() {
  const { selectedCompany, selectedFY } = useApp();

  const getExpensesUrl = () => {
    if (!selectedCompany?._id) return '';
    const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
    return `/api/expenses?companyId=${selectedCompany._id}${fyQuery}`;
  };

  const [expenses, setExpenses] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return getCachedData(`/api/expenses?companyId=${selectedCompany._id}${fyQuery}`) || [];
    }
    return [];
  });
  const [vendorBills, setVendorBills] = useState<any[]>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      return getCachedData(`/api/bills?companyId=${selectedCompany._id}`) || [];
    }
    return [];
  });
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && selectedCompany?._id) {
      const fyQuery = selectedFY?._id ? `&financialYearId=${selectedFY._id}` : '';
      return !hasCachedApiData(`/api/expenses?companyId=${selectedCompany._id}${fyQuery}`);
    }
    return true;
  });
  const [modalOpen, setModalOpen] = useState(false);

  const [category, setCategory] = useState('GDS Software License');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingEntry, setEditingEntry] = useState<{ kind: 'EXPENSE' | 'BILL'; data: any } | null>(null);
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().split('T')[0]);

  const loadExpenses = async () => {
    const url = getExpensesUrl();
    if (!url || !selectedCompany?._id) return;
    if (!hasCachedApiData(url)) {
      setLoading(true);
    }
    const [expRes, billsRes] = await Promise.all([
      fetchApi(url),
      fetchApi(`/api/bills?companyId=${selectedCompany._id}`),
    ]);
    if (expRes.success) {
      setExpenses(expRes.data || []);
    }
    if (billsRes.success) {
      setVendorBills(
        (billsRes.data || []).filter((b: any) => b.status === 'PAID' || Number(b.paidAmount) > 0)
      );
    }
    setLoading(false);
  };

  useEffect(() => {
    loadExpenses();
  }, [selectedCompany, selectedFY]);

  const openCreateModal = () => {
    setEditingEntry(null);
    setCategory('GDS Software License');
    setDescription('');
    setAmount(0);
    setPaymentMethod('BANK_TRANSFER');
    setExpenseDate(new Date().toISOString().split('T')[0]);
    setError('');
    setModalOpen(true);
  };

  const openEditExpense = (exp: any) => {
    setEditingEntry({ kind: 'EXPENSE', data: exp });
    setCategory(exp.category || 'GDS Software License');
    setDescription(exp.description || '');
    setAmount(Number(exp.amount) || 0);
    setPaymentMethod(exp.paymentMethod || 'BANK_TRANSFER');
    setExpenseDate(exp.expenseDate || new Date().toISOString().split('T')[0]);
    setError('');
    setModalOpen(true);
  };

  const openEditBillExpense = (bill: any) => {
    setEditingEntry({ kind: 'BILL', data: bill });
    setCategory(bill.vendorName || 'Vendor Bill');
    setDescription(bill.notes || '');
    setAmount(bill.status === 'PAID' ? Number(bill.totalAmount || 0) : Number(bill.paidAmount || 0));
    setPaymentMethod(bill.status || 'PAID');
    setExpenseDate(bill.billDate || new Date().toISOString().split('T')[0]);
    setError('');
    setModalOpen(true);
  };

  const handleDeleteExpense = async (exp: any) => {
    if (!confirm(`Remove expense ${exp.expenseNumber}?`)) return;
    const res = await fetchApi(`/api/expenses?id=${exp._id}`, { method: 'DELETE' });
    if (res.success) {
      setExpenses((prev) => prev.filter((item) => item._id !== exp._id));
    } else {
      alert(res.error || 'Failed to delete expense');
    }
  };

  const handleDeleteBillExpense = async (bill: any) => {
    if (!confirm(`Remove vendor bill expense ${bill.billNumber}?`)) return;
    const res = await fetchApi(`/api/bills?id=${bill._id}`, { method: 'DELETE' });
    if (res.success) {
      setVendorBills((prev) => prev.filter((item) => item._id !== bill._id));
    } else {
      alert(res.error || 'Failed to delete vendor bill');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany?._id || !selectedFY?._id) {
      setError('Please ensure an active Financial Year is selected.');
      return;
    }

    setSaving(true);
    setError('');

    let res: any;
    if (editingEntry?.kind === 'EXPENSE') {
      res = await fetchApi('/api/expenses', {
        method: 'PUT',
        body: JSON.stringify({
          _id: editingEntry.data._id,
          category,
          description,
          amount: Number(amount),
          paymentMethod,
          expenseDate,
        }),
      });
    } else if (editingEntry?.kind === 'BILL') {
      const nextAmt = Number(amount);
      res = await fetchApi('/api/bills', {
        method: 'PUT',
        body: JSON.stringify({
          _id: editingEntry.data._id,
          billDate: expenseDate,
          notes: description,
          subtotal: nextAmt,
          totalAmount: nextAmt,
          paidAmount: nextAmt,
        }),
      });
    } else {
      res = await fetchApi('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompany._id,
          financialYearId: selectedFY._id,
          category,
          description,
          amount: Number(amount),
          currency: selectedCompany.defaultCurrency,
          paymentMethod,
          expenseDate: expenseDate || new Date().toISOString().split('T')[0],
        }),
      });
    }

    if (res.success) {
      setModalOpen(false);
      setEditingEntry(null);
      setDescription('');
      setAmount(0);
      loadExpenses();
    } else {
      setError(res.error || 'Failed to save expense');
    }
    setSaving(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />

        <main className="p-4 lg:p-5 space-y-4 flex-1 overflow-y-auto">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Calculator className="w-5 h-5 text-red-600 dark:text-red-400" />
                <span>Operating Expenses Management</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Record administrative and operating costs affecting Profit & Loss
              </p>
            </div>

            <button
              onClick={openCreateModal}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl flex items-center space-x-1.5 shadow-sm shadow-sky-500/20 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Record Expense</span>
            </button>
          </div>

          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
              <thead className="bg-slate-100/80 dark:bg-slate-950/80 text-slate-600 dark:text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">Expense #</th>
                  <th className="p-4">Category</th>
                  <th className="p-4">Description</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Payment Method</th>
                  <th className="p-4 text-right">Amount</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 dark:text-slate-500">Loading expenses...</td>
                  </tr>
                ) : expenses.length === 0 && vendorBills.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400 dark:text-slate-500 italic">No expenses recorded for this financial year.</td>
                  </tr>
                ) : (
                  <>
                    {expenses.map((exp) => (
                      <tr key={exp._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                        <td className="p-4 font-mono font-semibold text-red-600 dark:text-red-400">{exp.expenseNumber}</td>
                        <td className="p-4 font-semibold text-slate-800 dark:text-slate-200">{exp.category}</td>
                        <td className="p-4 text-slate-600 dark:text-slate-300">{exp.description}</td>
                        <td className="p-4 font-bold text-slate-900 dark:text-slate-100">{exp.expenseDate}</td>
                        <td className="p-4 text-slate-500 dark:text-slate-400">{exp.paymentMethod}</td>
                        <td className="p-4 text-right font-mono font-bold text-red-600 dark:text-red-400">{exp.currency} {Number(exp.amount || 0).toLocaleString()}</td>
                        <td className="p-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              type="button"
                              onClick={() => openEditExpense(exp)}
                              className="p-1.5 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition cursor-pointer"
                              title="Edit Expense"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(exp)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                              title="Remove Expense"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {vendorBills.map((b) => (
                      <tr key={`bill-${b._id}`} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                        <td className="p-4 font-mono font-semibold text-sky-600 dark:text-sky-400">
                          {b.billNumber}
                          <span className="ml-1.5 px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400">
                            Vendor Bill
                          </span>
                        </td>
                        <td className="p-4 font-semibold text-slate-800 dark:text-slate-200">{b.vendorName || 'Vendor Bill'}</td>
                        <td className="p-4 text-slate-600 dark:text-slate-300">
                          {b.orderNumber ? `Order Ref: ${b.orderNumber}` : (b.notes || 'Vendor purchase bill')}
                        </td>
                        <td className="p-4 font-bold text-slate-900 dark:text-slate-100">{b.billDate}</td>
                        <td className="p-4 text-slate-500 dark:text-slate-400">{b.status}</td>
                        <td className="p-4 text-right font-mono font-bold text-red-600 dark:text-red-400">
                          {b.currency} {(b.status === 'PAID' ? Number(b.totalAmount || 0) : Number(b.paidAmount || 0)).toLocaleString()}
                        </td>
                        <td className="p-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center space-x-1.5">
                            <button
                              type="button"
                              onClick={() => openEditBillExpense(b)}
                              className="p-1.5 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition cursor-pointer"
                              title="Edit Vendor Bill Expense"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBillExpense(b)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                              title="Remove Vendor Bill Expense"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </>
                )}
              </tbody>
            </table>
          </div>

          {modalOpen && (
            <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4 shadow-2xl">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {editingEntry ? 'Edit Expense' : 'Record Operating Expense'}
                  </h3>
                  <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {error && <div className="p-3 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs rounded-xl">{error}</div>}

                <form onSubmit={handleCreate} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Expense Category *</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    >
                      <option value="GDS Software License">GDS Software License</option>
                      <option value="Office Rent">Office Rent & Utilities</option>
                      <option value="Salaries & Payroll">Salaries & Payroll</option>
                      <option value="Marketing & Travel">Marketing & Advertising</option>
                      <option value="Bank Charges">Bank Fees & Transaction Charges</option>
                      <option value="Misc Operating Costs">Misc Operating Expenses</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Description *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Monthly Amadeus Terminal Fee"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Expense Amount ({selectedCompany?.defaultCurrency}) *</label>
                    <input
                      type="number"
                      required
                      step="any"
                      value={amount}
                      onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs text-red-600 dark:text-red-400 font-mono font-bold focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white font-semibold text-xs rounded-xl shadow-sm shadow-sky-500/20 mt-2 transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Record Expense'}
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
