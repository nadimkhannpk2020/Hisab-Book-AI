import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Mic,
  Paperclip,
  PlusCircle,
  ScanLine,
  Search,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import { CURRENCIES, INCOME_CATEGORIES, PAYMENT_METHODS } from '../constants/categories';
import {
  AddMode,
  AppLanguage,
  BillAttachment,
  BudgetConfig,
  Category,
  CurrencyCode,
  Expense,
  FamilyMember,
  Income,
  IncomeCategory,
  PaymentMethod,
  ReportPeriodType,
} from '../types/expense';
import { saveBillAttachment } from '../services/storage';
import { findPotentialDuplicate } from '../utils/calculations';
import { formatCurrency, formatIndianDate, getTodayISO } from '../utils/formatters';
import { BillScannerView } from './BillScannerView';
import { CategoryIcon } from './CategoryIcon';
import { VoiceAssistantView } from './VoiceAssistantView';

interface AddExpenseViewProps {
  mode: AddMode;
  onModeChange: (mode: AddMode) => void;
  categories: Category[];
  expenses: Expense[];
  incomes: Income[];
  budgets: BudgetConfig;
  familyMembers: FamilyMember[];
  currency: CurrencyCode;
  language: AppLanguage;
  editingExpense: Expense | null;
  editingIncome: Income | null;
  onSaveExpense: (
    data: {
      title: string;
      amount: number;
      categoryId: string;
      date: string;
      paymentMethod: PaymentMethod;
      notes: string;
      familyMemberId?: string;
      billNumber?: string;
      attachmentId?: string;
    },
    editingId?: string
  ) => void;
  onSaveMultipleExpenses: (
    entries: {
      title: string;
      amount: number;
      categoryId: string;
      date: string;
      paymentMethod: PaymentMethod;
      notes: string;
      familyMemberId?: string;
      billNumber?: string;
      attachmentId?: string;
    }[]
  ) => void;
  onSaveIncome: (
    data: {
      title: string;
      amount: number;
      category: IncomeCategory;
      date: string;
      paymentMethod: PaymentMethod;
      notes: string;
      familyMemberId?: string;
    },
    editingId?: string
  ) => void;
  onCancelEdit: () => void;
  onOpenManageCategories: () => void;
  onExecuteReportAction: (action: {
    period?: ReportPeriodType;
    month?: number;
    year?: number;
    quarter?: number;
    categoryId?: string;
    exportFormat?: 'pdf' | 'excel' | 'csv' | 'png' | 'jpeg';
  }) => void;
  onExecuteSearch: (query: string) => void;
}

