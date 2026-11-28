import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  Check,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  Filter,
  Minus,
  Printer,
  Share2,
} from 'lucide-react';
import { HALF_YEARS, MONTH_NAMES, PAYMENT_METHODS, QUARTERS } from '../constants/categories';
import {
  AppLanguage,
  BudgetConfig,
  Category,
  CurrencyCode,
  Expense,
  FamilyMember,
  HalfYearNumber,
  Income,
  PaymentMethod,
  QuarterNumber,
  ReportPeriodType,
} from '../types/expense';
import {
  generateCategoryAnalysis,
  generatePeriodReport,
  getAvailableYears,
  PeriodFilterParams,
} from '../utils/calculations';
import {
  exportReportToCSV,
  exportReportToExcel,
  exportReportToImage,
  exportReportToPDF,
  shareReportNative,
} from '../utils/exporters';
import {
  addDaysISO,
  formatCurrency,
  formatIndianDate,
  getHalfYearFromMonth,
  getQuarterFromMonth,
  getTodayISO,
  parseISODate,
} from '../utils/formatters';
import { AIAssistantView } from './AIAssistantView';
import { CategoryIcon } from './CategoryIcon';

export interface ExternalReportTrigger {
  nonce: number;
  period?: ReportPeriodType;
  month?: number;
  year?: number;
  quarter?: number;
  categoryId?: string;
  exportFormat?: 'pdf' | 'excel' | 'csv' | 'png' | 'jpeg';
}

