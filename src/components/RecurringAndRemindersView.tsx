import React, { useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Play,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import {
  BILL_REMINDER_TYPES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
} from '../constants/categories';
import {
  BillReminder,
  BillReminderType,
  Category,
  CurrencyCode,
  FamilyMember,
  PaymentMethod,
  RecurringFrequency,
  RecurringRule,
} from '../types/expense';
import {
  formatCurrency,
  formatIndianDate,
  getDaysUntil,
  getTodayISO,
} from '../utils/formatters';
import { Modal } from './Modal';

interface RecurringAndRemindersViewProps {
  recurringRules: RecurringRule[];
  billReminders: BillReminder[];
  categories: Category[];
  familyMembers: FamilyMember[];
  currency: CurrencyCode;
  onAddRecurring: (rule: Omit<RecurringRule, 'id'>) => void;
  onToggleRecurring: (id: string) => void;
  onDeleteRecurring: (id: string) => void;
  onPostRecurringNow: (rule: RecurringRule) => void;
  onAddReminder: (rem: Omit<BillReminder, 'id'>) => void;
  onMarkReminderPaid: (rem: BillReminder, recordExpense: boolean) => void;
  onDeleteReminder: (id: string) => void;
}

export const RecurringAndRemindersView: React.FC<RecurringAndRemindersViewProps> = ({
  recurringRules,
  billReminders,
  categories,
  familyMembers,
  currency,
  onAddRecurring,
  onToggleRecurring,
  onDeleteRecurring,
  onPostRecurringNow,
  onAddReminder,
  onMarkReminderPaid,
  onDeleteReminder,
}) => {
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [remModalOpen, setRemModalOpen] = useState(false);

  // Recurring form state
  const [recType, setRecType] = useState<'expense' | 'income'>('expense');
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCatId, setRecCatId] = useState(categories[0]?.id ?? 'cat-rent');
  const [recPay, setRecPay] = useState<PaymentMethod>('Bank Transfer');
  const [recFreq, setRecFreq] = useState<RecurringFrequency>('monthly');
  const [recNextDate, setRecNextDate] = useState(getTodayISO());
  const [recMember, setRecMember] = useState(familyMembers[0]?.id ?? 'fam-self');
  const [recNotes, setRecNotes] = useState('');

  // Reminder form state
  const [remTitle, setRemTitle] = useState('');
  const [remType, setRemType] = useState<BillReminderType>('Electricity');
  const [remAmount, setRemAmount] = useState('');
  const [remDueDate, setRemDueDate] = useState(getTodayISO());
  const [remDaysBefore, setRemDaysBefore] = useState('3');
  const [remRecurring, setRemRecurring] = useState(true);
  const [remNotes, setRemNotes] = useState('');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const sortedReminders = useMemo(
    () =>
      [...billReminders].sort((a, b) => {
        if (a.paid !== b.paid) return a.paid ? 1 : -1;
        return a.dueDate.localeCompare(b.dueDate);
      }),
    [billReminders]
  );

  const handleSaveRecurring = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(recAmount);
    if (!recTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    onAddRecurring({
      type: recType,
      title: recTitle.trim(),
      amount: Math.round(amt * 100) / 100,
      categoryId: recCatId,
      paymentMethod: recPay,
      frequency: recFreq,
      nextDueDate: recNextDate,
      familyMemberId: recMember,
      notes: recNotes.trim(),
      active: true,
    });
    setRecTitle('');
    setRecAmount('');
    setRecNotes('');
    setRecModalOpen(false);
  };

  const handleSaveReminder = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(remAmount);
    if (!remTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const matched = BILL_REMINDER_TYPES.find((b) => b.type === remType);
    onAddReminder({
      title: remTitle.trim(),
      billType: remType,
      categoryId: matched?.defaultCategoryId ?? 'cat-other',
      amount: Math.round(amt * 100) / 100,
      dueDate: remDueDate,
      notifyDaysBefore: Math.max(0, Number(remDaysBefore) || 3),
      recurringMonthly: remRecurring,
      paid: false,
      notes: remNotes.trim(),
    });
    setRemTitle('');
    setRemAmount('');
    setRemNotes('');
    setRemModalOpen(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Section 12: Recurring Transactions */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Repeat size={16} className="text-teal-700 dark:text-teal-400" />
              Recurring Transactions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Rent, bills, insurance, EMI & salary with duplicate-safe posting
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRecModalOpen(true)}
            className="inline-flex items-center gap-1 h-9 px-3 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap shrink-0"
          >
            <Plus size={14} />
            Add Rule
          </button>
        </div>

        {recurringRules.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No recurring rules configured yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recurringRules.map((rule) => {
              const daysLeft = getDaysUntil(rule.nextDueDate);
              const catLabel =
                rule.type === 'expense'
                  ? catMap.get(rule.categoryId)?.name ?? 'Expense'
                  : rule.categoryId;
              return (
                <div key={rule.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {rule.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {catLabel} · <span className="capitalize">{rule.frequency}</span> ·{' '}
                        {rule.paymentMethod}
                      </p>
                      <p
                        className={`text-xs mt-0.5 tabular-nums ${
                          daysLeft <= 0
                            ? 'text-rose-600 dark:text-rose-400 font-medium'
                            : daysLeft <= 5
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Next due: {formatIndianDate(rule.nextDueDate)}{' '}
                        {daysLeft < 0
                          ? `(${Math.abs(daysLeft)}d overdue)`
                          : daysLeft === 0
                            ? '(Due today)'
                            : `(in ${daysLeft}d)`}
                      </p>
                    </div>
                    <p
                      className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                        rule.type === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {rule.type === 'income' ? '+' : ''}
                      {formatCurrency(rule.amount, currency)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onToggleRecurring(rule.id)}
                      className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                    >
                      {rule.active ? 'Status: Active (Pause)' : 'Status: Paused (Resume)'}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPostRecurringNow(rule)}
                        className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium rounded-lg border border-teal-600/40 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50"
                      >
                        <Play size={12} />
                        Record Now
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRecurring(rule.id)}
                        aria-label={`Delete ${rule.title}`}
                        className="p-2 text-slate-400 hover:text-rose-600 rounded-lg"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 15: Bill Reminders */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Bell size={16} className="text-amber-600 dark:text-amber-400" />
              Bill Reminders
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Upcoming due alerts for electricity, water, rent, Wi-Fi, insurance & EMI
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRemModalOpen(true)}
            className="inline-flex items-center gap-1 h-9 px-3 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap shrink-0"
          >
            <Plus size={14} />
            Add Reminder
          </button>
        </div>

        {sortedReminders.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No bill reminders scheduled.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sortedReminders.map((rem) => {
              const daysLeft = getDaysUntil(rem.dueDate);
              return (
                <div
                  key={rem.id}
                  className={`p-4 space-y-2.5 ${rem.paid ? 'opacity-65' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {rem.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {rem.billType} · Notify {rem.notifyDaysBefore}d before
                        {rem.recurringMonthly ? ' · Monthly' : ''}
                      </p>
                      <p
                        className={`text-xs mt-0.5 tabular-nums flex items-center gap-1 ${
                          rem.paid
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : daysLeft < 0
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : daysLeft <= rem.notifyDaysBefore
                                ? 'text-amber-700 dark:text-amber-400 font-medium'
                                : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <CalendarClock size={12} />
                        {rem.paid
                          ? `Paid on ${formatIndianDate(rem.paidDate || getTodayISO())}`
                          : daysLeft < 0
                            ? `Overdue by ${Math.abs(daysLeft)}d (${formatIndianDate(rem.dueDate)})`
                            : daysLeft === 0
                              ? `Due Today (${formatIndianDate(rem.dueDate)})`
                              : `Due in ${daysLeft}d (${formatIndianDate(rem.dueDate)})`}
                      </p>
                    </div>
                    <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                      {formatCurrency(rem.amount, currency)}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    {!rem.paid && (
                      <button
                        type="button"
                        onClick={() => onMarkReminderPaid(rem, true)}
                        className="inline-flex items-center gap-1 h-8 px-3 text-xs font-medium rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
                      >
                        <CheckCircle2 size={12} />
                        Pay & Log Expense
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(rem.id)}
                      aria-label={`Delete reminder ${rem.title}`}
                      className="p-2 text-slate-400 hover:text-rose-600 rounded-lg"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Recurring Rule Modal */}
      <Modal
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        title="Add Recurring Transaction"
        subtitle="Schedule automatic reminders for rent, EMIs, bills, or salary"
      >
        <form onSubmit={handleSaveRecurring} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setRecType(t);
                  setRecCatId(t === 'expense' ? categories[0]?.id ?? 'cat-rent' : 'Salary');
                }}
                className={`h-9 text-xs font-medium rounded-lg border capitalize ${
                  recType === t
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                Recurring {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Title *
              </label>
              <input
                type="text"
                required
                value={recTitle}
                onChange={(e) => setRecTitle(e.target.value)}
                placeholder="e.g., House Rent, Home Loan EMI"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={recAmount}
                onChange={(e) => setRecAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={recCatId}
                onChange={(e) => setRecCatId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {recType === 'expense'
                  ? categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))
                  : INCOME_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Frequency
              </label>
              <select
                value={recFreq}
                onChange={(e) => setRecFreq(e.target.value as RecurringFrequency)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Next Due Date
              </label>
              <input
                type="date"
                required
                value={recNextDate}
                onChange={(e) => setRecNextDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={recPay}
                onChange={(e) => setRecPay(e.target.value as PaymentMethod)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setRecModalOpen(false)}
              className="h-9 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
            >
              Save Rule
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Bill Reminder Modal */}
      <Modal
        open={remModalOpen}
        onClose={() => setRemModalOpen(false)}
        title="Schedule Bill Reminder"
        subtitle="Get notified ahead of your utility, rent, or EMI due date"
      >
        <form onSubmit={handleSaveReminder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Bill Title *
              </label>
              <input
                type="text"
                required
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="e.g., BESCOM Electricity Bill"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Bill Category
              </label>
              <select
                value={remType}
                onChange={(e) => setRemType(e.target.value as BillReminderType)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {BILL_REMINDER_TYPES.map((b) => (
                  <option key={b.type} value={b.type}>
                    {b.type}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Estimated Amount ({currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={remAmount}
                onChange={(e) => setRemAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={remDueDate}
                onChange={(e) => setRemDueDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Remind Days Before Due
              </label>
              <input
                type="number"
                min="0"
                max="30"
                value={remDaysBefore}
                onChange={(e) => setRemDaysBefore(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center pt-5">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remRecurring}
                  onChange={(e) => setRemRecurring(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Repeat monthly automatically
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setRemModalOpen(false)}
              className="h-9 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-4 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
            >
              Save Reminder
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