export const AddExpenseView: React.FC<AddExpenseViewProps> = ({
  mode,
  onModeChange,
  categories,
  expenses,
  incomes,
  budgets,
  familyMembers,
  currency,
  language,
  editingExpense,
  editingIncome,
  onSaveExpense,
  onSaveMultipleExpenses,
  onSaveIncome,
  onCancelEdit,
  onOpenManageCategories,
  onExecuteReportAction,
  onExecuteSearch,
}) => {
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);

  // Expense form state
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? 'cat-grocery');
  const [date, setDate] = useState(getTodayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [familyMemberId, setFamilyMemberId] = useState(familyMembers[0]?.id ?? 'fam-self');
  const [notes, setNotes] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<Expense | null>(null);

  // Income form state
  const [incTitle, setIncTitle] = useState('');
  const [incAmountStr, setIncAmountStr] = useState('');
  const [incCategory, setIncCategory] = useState<IncomeCategory>('Salary');
  const [incDate, setIncDate] = useState(getTodayISO());
  const [incPayment, setIncPayment] = useState<PaymentMethod>('Bank Transfer');
  const [incMemberId, setIncMemberId] = useState(familyMembers[0]?.id ?? 'fam-self');
  const [incNotes, setIncNotes] = useState('');
  const [incError, setIncError] = useState<string | null>(null);

  useEffect(() => {
    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmountStr(String(editingExpense.amount));
      setCategoryId(editingExpense.categoryId);
      setDate(editingExpense.date);
      setPaymentMethod(editingExpense.paymentMethod);
      setFamilyMemberId(editingExpense.familyMemberId || familyMembers[0]?.id || 'fam-self');
      setNotes(editingExpense.notes);
      setPendingAttachment(null);
      setErrorMsg(null);
      setDuplicateWarning(null);
    } else {
      setTitle('');
      setAmountStr('');
      setCategoryId(categories[0]?.id ?? 'cat-grocery');
      setDate(getTodayISO());
      setPaymentMethod('UPI');
      setFamilyMemberId(familyMembers[0]?.id ?? 'fam-self');
      setNotes('');
      setPendingAttachment(null);
      setErrorMsg(null);
      setDuplicateWarning(null);
    }
  }, [editingExpense, categories, familyMembers]);

  useEffect(() => {
    if (editingIncome) {
      setIncTitle(editingIncome.title);
      setIncAmountStr(String(editingIncome.amount));
      setIncCategory(editingIncome.category);
      setIncDate(editingIncome.date);
      setIncPayment(editingIncome.paymentMethod);
      setIncMemberId(editingIncome.familyMemberId || familyMembers[0]?.id || 'fam-self');
      setIncNotes(editingIncome.notes);
      setIncError(null);
    } else {
      setIncTitle('');
      setIncAmountStr('');
      setIncCategory('Salary');
      setIncDate(getTodayISO());
      setIncPayment('Bank Transfer');
      setIncMemberId(familyMembers[0]?.id ?? 'fam-self');
      setIncNotes('');
      setIncError(null);
    }
  }, [editingIncome, familyMembers]);

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, categorySearch]);

  const currencySymbol = CURRENCIES[currency]?.symbol ?? '₹';

  const handleAttachFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      setErrorMsg('Attachment file must be under 12 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPendingAttachment({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataUrl: String(reader.result),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleExpenseSubmit = async (e: React.FormEvent, allowDuplicate = false) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedTitle = title.trim();
    const parsedAmount = Number(amountStr);
    if (!trimmedTitle) {
      setErrorMsg('Please enter an expense title.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Please enter a valid amount greater than 0.');
      return;
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setErrorMsg('Please select a valid date.');
      return;
    }

    const roundedAmount = Math.round(parsedAmount * 100) / 100;
    if (!allowDuplicate) {
      const dup = findPotentialDuplicate(
        expenses,
        { title: trimmedTitle, amount: roundedAmount, categoryId, date, paymentMethod },
        editingExpense?.id
      );
      if (dup) {
        setDuplicateWarning(dup);
        return;
      }
    }

    let attachmentId = editingExpense?.attachmentId;
    if (pendingAttachment) {
      attachmentId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const att: BillAttachment = {
        id: attachmentId,
        fileName: pendingAttachment.name,
        mimeType: pendingAttachment.mimeType,
        dataUrl: pendingAttachment.dataUrl,
        sizeBytes: pendingAttachment.sizeBytes,
        uploadedAt: new Date().toISOString(),
      };
      await saveBillAttachment(att);
    }

    setDuplicateWarning(null);
    onSaveExpense(
      {
        title: trimmedTitle,
        amount: roundedAmount,
        categoryId,
        date,
        paymentMethod,
        notes: notes.trim(),
        familyMemberId,
        attachmentId,
      },
      editingExpense?.id
    );

    if (!editingExpense) {
      setTitle('');
      setAmountStr('');
      setNotes('');
      setPendingAttachment(null);
      setDate(getTodayISO());
    }
  };

  const handleIncomeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIncError(null);
    const trimmed = incTitle.trim();
    const amt = Number(incAmountStr);
    if (!trimmed) {
      setIncError('Please enter an income title.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setIncError('Please enter a valid income amount greater than 0.');
      return;
    }

    onSaveIncome(
      {
        title: trimmed,
        amount: Math.round(amt * 100) / 100,
        category: incCategory,
        date: incDate,
        paymentMethod: incPayment,
        notes: incNotes.trim(),
        familyMemberId: incMemberId,
      },
      editingIncome?.id
    );

    if (!editingIncome) {
      setIncTitle('');
      setIncAmountStr('');
      setIncNotes('');
      setIncDate(getTodayISO());
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Header + 4-Mode Hub Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {editingExpense
              ? 'Edit Expense'
              : editingIncome
                ? 'Edit Income'
                : 'Add Entry & AI Capture'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Record expenses, log income, speak in Hindi/English/Hinglish, or scan JPG/PNG/PDF bills
          </p>
        </div>
        {(editingExpense || editingIncome) && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="h-9 px-3.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 self-start sm:self-auto"
          >
            Cancel Editing
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      {!editingExpense && !editingIncome && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'expense', label: 'Add Expense', icon: PlusCircle },
              { id: 'income', label: 'Add Income', icon: TrendingUp },
              { id: 'voice', label: 'Voice Entry', icon: Mic },
              { id: 'scan', label: 'Scan Bill', icon: ScanLine },
            ] as { id: AddMode; label: string; icon: React.ElementType }[]
          ).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onModeChange(item.id)}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-700 text-white dark:bg-teal-600'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon size={16} />
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {/* MODE 1: ADD / EDIT EXPENSE */}
      {mode === 'expense' && (
        <form
          onSubmit={(e) => void handleExpenseSubmit(e, false)}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
        >
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-sm text-rose-700 dark:text-rose-300">
              <AlertTriangle size={17} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {duplicateWarning && (
            <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-3">
              <div className="flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200">
                <AlertTriangle size={17} className="shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <p className="font-semibold">Possible duplicate transaction</p>
                  <p className="text-xs mt-0.5">
                    &ldquo;{duplicateWarning.title}&rdquo; for{' '}
                    {formatCurrency(duplicateWarning.amount, currency)} already exists on{' '}
                    {formatIndianDate(duplicateWarning.date)}.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 pl-7">
                <button
                  type="button"
                  onClick={(e) => void handleExpenseSubmit(e, true)}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-amber-700 text-white"
                >
                  Save Anyway
                </button>
                <button
                  type="button"
                  onClick={() => setDuplicateWarning(null)}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="exp-title"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Expense Title <span className="text-rose-600">*</span>
              </label>
              <input
                id="exp-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Grocery Restock, Petrol, Electricity Bill"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="exp-amount"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Amount ({currencySymbol}) <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono font-semibold text-slate-500">
                  {currencySymbol}
                </span>
                <input
                  id="exp-amount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base font-mono font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="exp-date"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Date ({formatIndianDate(date)}) <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <Calendar
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  id="exp-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="exp-member"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Family Member
              </label>
              <select
                id="exp-member"
                value={familyMemberId}
                onChange={(e) => setFamilyMemberId(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {familyMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Payment Method */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Payment Method <span className="text-rose-600">*</span>
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {PAYMENT_METHODS.map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setPaymentMethod(pm)}
                  className={`min-h-[40px] px-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap truncate ${
                    paymentMethod === pm
                      ? 'bg-teal-700 border-teal-700 text-white dark:bg-teal-600'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  {pm}
                </button>
              ))}
            </div>
          </div>

          {/* Category Grid */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Category ({categories.length}) <span className="text-rose-600">*</span>
              </label>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={categorySearch}
                    onChange={(e) => setCategorySearch(e.target.value)}
                    placeholder="Find category..."
                    className="h-8 pl-8 pr-2.5 w-40 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
                  />
                </div>
                <button
                  type="button"
                  onClick={onOpenManageCategories}
                  className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  <SlidersHorizontal size={12} />
                  Manage
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-56 overflow-y-auto pr-1">
              {filteredCategories.map((cat) => {
                const selected = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex items-center gap-2 p-2.5 rounded-lg border text-left min-h-[44px] transition-colors ${
                      selected
                        ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/50 ring-1 ring-teal-600/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${cat.color}1A` }}
                    >
                      <CategoryIcon name={cat.icon} size={14} color={cat.color} />
                    </span>
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-tight line-clamp-2 flex-1">
                      {cat.name}
                    </span>
                    {selected && <Check size={13} className="text-teal-700 dark:text-teal-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notes & Optional Bill Attachment */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-8">
              <label
                htmlFor="exp-notes"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Description / Notes
              </label>
              <textarea
                id="exp-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Shop name, receipt note, or item details..."
                className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Bill Attachment (Optional)
              </label>
              <button
                type="button"
                onClick={() => attachmentInputRef.current?.click()}
                className="w-full h-11 px-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-teal-600 inline-flex items-center justify-center gap-2"
              >
                <Paperclip size={14} />
                {pendingAttachment ? pendingAttachment.name.slice(0, 22) : 'Attach Image / PDF'}
              </button>
              {pendingAttachment && (
                <button
                  type="button"
                  onClick={() => setPendingAttachment(null)}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline"
                >
                  <X size={11} /> Remove attachment
                </button>
              )}
              <input
                ref={attachmentInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => {
                  handleAttachFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            {editingExpense && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="h-11 px-5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="h-11 px-6 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white"
            >
              {editingExpense ? 'UPDATE EXPENSE' : 'SAVE EXPENSE'}
            </button>
          </div>
        </form>
      )}

      {/* MODE 2: ADD / EDIT INCOME */}
      {mode === 'income' && (
        <form
          onSubmit={handleIncomeSubmit}
          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
        >
          {incError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {incError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Income Title <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={incTitle}
                onChange={(e) => setIncTitle(e.target.value)}
                placeholder="e.g., Monthly Salary, Freelance Invoice, Rental Income"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Amount ({currencySymbol}) <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono font-semibold text-emerald-600">
                  {currencySymbol}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={incAmountStr}
                  onChange={(e) => setIncAmountStr(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-base font-mono font-semibold text-emerald-700 dark:text-emerald-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Income Category <span className="text-rose-600">*</span>
              </label>
              <select
                value={incCategory}
                onChange={(e) => setIncCategory(e.target.value as IncomeCategory)}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {INCOME_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Date ({formatIndianDate(incDate)}) <span className="text-rose-600">*</span>
              </label>
              <input
                type="date"
                required
                value={incDate}
                onChange={(e) => setIncDate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Payment / Credit Mode
              </label>
              <select
                value={incPayment}
                onChange={(e) => setIncPayment(e.target.value as PaymentMethod)}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                Family Member
              </label>
              <select
                value={incMemberId}
                onChange={(e) => setIncMemberId(e.target.value)}
                className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {familyMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={incNotes}
              onChange={(e) => setIncNotes(e.target.value)}
              placeholder="Employer, client, bank reference..."
              className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            {editingIncome && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="h-11 px-5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="h-11 px-6 text-sm font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              {editingIncome ? 'UPDATE INCOME' : 'SAVE INCOME'}
            </button>
          </div>
        </form>
      )}

      {/* MODE 3: AI VOICE ASSISTANT */}
      {mode === 'voice' && (
        <VoiceAssistantView
          expenses={expenses}
          incomes={incomes}
          categories={categories}
          familyMembers={familyMembers}
          currency={currency}
          language={language}
          budgets={budgets}
          onSaveExpense={(data) => onSaveExpense(data)}
          onSaveIncome={(data) => onSaveIncome(data)}
          onExecuteReportAction={onExecuteReportAction}
          onExecuteSearch={onExecuteSearch}
        />
      )}

      {/* MODE 4: AI BILL SCANNER */}
      {mode === 'scan' && (
        <BillScannerView
          categories={categories}
          expenses={expenses}
          familyMembers={familyMembers}
          currency={currency}
          onSaveScannedExpenses={onSaveMultipleExpenses}
        />
      )}
    </div>
  );
};