interface ReportsViewProps {
  expenses: Expense[];
  incomes: Income[];
  categories: Category[];
  budgets: BudgetConfig;
  familyMembers: FamilyMember[];
  currency: CurrencyCode;
  language: AppLanguage;
  isDark: boolean;
  initialCategoryId?: string | null;
  externalTrigger?: ExternalReportTrigger | null;
  onInspectExpense: (expense: Expense) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  expenses,
  incomes,
  categories,
  budgets,
  familyMembers,
  currency,
  language,
  isDark,
  initialCategoryId = null,
  externalTrigger = null,
  onInspectExpense,
  onNotify,
}) => {
  const todayISO = getTodayISO();
  const todayDate = parseISODate(todayISO);

  const [subTab, setSubTab] = useState<'period' | 'category' | 'assistant'>(
    initialCategoryId ? 'category' : 'period'
  );
  const [periodType, setPeriodType] = useState<ReportPeriodType>('monthly');
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [selectedMonth, setSelectedMonth] = useState(todayDate.getMonth());
  const [selectedYear, setSelectedYear] = useState(todayDate.getFullYear());
  const [selectedQuarter, setSelectedQuarter] = useState<QuarterNumber>(
    getQuarterFromMonth(todayDate.getMonth())
  );
  const [selectedHalfYear, setSelectedHalfYear] = useState<HalfYearNumber>(
    getHalfYearFromMonth(todayDate.getMonth())
  );
  const [customStartDate, setCustomStartDate] = useState(addDaysISO(todayISO, -29));
  const [customEndDate, setCustomEndDate] = useState(todayISO);

  // Dimension filters (All / Multiple categories, Payment Method, Family Member)
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [showMultiCatPicker, setShowMultiCatPicker] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<PaymentMethod | 'all'>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');

  const [analysisCategoryId, setAnalysisCategoryId] = useState<string>(
    initialCategoryId ?? categories[0]?.id ?? 'cat-grocery'
  );

  useEffect(() => {
    if (initialCategoryId) {
      setAnalysisCategoryId(initialCategoryId);
      setSubTab('category');
    }
  }, [initialCategoryId]);

  useEffect(() => {
    if (!categories.some((c) => c.id === analysisCategoryId) && categories.length > 0) {
      setAnalysisCategoryId(categories[0].id);
    }
  }, [categories, analysisCategoryId]);

  // Apply voice-triggered report commands
  useEffect(() => {
    if (!externalTrigger) return;
    if (externalTrigger.period) setPeriodType(externalTrigger.period);
    if (typeof externalTrigger.month === 'number' && externalTrigger.month >= 0) {
      setSelectedMonth(externalTrigger.month);
    }
    if (typeof externalTrigger.year === 'number' && externalTrigger.year > 2000) {
      setSelectedYear(externalTrigger.year);
    }
    if (
      typeof externalTrigger.quarter === 'number' &&
      externalTrigger.quarter >= 1 &&
      externalTrigger.quarter <= 4
    ) {
      setSelectedQuarter(externalTrigger.quarter as QuarterNumber);
    }
    if (externalTrigger.categoryId) {
      setAnalysisCategoryId(externalTrigger.categoryId);
      setSubTab('category');
    } else {
      setSubTab('period');
    }
  }, [externalTrigger]);

  const availableYears = useMemo(() => getAvailableYears(expenses, incomes), [expenses, incomes]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filterParams: PeriodFilterParams = useMemo(
    () => ({
      periodType,
      selectedDate,
      selectedMonth,
      selectedYear,
      selectedQuarter,
      selectedHalfYear,
      customStartDate,
      customEndDate,
      categoryIds: selectedCategoryIds,
      paymentMethod: paymentFilter,
      familyMemberId: memberFilter,
    }),
    [
      periodType,
      selectedDate,
      selectedMonth,
      selectedYear,
      selectedQuarter,
      selectedHalfYear,
      customStartDate,
      customEndDate,
      selectedCategoryIds,
      paymentFilter,
      memberFilter,
    ]
  );

  const periodReport = useMemo(
    () => generatePeriodReport(expenses, incomes, categories, filterParams),
    [expenses, incomes, categories, filterParams]
  );

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === analysisCategoryId) ?? categories[0],
    [categories, analysisCategoryId]
  );

  const categoryReport = useMemo(() => {
    if (!activeCategory) return null;
    return generateCategoryAnalysis(expenses, activeCategory, filterParams);
  }, [expenses, activeCategory, filterParams]);

  const buildExportPayload = () => {
    if (subTab === 'category' && categoryReport) {
      return {
        reportTitle: `Category Report - ${categoryReport.category.name}`,
        dateRangeLabel: `${categoryReport.periodLabel} (${formatIndianDate(categoryReport.startDate)} to ${formatIndianDate(categoryReport.endDate)})`,
        totalIncome: 0,
        totalAmount: categoryReport.totalAmount,
        netBalance: -categoryReport.totalAmount,
        transactionCount: categoryReport.transactionCount,
        categorySummary: [
          {
            categoryId: categoryReport.category.id,
            categoryName: categoryReport.category.name,
            icon: categoryReport.category.icon,
            color: categoryReport.category.color,
            total: categoryReport.totalAmount,
            count: categoryReport.transactionCount,
            percentage: 100,
            budget: categoryReport.category.monthlyBudget,
          },
        ],
        transactions: categoryReport.transactions,
        incomes: [],
        categories,
        familyMembers,
        currency,
      };
    }

    return {
      reportTitle: `${periodReport.title} - ${periodReport.periodLabel}`,
      dateRangeLabel: `${formatIndianDate(periodReport.startDate)} to ${formatIndianDate(periodReport.endDate)}`,
      totalIncome: periodReport.totalIncome,
      totalAmount: periodReport.totalAmount,
      netBalance: periodReport.netBalance,
      transactionCount: periodReport.transactionCount,
      categorySummary: periodReport.categorySummary,
      transactions: periodReport.transactions,
      incomes: periodReport.incomes,
      categories,
      familyMembers,
      currency,
    };
  };

  // Trigger voice-requested export automatically once state settles
  useEffect(() => {
    if (!externalTrigger?.exportFormat) return;
    const timer = window.setTimeout(() => {
      const payload = buildExportPayload();
      const fmt = externalTrigger.exportFormat;
      if (fmt === 'pdf') {
        exportReportToPDF(payload);
        onNotify('success', 'PDF report downloaded via voice command.');
      } else if (fmt === 'excel') {
        exportReportToExcel(payload);
        onNotify('success', 'Excel report downloaded via voice command.');
      } else if (fmt === 'csv') {
        exportReportToCSV(payload);
        onNotify('success', 'CSV report downloaded via voice command.');
      } else if (fmt === 'png' || fmt === 'jpeg') {
        void exportReportToImage(payload, fmt);
        onNotify('success', `${fmt.toUpperCase()} report image downloaded.`);
      }
    }, 150);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalTrigger?.nonce]);

  const toggleMultiCategory = (id: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleShare = async () => {
    try {
      const outcome = await shareReportNative(buildExportPayload());
      onNotify(
        'success',
        outcome === 'shared'
          ? 'Report shared via your device share sheet.'
          : 'High-resolution report PNG downloaded for WhatsApp sharing.'
      );
    } catch {
      onNotify('info', 'Share canceled or unavailable.');
    }
  };

  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    borderRadius: '0.75rem',
    fontSize: '12px',
    color: isDark ? '#F1F5F9' : '#0F172A',
  };

  return (
    <div className="space-y-6">
      {/* Print-only Header */}
      <div className="print-only pb-4 mb-4 border-b border-slate-300">
        <h1 className="text-xl font-bold text-slate-900">HISABBOOK AI — Every Rupee Accounted For.</h1>
        <p className="text-xs text-slate-600 mt-1">
          {periodReport.title}: {periodReport.periodLabel} ({formatIndianDate(periodReport.startDate)}{' '}
          to {formatIndianDate(periodReport.endDate)})
        </p>
      </div>

      {/* Header + 5 Export Formats + Share + Print */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Reports & AI Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Daily, Weekly, Monthly, Quarterly, Half-Yearly, Yearly & Custom reporting with 5 export
            formats
          </p>
        </div>

        {subTab !== 'assistant' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                exportReportToPDF(buildExportPayload());
                onNotify('success', 'PDF report downloaded with chart and summary.');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <FileText size={14} className="text-rose-600 dark:text-rose-400" />
              PDF
            </button>
            <button
              type="button"
              onClick={() => {
                exportReportToExcel(buildExportPayload());
                onNotify('success', '4-sheet Excel (.xlsx) report downloaded.');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <FileSpreadsheet size={14} className="text-emerald-600 dark:text-emerald-400" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => {
                void exportReportToImage(buildExportPayload(), 'png');
                onNotify('success', 'High-resolution PNG report downloaded.');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <FileImage size={14} className="text-sky-600 dark:text-sky-400" />
              PNG
            </button>
            <button
              type="button"
              onClick={() => {
                void exportReportToImage(buildExportPayload(), 'jpeg');
                onNotify('success', 'High-resolution JPEG report downloaded.');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <FileImage size={14} className="text-amber-600 dark:text-amber-400" />
              JPEG
            </button>
            <button
              type="button"
              onClick={() => {
                exportReportToCSV(buildExportPayload());
                onNotify('success', 'CSV report downloaded.');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download size={14} className="text-teal-700 dark:text-teal-400" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white whitespace-nowrap"
            >
              <Share2 size={14} />
              Share
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Print Report"
              className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Printer size={14} />
              Print
            </button>
          </div>
        )}
      </div>

      {/* Sub-Tab Selector + Filters Card */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          {/* Sub-tabs */}
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
            <button
              type="button"
              onClick={() => setSubTab('period')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                subTab === 'period'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Period Reports
            </button>
            <button
              type="button"
              onClick={() => setSubTab('category')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                subTab === 'category'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Category Analysis
            </button>
            <button
              type="button"
              onClick={() => setSubTab('assistant')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                subTab === 'assistant'
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Bot size={13} />
              AI Assistant
            </button>
          </div>

          {/* 7 Period Buttons */}
          {subTab !== 'assistant' && (
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' },
                  { id: 'quarterly', label: 'Quarterly' },
                  { id: 'half_yearly', label: 'Half-Yearly' },
                  { id: 'yearly', label: 'Yearly' },
                  { id: 'custom', label: 'Custom' },
                ] as { id: ReportPeriodType; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriodType(p.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    periodType === p.id
                      ? 'bg-teal-700 text-white dark:bg-teal-600'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Dynamic Period & Dimension Selectors */}
        {subTab !== 'assistant' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              {subTab === 'category' && (
                <div className="min-w-[200px]">
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Category
                  </label>
                  <select
                    value={analysisCategoryId}
                    onChange={(e) => setAnalysisCategoryId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(periodType === 'daily' || periodType === 'weekly') && (
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    {periodType === 'weekly' ? 'Reference Date in Week' : 'Date'} (
                    {formatIndianDate(selectedDate)})
                  </label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              {periodType === 'monthly' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Month
                    </label>
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(Number(e.target.value))}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {MONTH_NAMES.map((name, idx) => (
                        <option key={name} value={idx}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Year
                    </label>
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(Number(e.target.value))}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                    >
                      {availableYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {periodType === 'quarterly' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Quarter
                    </label>
                    <select
                      value={selectedQuarter}
                      onChange={(e) => setSelectedQuarter(Number(e.target.value) as QuarterNumber)}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {QUARTERS.map((q) => (
                        <option key={q.quarter} value={q.quarter}>
                          {q.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Year
                    </label>
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(Number(e.target.value))}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                    >
                      {availableYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {periodType === 'half_yearly' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Half-Year
                    </label>
                    <select
                      value={selectedHalfYear}
                      onChange={(e) =>
                        setSelectedHalfYear(Number(e.target.value) as HalfYearNumber)
                      }
                      className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {HALF_YEARS.map((h) => (
                        <option key={h.half} value={h.half}>
                          {h.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Year
                    </label>
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(Number(e.target.value))}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                    >
                      {availableYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {periodType === 'yearly' && (
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Year
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                  >
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {periodType === 'custom' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                      End Date
                    </label>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </>
              )}

              {/* Payment Method Filter */}
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value as PaymentMethod | 'all')}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="all">All Payment Methods</option>
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>

              {/* Family Member Filter */}
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Family Member
                </label>
                <select
                  value={memberFilter}
                  onChange={(e) => setMemberFilter(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="all">Combined Family</option>
                  {familyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Multi-Category Selector Toggle */}
              {subTab === 'period' && (
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Categories Filter
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowMultiCatPicker((v) => !v)}
                    className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium ${
                      selectedCategoryIds.length > 0
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Filter size={13} />
                    {selectedCategoryIds.length === 0
                      ? 'All Categories'
                      : `${selectedCategoryIds.length} Selected`}
                  </button>
                </div>
              )}
            </div>

            {/* Multi-Category Selection Tray */}
            {subTab === 'period' && showMultiCatPicker && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Select one or multiple categories to filter report:
                  </span>
                  {selectedCategoryIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryIds([])}
                      className="text-teal-700 dark:text-teal-400 font-medium hover:underline"
                    >
                      Select All
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const active = selectedCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleMultiCategory(cat.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition-colors ${
                          active
                            ? 'border-teal-600 bg-teal-700 text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {active && <Check size={11} />}
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ================= TAB 1: PERIOD REPORTS ================= */}
      {subTab === 'period' && (
        <div className="space-y-6">
          {/* Required Report KPI Strip (Total Income, Total Expenses, Net Balance, Avg Daily, Highest Category & Highest Day) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Income</p>
              <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatCurrency(periodReport.totalIncome, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {periodReport.incomeCount} entries
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Expenses</p>
              <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {formatCurrency(periodReport.totalAmount, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {periodReport.transactionCount} entries
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Net Balance</p>
              <p
                className={`mt-1.5 text-lg font-bold font-mono tabular-nums ${
                  periodReport.netBalance >= 0
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {formatCurrency(periodReport.netBalance, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {periodReport.totalIncome > 0
                  ? `${periodReport.savingsRate.toFixed(1)}% saved`
                  : 'Income − Expenses'}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Average Daily Expense</p>
              <p className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {formatCurrency(periodReport.averageDaily, currency)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Avg/tx: {formatCurrency(periodReport.averageTransaction, currency)}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Highest Category</p>
              <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                {periodReport.highestCategory?.categoryName ?? '—'}
              </p>
              <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {periodReport.highestCategory
                  ? `${formatCurrency(periodReport.highestCategory.total, currency)} (${periodReport.highestCategory.percentage.toFixed(1)}%)`
                  : 'No data'}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Highest Spending Day</p>
              <p className="mt-1.5 text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {periodReport.highestDay ? formatIndianDate(periodReport.highestDay.date) : '—'}
              </p>
              <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {periodReport.highestDay
                  ? formatCurrency(periodReport.highestDay.total, currency)
                  : 'No data'}
              </p>
            </div>
          </div>

          {/* 4 Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print-break-inside-avoid">
            {/* Pie Chart */}
            <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Category-wise Expense Distribution (Pie)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-3">
                {periodReport.periodLabel}
              </p>
              {periodReport.categorySummary.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                  No category spending in selected period
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-7 h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={periodReport.categorySummary}
                          dataKey="total"
                          nameKey="categoryName"
                          cx="50%"
                          cy="50%"
                          outerRadius={82}
                          paddingAngle={1.5}
                        >
                          {periodReport.categorySummary.map((entry) => (
                            <Cell key={entry.categoryId} fill={entry.color} stroke="none" />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(val) => [formatCurrency(Number(val ?? 0), currency), 'Spent']}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="sm:col-span-5 space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {periodReport.categorySummary.slice(0, 8).map((c) => (
                      <div key={c.categoryId} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: c.color }}
                          />
                          <span className="text-slate-700 dark:text-slate-300 truncate">
                            {c.categoryName}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          {c.percentage.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Bar Chart: Monthly Income vs Expenditure */}
            <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Monthly Income vs Expenditure (Bar)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-3">
                Comparison across months
              </p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={periodReport.monthlyBreakdown}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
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
                      contentStyle={tooltipStyle}
                      formatter={(val, name) => [
                        formatCurrency(Number(val ?? 0), currency),
                        name === 'incomeTotal' ? 'Income' : 'Expenses',
                      ]}
                    />
                    <Bar dataKey="incomeTotal" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={18} />
                    <Bar
                      dataKey="total"
                      fill={isDark ? '#14B8A6' : '#0F766E'}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={18}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Line Chart: Daily Spending Trends */}
            <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daily Spending Trends (Line)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-3">
                {periodReport.periodLabel}
              </p>
              {periodReport.dailyBreakdown.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                  No daily spending points
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={periodReport.dailyBreakdown}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: axisColor, fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        tick={{ fill: axisColor, fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v: number) => formatCurrency(v, currency, { compact: true })}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val) => [formatCurrency(Number(val ?? 0), currency), 'Spent']}
                      />
                      <Line
                        type="monotone"
                        dataKey="total"
                        stroke={isDark ? '#38BDF8' : '#0284C7'}
                        strokeWidth={2}
                        dot={periodReport.dailyBreakdown.length <= 35 ? { r: 2.5 } : false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Donut Chart: Payment Method Distribution */}
            <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Payment Method Distribution (Donut)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-3">
                Breakdown by payment channel
              </p>
              {periodReport.paymentSummary.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                  No payment data
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-6 h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={periodReport.paymentSummary}
                          dataKey="total"
                          nameKey="method"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={78}
                          paddingAngle={2}
                        >
                          {periodReport.paymentSummary.map((entry) => (
                            <Cell key={entry.method} fill={entry.color} stroke="none" />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={tooltipStyle}
                          formatter={(val) => [formatCurrency(Number(val ?? 0), currency), 'Paid']}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="sm:col-span-6 space-y-2">
                    {periodReport.paymentSummary.map((pm) => (
                      <div key={pm.method} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: pm.color }}
                          />
                          <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                            {pm.method}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                          {formatCurrency(pm.total, currency)} ({pm.percentage.toFixed(0)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Category-wise Expense Breakdown */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Category-wise Breakdown
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click any category to open detailed period-over-period Category Analysis
                </p>
              </div>
              <span className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatCurrency(periodReport.totalAmount, currency)}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {periodReport.categorySummary.map((item) => (
                <button
                  key={item.categoryId}
                  type="button"
                  onClick={() => {
                    setAnalysisCategoryId(item.categoryId);
                    setSubTab('category');
                  }}
                  className="w-full text-left px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${item.color}1A` }}
                      >
                        <CategoryIcon name={item.icon} size={15} color={item.color} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.categoryName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {item.count} tx · {item.percentage.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                      {formatCurrency(item.total, currency)}
                    </span>
                  </div>
                </button>
              ))}
              {periodReport.categorySummary.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-400">
                  No expenses in selected period.
                </div>
              )}
            </div>
          </section>

          {/* Complete Transactions Table */}
          <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Transaction Details ({periodReport.transactionCount})
              </h2>
            </div>
            {periodReport.transactions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No transactions found for {periodReport.periodLabel}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Title</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4">Payment</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {periodReport.transactions.map((tx) => (
                      <tr
                        key={tx.id}
                        onClick={() => onInspectExpense(tx)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <td className="py-2.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatIndianDate(tx.date)}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                          {tx.title}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {categoryMap.get(tx.categoryId)?.name ?? 'Other'}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                          {tx.paymentMethod}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatCurrency(tx.amount, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-semibold">
                      <td colSpan={4} className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">
                        Grand Total
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-900 dark:text-slate-50">
                        {formatCurrency(periodReport.totalAmount, currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================= TAB 2: CATEGORY ANALYSIS ================= */}
      {subTab === 'category' && categoryReport && (
        <div className="space-y-6">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <span
                className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${categoryReport.category.color}1F` }}
              >
                <CategoryIcon
                  name={categoryReport.category.icon}
                  size={24}
                  color={categoryReport.category.color}
                />
              </span>
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
                  {categoryReport.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatIndianDate(categoryReport.startDate)} to{' '}
                  {formatIndianDate(categoryReport.endDate)}
                </p>
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Category Spent</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
                {formatCurrency(categoryReport.totalAmount, currency)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Transactions</p>
              <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {categoryReport.transactionCount}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Average Spending</p>
              <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {formatCurrency(categoryReport.averagePerTransaction, currency)}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Previous ({categoryReport.previousPeriodLabel})
              </p>
              <p className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {formatCurrency(categoryReport.previousPeriodTotal, currency)}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">Period Change</p>
              <div className="mt-1.5 flex items-center gap-1">
                {categoryReport.differenceAmount > 0 ? (
                  <ArrowUpRight size={17} className="text-rose-600" />
                ) : categoryReport.differenceAmount < 0 ? (
                  <ArrowDownRight size={17} className="text-emerald-600" />
                ) : (
                  <Minus size={17} className="text-slate-400" />
                )}
                <span className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50">
                  {categoryReport.differenceAmount > 0 ? '+' : ''}
                  {formatCurrency(categoryReport.differenceAmount, currency)}
                </span>
              </div>
              {categoryReport.percentageChange !== null && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {categoryReport.percentageChange > 0 ? '+' : ''}
                  {categoryReport.percentageChange.toFixed(1)}%
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Daily Breakdown
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                {categoryReport.dailyBreakdown.map((item) => (
                  <div
                    key={item.date}
                    className="px-5 py-3 flex items-center justify-between text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-800 dark:text-slate-200">{item.label}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatIndianDate(item.date)} · {item.count} tx
                      </p>
                    </div>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(item.total, currency)}
                    </span>
                  </div>
                ))}
                {categoryReport.dailyBreakdown.length === 0 && (
                  <div className="p-8 text-center text-xs text-slate-400">
                    No entries in this period.
                  </div>
                )}
              </div>
            </section>

            <section className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
                {categoryReport.category.name} Daily Spend
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryReport.dailyBreakdown}>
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
                      contentStyle={tooltipStyle}
                      formatter={(val) => [formatCurrency(Number(val ?? 0), currency), 'Spent']}
                    />
                    <Bar
                      dataKey="total"
                      fill={categoryReport.category.color}
                      radius={[5, 5, 0, 0]}
                      maxBarSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ================= TAB 3: AI FINANCIAL ASSISTANT ================= */}
      {subTab === 'assistant' && (
        <AIAssistantView
          expenses={expenses}
          incomes={incomes}
          categories={categories}
          budgets={budgets}
          familyMembers={familyMembers}
          currency={currency}
          language={language}
        />
      )}
    </div>
  );
};
