import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Eye,
  Paperclip,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { INCOME_CATEGORIES, MONTH_NAMES, PAYMENT_METHODS } from '../constants/categories';
import {
  AddMode,
  BillReminder,
  Category,
  CurrencyCode,
  Expense,
  FamilyMember,
  Income,
  PaymentMethod,
  RecurringRule,
} from '../types/expense';
import { getAvailableYears, sumExpenses, sumIncomes } from '../utils/calculations';
import { formatCurrency, formatIndianDate } from '../utils/formatters';
import { CategoryIcon } from './CategoryIcon';
import { RecurringAndRemindersView } from './RecurringAndRemindersView';

type SortOption = 'latest' | 'oldest' | 'highest' | 'lowest';
type TxTypeFilter = 'all' | 'expense' | 'income';

interface UnifiedRow {
  kind: 'expense' | 'income';
  id: string;
  title: string;
  amount: number;
  date: string;
  categoryLabel: string;
  categoryIcon?: string;
  categoryColor?: string;
  paymentMethod: PaymentMethod;
  familyMemberId: string;
  notes: string;
  hasAttachment: boolean;
  createdAt: string;
  rawExpense?: Expense;
  rawIncome?: Income;
}

interface HistoryViewProps {
  expenses: Expense[];
  incomes: Income[];
  categories: Category[];
  familyMembers: FamilyMember[];
  recurringRules: RecurringRule[];
  billReminders: BillReminder[];
  currency: CurrencyCode;
  initialSearchQuery?: string;
  onOpenAddMode: (mode: AddMode) => void;
  onInspectExpense: (expense: Expense) => void;
  onInspectIncome: (income: Income) => void;
  onEditExpense: (expense: Expense) => void;
  onEditIncome: (income: Income) => void;
  onRequestDeleteExpense: (expense: Expense) => void;
  onRequestDeleteIncome: (income: Income) => void;
  onAddRecurring: (rule: Omit<RecurringRule, 'id'>) => void;
  onToggleRecurring: (id: string) => void;
  onDeleteRecurring: (id: string) => void;
  onPostRecurringNow: (rule: RecurringRule) => void;
  onAddReminder: (rem: Omit<BillReminder, 'id'>) => void;
  onMarkReminderPaid: (rem: BillReminder, recordExpense: boolean) => void;
  onDeleteReminder: (id: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  expenses,
  incomes,
  categories,
  familyMembers,
  recurringRules,
  billReminders,
  currency,
  initialSearchQuery = '',
  onOpenAddMode,
  onInspectExpense,
  onInspectIncome,
  onEditExpense,
  onEditIncome,
  onRequestDeleteExpense,
  onRequestDeleteIncome,
  onAddRecurring,
  onToggleRecurring,
  onDeleteRecurring,
  onPostRecurringNow,
  onAddReminder,
  onMarkReminderPaid,
  onDeleteReminder,
}) => {
  const [sectionTab, setSectionTab] = useState<'ledger' | 'schedules'>('ledger');
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [typeFilter, setTypeFilter] = useState<TxTypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentMethod | 'all'>('all');
  const [memberFilter, setMemberFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('latest');

  useEffect(() => {
    if (initialSearchQuery) {
      setSearchQuery(initialSearchQuery);
      setSectionTab('ledger');
    }
  }, [initialSearchQuery]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const memberMap = useMemo(() => new Map(familyMembers.map((m) => [m.id, m])), [familyMembers]);
  const availableYears = useMemo(() => getAvailableYears(expenses, incomes), [expenses, incomes]);

  const hasFilters =
    searchQuery.trim() !== '' ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    paymentFilter !== 'all' ||
    memberFilter !== 'all' ||
    monthFilter !== 'all' ||
    yearFilter !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '' ||
    minAmount !== '' ||
    maxAmount !== '';

  const unifiedRows = useMemo(() => {
    const rows: UnifiedRow[] = [];

    if (typeFilter !== 'income') {
      for (const e of expenses) {
        const cat = categoryMap.get(e.categoryId);
        rows.push({
          kind: 'expense',
          id: e.id,
          title: e.title,
          amount: e.amount,
          date: e.date,
          categoryLabel: cat?.name ?? 'Other Expenses',
          categoryIcon: cat?.icon ?? 'Package',
          categoryColor: cat?.color ?? '#64748B',
          paymentMethod: e.paymentMethod,
          familyMemberId: e.familyMemberId || 'fam-self',
          notes: e.notes,
          hasAttachment: Boolean(e.attachmentId),
          createdAt: e.createdAt,
          rawExpense: e,
        });
      }
    }

    if (typeFilter !== 'expense') {
      for (const i of incomes) {
        rows.push({
          kind: 'income',
          id: i.id,
          title: i.title,
          amount: i.amount,
          date: i.date,
          categoryLabel: i.category,
          paymentMethod: i.paymentMethod,
          familyMemberId: i.familyMemberId || 'fam-self',
          notes: i.notes,
          hasAttachment: false,
          createdAt: i.createdAt,
          rawIncome: i,
        });
      }
    }

    const q = searchQuery.trim().toLowerCase();
    const minVal = minAmount !== '' ? Number(minAmount) : null;
    const maxVal = maxAmount !== '' ? Number(maxAmount) : null;

    const filtered = rows.filter((row) => {
      if (categoryFilter !== 'all') {
        if (row.kind === 'expense' && row.rawExpense?.categoryId !== categoryFilter) return false;
        if (row.kind === 'income' && `inc:${row.categoryLabel}` !== categoryFilter) return false;
      }
      if (paymentFilter !== 'all' && row.paymentMethod !== paymentFilter) return false;
      if (memberFilter !== 'all' && row.familyMemberId !== memberFilter) return false;
      if (yearFilter !== 'all' && !row.date.startsWith(yearFilter)) return false;
      if (monthFilter !== 'all') {
        const mPart = row.date.slice(5, 7);
        if (mPart !== monthFilter) return false;
      }
      if (dateFrom && row.date < dateFrom) return false;
      if (dateTo && row.date > dateTo) return false;
      if (minVal !== null && Number.isFinite(minVal) && row.amount < minVal) return false;
      if (maxVal !== null && Number.isFinite(maxVal) && row.amount > maxVal) return false;

      if (q) {
        const memberName = memberMap.get(row.familyMemberId)?.name.toLowerCase() ?? '';
        const match =
          row.title.toLowerCase().includes(q) ||
          row.notes.toLowerCase().includes(q) ||
          row.categoryLabel.toLowerCase().includes(q) ||
          row.paymentMethod.toLowerCase().includes(q) ||
          memberName.includes(q) ||
          formatIndianDate(row.date).includes(q);
        if (!match) return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'latest':
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return b.createdAt.localeCompare(a.createdAt);
        case 'oldest':
          if (a.date !== b.date) return a.date.localeCompare(b.date);
          return a.createdAt.localeCompare(b.createdAt);
        case 'highest':
          return b.amount - a.amount;
        case 'lowest':
          return a.amount - b.amount;
      }
    });
  }, [
    expenses,
    incomes,
    categoryMap,
    memberMap,
    typeFilter,
    categoryFilter,
    paymentFilter,
    memberFilter,
    yearFilter,
    monthFilter,
    dateFrom,
    dateTo,
    minAmount,
    maxAmount,
    searchQuery,
    sortBy,
  ]);

  const filteredExpenseTotal = useMemo(
    () =>
      sumExpenses(
        unifiedRows.filter((r) => r.kind === 'expense' && r.rawExpense).map((r) => r.rawExpense!)
      ),
    [unifiedRows]
  );

  const filteredIncomeTotal = useMemo(
    () =>
      sumIncomes(
        unifiedRows.filter((r) => r.kind === 'income' && r.rawIncome).map((r) => r.rawIncome!)
      ),
    [unifiedRows]
  );

  const resetFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setPaymentFilter('all');
    setMemberFilter('all');
    setMonthFilter('all');
    setYearFilter('all');
    setDateFrom('');
    setDateTo('');
    setMinAmount('');
    setMaxAmount('');
    setSortBy('latest');
  };

  return (
    <div className="space-y-5">
      {/* Header + Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Transactions & Bills
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {unifiedRows.length} entries · Income:{' '}
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              {formatCurrency(filteredIncomeTotal, currency)}
            </span>{' '}
            · Expenses:{' '}
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {formatCurrency(filteredExpenseTotal, currency)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setSectionTab('ledger')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                sectionTab === 'ledger'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              History ({expenses.length + incomes.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('schedules')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                sectionTab === 'schedules'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Recurring & Bills ({recurringRules.length + billReminders.filter((r) => !r.paid).length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => onOpenAddMode('expense')}
            className="inline-flex items-center gap-1 h-9 px-3.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap shrink-0"
          >
            <Plus size={14} />
            Add
          </button>
        </div>
      </div>

      {sectionTab === 'schedules' ? (
        <RecurringAndRemindersView
          recurringRules={recurringRules}
          billReminders={billReminders}
          categories={categories}
          familyMembers={familyMembers}
          currency={currency}
          onAddRecurring={onAddRecurring}
          onToggleRecurring={onToggleRecurring}
          onDeleteRecurring={onDeleteRecurring}
          onPostRecurringNow={onPostRecurringNow}
          onAddReminder={onAddReminder}
          onMarkReminderPaid={onMarkReminderPaid}
          onDeleteReminder={onDeleteReminder}
        />
      ) : (
        <>
          {/* Advanced Search & Filters (Section 16) */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              {/* Search */}
              <div className="md:col-span-4 relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, notes, category, member..."
                  aria-label="Search transactions"
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Type */}
              <div className="md:col-span-2">
                <select
                  aria-label="Filter by transaction type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as TxTypeFilter)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="all">All Types</option>
                  <option value="expense">Expenses Only</option>
                  <option value="income">Income Only</option>
                </select>
              </div>

              {/* Category */}
              <div className="md:col-span-3">
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="all">All Categories</option>
                  <optgroup label="Expense Categories">
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Income Categories">
                    {INCOME_CATEGORIES.map((ic) => (
                      <option key={ic} value={`inc:${ic}`}>
                        {ic}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Sort */}
              <div className="md:col-span-3 relative">
                <ArrowUpDown
                  size={13}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <select
                  aria-label="Sort transactions"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="w-full h-9 pl-8 pr-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="latest">Sort: Latest First</option>
                  <option value="oldest">Sort: Oldest First</option>
                  <option value="highest">Sort: Highest Amount</option>
                  <option value="lowest">Sort: Lowest Amount</option>
                </select>
              </div>
            </div>

            {/* Secondary Filter Row: Month, Year, Payment, Family Member, Amount Range, Exact Dates */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <select
                aria-label="Filter by month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="all">Any Month</option>
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, '0')}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by year"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200"
              >
                <option value="all">Any Year</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by payment method"
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value as PaymentMethod | 'all')}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="all">Any Payment</option>
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by family member"
                value={memberFilter}
                onChange={(e) => setMemberFilter(e.target.value)}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Members</option>
                {familyMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>

              <input
                type="number"
                min="0"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                placeholder="Min ₹"
                aria-label="Minimum amount"
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200"
              />

              <input
                type="number"
                min="0"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                placeholder="Max ₹"
                aria-label="Maximum amount"
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200"
              />

              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="From date"
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200"
              />

              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="To date"
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200"
              />
            </div>

            {hasFilters && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  <RotateCcw size={12} />
                  Clear All Filters
                </button>
              </div>
            )}
          </div>

          {/* Unified Ledger Table */}
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            {unifiedRows.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No matching transactions found
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Adjust your filters or add a new expense or income record.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4 whitespace-nowrap">Date</th>
                        <th className="py-3 px-4">Title</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4 whitespace-nowrap">Member</th>
                        <th className="py-3 px-4 whitespace-nowrap">Payment</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Amount</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                      {unifiedRows.map((row) => (
                        <tr
                          key={`${row.kind}-${row.id}`}
                          className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {formatIndianDate(row.date)}
                          </td>
                          <td className="py-3 px-4 max-w-[240px]">
                            <button
                              type="button"
                              onClick={() =>
                                row.kind === 'expense' && row.rawExpense
                                  ? onInspectExpense(row.rawExpense)
                                  : row.rawIncome && onInspectIncome(row.rawIncome)
                              }
                              className="text-left group"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-400 truncate max-w-[205px]">
                                  {row.title}
                                </span>
                                {row.hasAttachment && (
                                  <Paperclip
                                    size={13}
                                    className="text-teal-700 dark:text-teal-400 shrink-0"
                                    aria-label="Has attached bill"
                                  />
                                )}
                              </div>
                              {row.notes && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                                  {row.notes}
                                </p>
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                              {row.kind === 'income' ? (
                                <span className="w-6 h-6 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                  <TrendingUp size={13} />
                                </span>
                              ) : (
                                <span
                                  className="w-6 h-6 rounded-md flex items-center justify-center shrink-0"
                                  style={{ backgroundColor: `${row.categoryColor ?? '#64748B'}1A` }}
                                >
                                  <CategoryIcon
                                    name={row.categoryIcon ?? 'Package'}
                                    size={13}
                                    color={row.categoryColor ?? '#64748B'}
                                  />
                                </span>
                              )}
                              <span>{row.categoryLabel}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {memberMap.get(row.familyMemberId)?.name ?? 'Self'}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {row.paymentMethod}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                              row.kind === 'income'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {row.kind === 'income' ? '+' : ''}
                            {formatCurrency(row.amount, currency)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  row.kind === 'expense' && row.rawExpense
                                    ? onInspectExpense(row.rawExpense)
                                    : row.rawIncome && onInspectIncome(row.rawIncome)
                                }
                                aria-label="View details"
                                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Eye size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  row.kind === 'expense' && row.rawExpense
                                    ? onEditExpense(row.rawExpense)
                                    : row.rawIncome && onEditIncome(row.rawIncome)
                                }
                                aria-label="Edit"
                                className="p-2 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 dark:hover:bg-teal-950/50"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  row.kind === 'expense' && row.rawExpense
                                    ? onRequestDeleteExpense(row.rawExpense)
                                    : row.rawIncome && onRequestDeleteIncome(row.rawIncome)
                                }
                                aria-label="Delete"
                                className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile List */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {unifiedRows.map((row) => (
                    <div key={`${row.kind}-${row.id}`} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            row.kind === 'expense' && row.rawExpense
                              ? onInspectExpense(row.rawExpense)
                              : row.rawIncome && onInspectIncome(row.rawIncome)
                          }
                          className="text-left min-w-0 flex-1"
                        >
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {row.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {row.categoryLabel} · {memberMap.get(row.familyMemberId)?.name ?? 'Self'}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {formatIndianDate(row.date)} · {row.paymentMethod}
                            {row.hasAttachment ? ' · Bill attached' : ''}
                          </p>
                        </button>
                        <span
                          className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                            row.kind === 'income'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {row.kind === 'income' ? '+' : ''}
                          {formatCurrency(row.amount, currency)}
                        </span>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            row.kind === 'expense' && row.rawExpense
                              ? onEditExpense(row.rawExpense)
                              : row.rawIncome && onEditIncome(row.rawIncome)
                          }
                          className="h-8 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-teal-700 dark:text-teal-400"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            row.kind === 'expense' && row.rawExpense
                              ? onRequestDeleteExpense(row.rawExpense)
                              : row.rawIncome && onRequestDeleteIncome(row.rawIncome)
                          }
                          className="h-8 px-3 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};
