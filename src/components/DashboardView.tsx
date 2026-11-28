import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Loader2,
  Mic,
  Plus,
  ScanLine,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  AddMode,
  AIInsightItem,
  AppLanguage,
  BillReminder,
  BudgetConfig,
  Category,
  CurrencyCode,
  Expense,
  FamilyMember,
  Income,
  NavigationTab,
} from '../types/expense';
import { fetchSmartInsightsAI } from '../services/aiClient';
import {
  buildCategorySummary,
  buildFinancialSnapshotForAI,
  buildMonthlyBreakdown,
  computeBudgetAlerts,
  computeDashboardMetrics,
  sortExpensesByDateDesc,
  sortIncomesByDateDesc,
  computeDeterministicInsights,
} from '../utils/calculations';
import {
  formatCurrency,
  formatIndianDate,
  getDaysUntil,
  getTodayISO,
} from '../utils/formatters';
import { CategoryIcon } from './CategoryIcon';

interface DashboardViewProps {
  expenses: Expense[];
  incomes: Income[];
  categories: Category[];
  budgets: BudgetConfig;
  billReminders: BillReminder[];
  familyMembers: FamilyMember[];
  currency: CurrencyCode;
  language: AppLanguage;
  budgetAlertsEnabled: boolean;
  billRemindersEnabled: boolean;
  isDark: boolean;
  onNavigate: (tab: NavigationTab) => void;
  onOpenAddMode: (mode: AddMode) => void;
  onSelectCategoryForAnalysis: (categoryId: string) => void;
  onInspectExpense: (expense: Expense) => void;
  onInspectIncome: (income: Income) => void;
  onLoadOptionalDemoData?: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  expenses,
  incomes,
  categories,
  budgets,
  billReminders,
  familyMembers,
  currency,
  language,
  budgetAlertsEnabled,
  billRemindersEnabled,
  isDark,
  onNavigate,
  onOpenAddMode,
  onSelectCategoryForAnalysis,
  onInspectExpense,
  onInspectIncome,
  onLoadOptionalDemoData,
  onNotify,
}) => {
  const todayISO = getTodayISO();
  const [aiInsights, setAiInsights] = useState<AIInsightItem[] | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);

  const metrics = useMemo(
    () => computeDashboardMetrics(expenses, incomes, todayISO),
    [expenses, incomes, todayISO]
  );

  const categorySummary = useMemo(
    () => buildCategorySummary(metrics.monthExpenses, categories),
    [metrics.monthExpenses, categories]
  );

  const monthlyTrend = useMemo(
    () => buildMonthlyBreakdown(expenses, incomes, metrics.currentYear),
    [expenses, incomes, metrics.currentYear]
  );

  const budgetAlerts = useMemo(
    () => computeBudgetAlerts(expenses, categories, budgets, todayISO),
    [expenses, categories, budgets, todayISO]
  );

  const triggeredBudgetAlerts = useMemo(
    () => budgetAlerts.filter((a) => a.level !== 'ok'),
    [budgetAlerts]
  );

  const upcomingBills = useMemo(
    () =>
      billReminders
        .filter((r) => !r.paid && getDaysUntil(r.dueDate, todayISO) <= r.notifyDaysBefore)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [billReminders, todayISO]
  );

  const localInsights = useMemo(
    () => computeDeterministicInsights(expenses, incomes, categories, budgets, currency, todayISO),
    [expenses, incomes, categories, budgets, currency, todayISO]
  );

  const displayedInsights = aiInsights ?? localInsights;

  const recentCombined = useMemo(() => {
    const expItems = sortExpensesByDateDesc(expenses)
      .slice(0, 6)
      .map((e) => ({ kind: 'expense' as const, date: e.date, createdAt: e.createdAt, item: e }));
    const incItems = sortIncomesByDateDesc(incomes)
      .slice(0, 4)
      .map((i) => ({ kind: 'income' as const, date: i.date, createdAt: i.createdAt, item: i }));
    return [...expItems, ...incItems]
      .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)))
      .slice(0, 7);
  }, [expenses, incomes]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const handleRefreshAIInsights = async () => {
    setLoadingInsights(true);
    try {
      const snapshot = buildFinancialSnapshotForAI(
        expenses,
        incomes,
        categories,
        budgets,
        familyMembers,
        currency
      );
      const result = await fetchSmartInsightsAI({
        financialSnapshot: snapshot,
        currency,
        language,
      });
      if (result.length > 0) {
        setAiInsights(result);
        onNotify('success', 'AI financial insights refreshed from your latest ledger.');
      }
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to refresh AI insights right now.'
      );
    } finally {
      setLoadingInsights(false);
    }
  };

  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';

  return (
    <div className="space-y-6">
      {/* Header & Quick-Access Buttons */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            HISABBOOK AI
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Every Rupee Accounted For. · {metrics.monthLabel} · As of {formatIndianDate(todayISO)}
          </p>
        </div>

        {/* 5 Required Quick-Access Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenAddMode('expense')}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs sm:text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus size={15} />
            Add Expense
          </button>
          <button
            type="button"
            onClick={() => onOpenAddMode('income')}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs sm:text-sm font-medium rounded-lg border border-emerald-600/40 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70 transition-colors whitespace-nowrap shrink-0"
          >
            <TrendingUp size={15} />
            Add Income
          </button>
          <button
            type="button"
            onClick={() => onOpenAddMode('scan')}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs sm:text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <ScanLine size={15} className="text-teal-700 dark:text-teal-400" />
            Scan Bill
          </button>
          <button
            type="button"
            onClick={() => onOpenAddMode('voice')}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs sm:text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Mic size={15} className="text-teal-700 dark:text-teal-400" />
            Voice Entry
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs sm:text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <BarChart3 size={15} />
            View Reports
          </button>
        </div>
      </div>

      {/* First-Time Empty Ledger Onboarding (No Permanent Hardcoded Sample Data) */}
      {expenses.length === 0 && incomes.length === 0 && (
        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
              Welcome to Your Fresh HISABBOOK AI Ledger
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Your structured database starts completely clean with no hardcoded sample transactions.
              Record your first expense or income, scan a receipt or PDF bill, or speak a command in
              Hindi, English, or Hinglish.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAddMode('expense')}
              className="inline-flex items-center gap-1.5 h-10 px-4 text-xs sm:text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
            >
              <Plus size={15} />
              Record First Expense
            </button>
            {onLoadOptionalDemoData && (
              <button
                type="button"
                onClick={onLoadOptionalDemoData}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs sm:text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Try Optional Demo Dataset
              </button>
            )}
          </div>
        </section>
      )}

      {/* Active Alerts Strip (Budget Thresholds & Upcoming Bill Reminders) */}
      {((budgetAlertsEnabled && triggeredBudgetAlerts.length > 0) ||
        (billRemindersEnabled && upcomingBills.length > 0)) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {budgetAlertsEnabled && triggeredBudgetAlerts.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/80 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle
                  size={18}
                  className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Budget Alerts ({triggeredBudgetAlerts.length})
                  </p>
                  <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5 truncate">
                    {triggeredBudgetAlerts
                      .slice(0, 2)
                      .map((a) => `${a.label}: ${a.percentage.toFixed(0)}% used`)
                      .join(' · ')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-semibold text-amber-900 dark:text-amber-200 hover:underline whitespace-nowrap shrink-0"
              >
                Adjust
              </button>
            </div>
          )}

          {billRemindersEnabled && upcomingBills.length > 0 && (
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Bell size={18} className="text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Upcoming Bills Due ({upcomingBills.length})
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 truncate tabular-nums">
                    {upcomingBills[0].title} ({formatCurrency(upcomingBills[0].amount, currency)})
                    due {formatIndianDate(upcomingBills[0].dueDate)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
              >
                Pay Bills
              </button>
            </div>
          )}
        </div>
      )}

      {/* Row 1: Core Financial Position (Total Income, Total Expenses, Available Balance, Total Savings) */}
      <section aria-label="Core Financial Summary">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Income ({metrics.monthLabel})
            </p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatCurrency(metrics.monthIncomeTotal, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Year {metrics.currentYear}: {formatCurrency(metrics.yearIncomeTotal, currency)}
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Expenses ({metrics.monthLabel})
            </p>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {formatCurrency(metrics.monthTotal, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {metrics.monthCount} expense entries this month
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Available Balance (Net)
            </p>
            <p
              className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
                metrics.availableBalance >= 0
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {formatCurrency(metrics.availableBalance, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              All-time Income − Expenses
            </p>
          </div>

          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Savings ({metrics.monthLabel})
            </p>
            <p
              className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
                metrics.monthSavings >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {formatCurrency(metrics.monthSavings, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Year savings: {formatCurrency(metrics.yearSavings, currency)}
            </p>
          </div>
        </div>
      </section>

      {/* Row 2: Activity Strip (Today, This Month, Current Year, Number of Transactions) */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Today&apos;s Expenses</p>
            <p className="mt-1 text-lg sm:text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(metrics.todayTotal, currency)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              Yesterday: {formatCurrency(metrics.yesterdayTotal, currency)}
            </p>
          </div>
          <div className="p-4 sm:p-5 border-l border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">This Month&apos;s Expenses</p>
            <p className="mt-1 text-lg sm:text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(metrics.monthTotal, currency)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              This week: {formatCurrency(metrics.weekTotal, currency)}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Current Year ({metrics.currentYear})
            </p>
            <p className="mt-1 text-lg sm:text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatCurrency(metrics.yearTotal, currency)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {metrics.yearCount} expense entries
            </p>
          </div>
          <div className="p-4 sm:p-5 border-l border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">Number of Transactions</p>
            <p className="mt-1 text-lg sm:text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {metrics.totalTransactions.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {metrics.totalExpenseTransactions} expenses · {metrics.totalIncomeTransactions} income
            </p>
          </div>
        </div>
      </section>

      {/* Main 2-Column Analytical Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Monthly Trends + Category Spending Cards */}
        <div className="lg:col-span-7 space-y-6">
          {/* Monthly Income vs Expenses Trend */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Monthly Income & Spending Trends ({metrics.currentYear})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Month-by-month cashflow comparison
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                  Income
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-teal-700 dark:bg-teal-400" />
                  Expenses
                </span>
              </div>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyTrend} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fill: axisColor, fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) => formatCurrency(v, currency, { compact: true })}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      borderColor: isDark ? '#334155' : '#E2E8F0',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                      color: isDark ? '#F1F5F9' : '#0F172A',
                    }}
                    formatter={(val, name) => [
                      formatCurrency(Number(val ?? 0), currency),
                      name === 'incomeTotal' ? 'Income' : 'Expenses',
                    ]}
                  />
                  <Bar dataKey="incomeTotal" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={20} />
                  <Bar
                    dataKey="total"
                    fill={isDark ? '#14B8A6' : '#0F766E'}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Category-wise Spending Cards */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Category-wise Spending ({metrics.monthLabel})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Share of monthly spend and budget utilization
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
              >
                Full Breakdown
              </button>
            </div>

            {categorySummary.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No expenses recorded for {metrics.monthLabel} yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {categorySummary.slice(0, 8).map((item) => {
                  const budgetPct =
                    item.budget > 0 ? Math.round((item.total / item.budget) * 100) : null;
                  const barWidth =
                    budgetPct !== null
                      ? Math.min(100, Math.max(3, budgetPct))
                      : Math.min(100, Math.max(3, item.percentage));
                  const barColor =
                    budgetPct !== null && budgetPct >= 100
                      ? '#DC2626'
                      : budgetPct !== null && budgetPct >= 75
                        ? '#D97706'
                        : item.color;
                  return (
                    <button
                      key={item.categoryId}
                      type="button"
                      onClick={() => onSelectCategoryForAnalysis(item.categoryId)}
                      className="w-full text-left px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${item.color}1A` }}
                          >
                            <CategoryIcon name={item.icon} size={17} color={item.color} />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {item.categoryName}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {item.percentage.toFixed(1)}% share
                              {item.budget > 0
                                ? ` · Budget: ${formatCurrency(item.budget, currency)} (${budgetPct}% used)`
                                : ` · ${item.count} tx`}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                          {formatCurrency(item.total, currency)}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${barWidth}%`, backgroundColor: barColor }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column (5 cols): Budget Progress + Smart Financial Insights + Recent Transactions */}
        <div className="lg:col-span-5 space-y-6">
          {/* Budget Progress Card */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Budget Progress
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Alerts trigger at 75%, 90%, and 100% usage
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
              >
                Edit Budgets
              </button>
            </div>

            {budgetAlerts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No budgets configured yet. Set monthly or category limits in Settings.
              </p>
            ) : (
              <div className="space-y-3.5">
                {budgetAlerts.slice(0, 5).map((b) => {
                  const statusLabel =
                    b.level === 'exceeded'
                      ? 'Exceeded'
                      : b.level === 'warn90'
                        ? '90% Warning'
                        : b.level === 'warn75'
                          ? '75% Notice'
                          : 'On Track';
                  const barCls =
                    b.level === 'exceeded'
                      ? 'bg-rose-600'
                      : b.level === 'warn90'
                        ? 'bg-amber-600'
                        : b.level === 'warn75'
                          ? 'bg-amber-500'
                          : 'bg-teal-700 dark:bg-teal-500';
                  return (
                    <div key={b.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {b.label}
                        </span>
                        <span
                          className={`font-mono tabular-nums shrink-0 ${
                            b.level === 'exceeded'
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : b.level === 'warn90' || b.level === 'warn75'
                                ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {b.percentage.toFixed(0)}% · {statusLabel}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barCls}`}
                          style={{ width: `${Math.min(100, Math.max(2, b.percentage))}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {formatCurrency(b.spent, currency)} of {formatCurrency(b.limit, currency)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Smart Financial Insights (Section 13) */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Smart Financial Insights
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Grounded in your actual spending history
                </p>
              </div>
              <button
                type="button"
                disabled={loadingInsights}
                onClick={() => void handleRefreshAIInsights()}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-teal-700 dark:text-teal-400 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {loadingInsights ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Sparkles size={13} />
                )}
                AI Analyze
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {displayedInsights.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
                  Add a few transactions to generate personalized financial insights.
                </div>
              ) : (
                displayedInsights.slice(0, 4).map((ins, idx) => (
                  <div key={idx} className="px-5 py-3.5 space-y-1">
                    <p
                      className={`text-sm font-semibold leading-snug ${
                        ins.severity === 'warning'
                          ? 'text-amber-800 dark:text-amber-300'
                          : ins.severity === 'positive'
                            ? 'text-emerald-800 dark:text-emerald-300'
                            : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {ins.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {ins.detail}
                    </p>
                    <p className="text-xs text-teal-700 dark:text-teal-400 leading-relaxed">
                      Tip: {ins.recommendation}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Recent Transactions */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent Transactions
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('transactions')}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
              >
                View All
                <ArrowRight size={13} />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recentCombined.map((entry) => {
                if (entry.kind === 'income') {
                  const inc = entry.item;
                  return (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => onInspectIncome(inc)}
                      className="w-full text-left px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <TrendingUp size={15} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {inc.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                            {formatIndianDate(inc.date)} · Income · {inc.category}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                        +{formatCurrency(inc.amount, currency)}
                      </span>
                    </button>
                  );
                }

                const tx = entry.item;
                const cat = categoryMap.get(tx.categoryId);
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onInspectExpense(tx)}
                    className="w-full text-left px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${cat?.color ?? '#64748B'}1A` }}
                      >
                        <CategoryIcon
                          name={cat?.icon ?? 'Package'}
                          size={15}
                          color={cat?.color ?? '#64748B'}
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {formatIndianDate(tx.date)} · {tx.paymentMethod}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                      {formatCurrency(tx.amount, currency)}
                    </span>
                  </button>
                );
              })}
              {recentCombined.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No transactions yet.
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
