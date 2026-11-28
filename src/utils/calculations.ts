import {
  HALF_YEARS,
  MONTH_NAMES,
  MONTH_SHORT_NAMES,
  PAYMENT_METHOD_COLORS,
  PAYMENT_METHODS,
  QUARTERS,
} from '../constants/categories';
import {
  AIInsightItem,
  BudgetAlertItem,
  BudgetConfig,
  Category,
  CategoryAnalysisResult,
  CategorySummaryItem,
  CurrencyCode,
  DailyBreakdownItem,
  Expense,
  FamilyMember,
  HalfYearNumber,
  Income,
  MonthlyBreakdownItem,
  PaymentMethod,
  PaymentMethodSummaryItem,
  PeriodReportResult,
  QuarterNumber,
  ReportPeriodType,
} from '../types/expense';
import {
  addDaysISO,
  formatCurrency,
  formatDayMonthFull,
  formatIndianDate,
  formatLongDate,
  formatShortDayMonth,
  getDaysBetweenInclusive,
  getHalfYearRangeISO,
  getMonthRangeISO,
  getQuarterRangeISO,
  getTodayISO,
  getWeekRangeISO,
  getYearRangeISO,
  getYesterdayISO,
  parseISODate,
} from './formatters';

export interface PeriodFilterParams {
  periodType: ReportPeriodType;
  selectedDate: string;
  selectedMonth: number;
  selectedYear: number;
  selectedQuarter: QuarterNumber;
  selectedHalfYear: HalfYearNumber;
  customStartDate: string;
  customEndDate: string;
  categoryIds?: string[]; // Empty or undefined = All Categories
  paymentMethod?: PaymentMethod | 'all';
  familyMemberId?: string | 'all';
}

export function isValidExpense(exp: Expense): boolean {
  return (
    Boolean(exp) &&
    typeof exp.amount === 'number' &&
    Number.isFinite(exp.amount) &&
    exp.amount > 0 &&
    typeof exp.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(exp.date)
  );
}

export function isValidIncome(inc: Income): boolean {
  return (
    Boolean(inc) &&
    typeof inc.amount === 'number' &&
    Number.isFinite(inc.amount) &&
    inc.amount > 0 &&
    typeof inc.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(inc.date)
  );
}

export function sumExpenses(expenses: Expense[]): number {
  const raw = expenses.reduce((acc, item) => (isValidExpense(item) ? acc + item.amount : acc), 0);
  return Math.round(raw * 100) / 100;
}

export function sumIncomes(incomes: Income[]): number {
  const raw = incomes.reduce((acc, item) => (isValidIncome(item) ? acc + item.amount : acc), 0);
  return Math.round(raw * 100) / 100;
}

export function filterByDateRange(expenses: Expense[], startDate: string, endDate: string): Expense[] {
  const [start, end] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
  return expenses.filter((e) => isValidExpense(e) && e.date >= start && e.date <= end);
}

export function filterIncomesByDateRange(
  incomes: Income[],
  startDate: string,
  endDate: string
): Income[] {
  const [start, end] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
  return incomes.filter((i) => isValidIncome(i) && i.date >= start && i.date <= end);
}

export function sortExpensesByDateDesc(expenses: Expense[]): Expense[] {
  return [...expenses].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function sortIncomesByDateDesc(incomes: Income[]): Income[] {
  return [...incomes].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function computeDashboardMetrics(
  expenses: Expense[],
  incomes: Income[],
  todayISO: string = getTodayISO()
) {
  const validExp = expenses.filter(isValidExpense);
  const validInc = incomes.filter(isValidIncome);
  const todayDate = parseISODate(todayISO);
  const currentYear = todayDate.getFullYear();
  const currentMonth = todayDate.getMonth();

  const yesterdayISO = getYesterdayISO(todayISO);
  const weekRange = getWeekRangeISO(todayISO);
  const monthRange = getMonthRangeISO(currentYear, currentMonth);
  const yearRange = getYearRangeISO(currentYear);

  const todayExpenses = validExp.filter((e) => e.date === todayISO);
  const yesterdayExpenses = validExp.filter((e) => e.date === yesterdayISO);
  const weekExpenses = filterByDateRange(validExp, weekRange.start, weekRange.end);
  const monthExpenses = filterByDateRange(validExp, monthRange.start, monthRange.end);
  const yearExpenses = filterByDateRange(validExp, yearRange.start, yearRange.end);

  const monthIncomes = filterIncomesByDateRange(validInc, monthRange.start, monthRange.end);
  const yearIncomes = filterIncomesByDateRange(validInc, yearRange.start, yearRange.end);

  const monthIncomeTotal = sumIncomes(monthIncomes);
  const yearIncomeTotal = sumIncomes(yearIncomes);
  const allTimeIncomeTotal = sumIncomes(validInc);

  const monthTotal = sumExpenses(monthExpenses);
  const yearTotal = sumExpenses(yearExpenses);
  const allTimeTotal = sumExpenses(validExp);

  // Available balance (overall net) & Current Month Savings
  const availableBalance = Math.round((allTimeIncomeTotal - allTimeTotal) * 100) / 100;
  const monthSavings = Math.round((monthIncomeTotal - monthTotal) * 100) / 100;
  const yearSavings = Math.round((yearIncomeTotal - yearTotal) * 100) / 100;

  return {
    todayTotal: sumExpenses(todayExpenses),
    todayCount: todayExpenses.length,
    yesterdayTotal: sumExpenses(yesterdayExpenses),
    yesterdayCount: yesterdayExpenses.length,
    weekTotal: sumExpenses(weekExpenses),
    weekCount: weekExpenses.length,
    monthTotal,
    monthCount: monthExpenses.length,
    yearTotal,
    yearCount: yearExpenses.length,
    allTimeTotal,
    monthIncomeTotal,
    monthIncomeCount: monthIncomes.length,
    yearIncomeTotal,
    allTimeIncomeTotal,
    availableBalance,
    monthSavings,
    yearSavings,
    totalTransactions: validExp.length + validInc.length,
    totalExpenseTransactions: validExp.length,
    totalIncomeTransactions: validInc.length,
    monthLabel: `${MONTH_NAMES[currentMonth]} ${currentYear}`,
    currentYear,
    currentMonth,
    monthExpenses,
    yearExpenses,
    weekExpenses,
  };
}

export function buildCategorySummary(
  expenses: Expense[],
  categories: Category[]
): CategorySummaryItem[] {
  const valid = expenses.filter(isValidExpense);
  const grandTotal = sumExpenses(valid);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const totalsByCategory = new Map<string, { total: number; count: number }>();

  for (const exp of valid) {
    const existing = totalsByCategory.get(exp.categoryId) ?? { total: 0, count: 0 };
    existing.total = Math.round((existing.total + exp.amount) * 100) / 100;
    existing.count += 1;
    totalsByCategory.set(exp.categoryId, existing);
  }

  const summary: CategorySummaryItem[] = [];
  totalsByCategory.forEach((agg, categoryId) => {
    const cat = catMap.get(categoryId);
    summary.push({
      categoryId,
      categoryName: cat?.name ?? 'Other Expenses',
      icon: cat?.icon ?? 'Package',
      color: cat?.color ?? '#64748B',
      total: agg.total,
      count: agg.count,
      percentage: grandTotal > 0 ? Math.round((agg.total / grandTotal) * 1000) / 10 : 0,
      budget: cat?.monthlyBudget ?? 0,
    });
  });

  return summary.sort((a, b) => b.total - a.total);
}

export function buildPaymentSummary(expenses: Expense[]): PaymentMethodSummaryItem[] {
  const valid = expenses.filter(isValidExpense);
  const grandTotal = sumExpenses(valid);
  const map = new Map<string, { total: number; count: number }>();

  for (const exp of valid) {
    const entry = map.get(exp.paymentMethod) ?? { total: 0, count: 0 };
    entry.total = Math.round((entry.total + exp.amount) * 100) / 100;
    entry.count += 1;
    map.set(exp.paymentMethod, entry);
  }

  return PAYMENT_METHODS.map((method) => {
    const agg = map.get(method) ?? { total: 0, count: 0 };
    return {
      method,
      total: agg.total,
      count: agg.count,
      percentage: grandTotal > 0 ? Math.round((agg.total / grandTotal) * 1000) / 10 : 0,
      color: PAYMENT_METHOD_COLORS[method],
    };
  })
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);
}

export function buildDailyBreakdown(
  expenses: Expense[],
  startDate: string,
  endDate: string,
  options?: { includeZeroDays?: boolean; fullMonthLabel?: boolean; incomes?: Income[] }
): DailyBreakdownItem[] {
  const valid = filterByDateRange(expenses, startDate, endDate);
  const byDate = new Map<string, { total: number; incomeTotal: number; count: number }>();

  for (const exp of valid) {
    const cur = byDate.get(exp.date) ?? { total: 0, incomeTotal: 0, count: 0 };
    cur.total = Math.round((cur.total + exp.amount) * 100) / 100;
    cur.count += 1;
    byDate.set(exp.date, cur);
  }

  if (options?.incomes) {
    for (const inc of filterIncomesByDateRange(options.incomes, startDate, endDate)) {
      const cur = byDate.get(inc.date) ?? { total: 0, incomeTotal: 0, count: 0 };
      cur.incomeTotal = Math.round((cur.incomeTotal + inc.amount) * 100) / 100;
      byDate.set(inc.date, cur);
    }
  }

  const items: DailyBreakdownItem[] = [];
  const totalDays = getDaysBetweenInclusive(startDate, endDate);

  if (options?.includeZeroDays && totalDays <= 95) {
    let cursor = startDate <= endDate ? startDate : endDate;
    const stop = startDate <= endDate ? endDate : startDate;
    while (cursor <= stop) {
      const agg = byDate.get(cursor) ?? { total: 0, incomeTotal: 0, count: 0 };
      items.push({
        date: cursor,
        label: options?.fullMonthLabel ? formatDayMonthFull(cursor) : formatShortDayMonth(cursor),
        total: agg.total,
        incomeTotal: agg.incomeTotal,
        count: agg.count,
      });
      cursor = addDaysISO(cursor, 1);
    }
    return items;
  }

  const sortedDates = Array.from(byDate.keys()).sort((a, b) => a.localeCompare(b));
  for (const date of sortedDates) {
    const agg = byDate.get(date)!;
    items.push({
      date,
      label: options?.fullMonthLabel ? formatDayMonthFull(date) : formatShortDayMonth(date),
      total: agg.total,
      incomeTotal: agg.incomeTotal,
      count: agg.count,
    });
  }

  return items;
}

export function buildMonthlyBreakdown(
  expenses: Expense[],
  incomes: Income[],
  year: number,
  monthIndices?: number[]
): MonthlyBreakdownItem[] {
  const indices = monthIndices ?? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const validExp = expenses.filter(isValidExpense);
  const validInc = incomes.filter(isValidIncome);

  return indices.map((monthIndex) => {
    const monthNum = String(monthIndex + 1).padStart(2, '0');
    const prefix = `${year}-${monthNum}`;
    const matchingExp = validExp.filter((e) => e.date.startsWith(prefix));
    const matchingInc = validInc.filter((i) => i.date.startsWith(prefix));
    return {
      monthIndex,
      monthKey: prefix,
      label: MONTH_SHORT_NAMES[monthIndex],
      fullLabel: `${MONTH_NAMES[monthIndex]} ${year}`,
      total: sumExpenses(matchingExp),
      incomeTotal: sumIncomes(matchingInc),
      count: matchingExp.length,
    };
  });
}

export function resolvePeriodWindow(params: PeriodFilterParams): {
  startDate: string;
  endDate: string;
  title: string;
  periodLabel: string;
  previousStartDate: string;
  previousEndDate: string;
  previousLabel: string;
  monthIndicesForBar: number[];
  barYear: number;
} {
  const {
    periodType,
    selectedDate,
    selectedMonth,
    selectedYear,
    selectedQuarter,
    selectedHalfYear,
    customStartDate,
    customEndDate,
  } = params;

  switch (periodType) {
    case 'daily': {
      const prevDate = addDaysISO(selectedDate, -1);
      const dt = parseISODate(selectedDate);
      return {
        startDate: selectedDate,
        endDate: selectedDate,
        title: 'Daily Financial Report',
        periodLabel: formatLongDate(selectedDate),
        previousStartDate: prevDate,
        previousEndDate: prevDate,
        previousLabel: formatLongDate(prevDate),
        monthIndicesForBar: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        barYear: dt.getFullYear(),
      };
    }

    case 'weekly': {
      const { start, end } = getWeekRangeISO(selectedDate);
      const prevStart = addDaysISO(start, -7);
      const prevEnd = addDaysISO(end, -7);
      const dt = parseISODate(start);
      return {
        startDate: start,
        endDate: end,
        title: 'Weekly Financial Report',
        periodLabel: `Week of ${formatIndianDate(start)} – ${formatIndianDate(end)}`,
        previousStartDate: prevStart,
        previousEndDate: prevEnd,
        previousLabel: `${formatIndianDate(prevStart)} – ${formatIndianDate(prevEnd)}`,
        monthIndicesForBar: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        barYear: dt.getFullYear(),
      };
    }

    case 'monthly': {
      const { start, end } = getMonthRangeISO(selectedYear, selectedMonth);
      const prevMonth = selectedMonth === 0 ? 11 : selectedMonth - 1;
      const prevYear = selectedMonth === 0 ? selectedYear - 1 : selectedYear;
      const prevRange = getMonthRangeISO(prevYear, prevMonth);
      return {
        startDate: start,
        endDate: end,
        title: 'Monthly Financial Report',
        periodLabel: `${MONTH_NAMES[selectedMonth]} ${selectedYear}`,
        previousStartDate: prevRange.start,
        previousEndDate: prevRange.end,
        previousLabel: `${MONTH_NAMES[prevMonth]} ${prevYear}`,
        monthIndicesForBar: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        barYear: selectedYear,
      };
    }

    case 'quarterly': {
      const qInfo = QUARTERS.find((q) => q.quarter === selectedQuarter) ?? QUARTERS[0];
      const { start, end } = getQuarterRangeISO(selectedYear, selectedQuarter);
      const prevQuarter = (selectedQuarter === 1 ? 4 : selectedQuarter - 1) as QuarterNumber;
      const prevYear = selectedQuarter === 1 ? selectedYear - 1 : selectedYear;
      const prevRange = getQuarterRangeISO(prevYear, prevQuarter);
      const prevQInfo = QUARTERS.find((q) => q.quarter === prevQuarter) ?? QUARTERS[3];
      return {
        startDate: start,
        endDate: end,
        title: 'Quarterly Financial Report',
        periodLabel: `${qInfo.label} ${selectedYear}`,
        previousStartDate: prevRange.start,
        previousEndDate: prevRange.end,
        previousLabel: `${prevQInfo.shortLabel} ${prevYear}`,
        monthIndicesForBar: [qInfo.startMonth, qInfo.startMonth + 1, qInfo.startMonth + 2],
        barYear: selectedYear,
      };
    }

    case 'half_yearly': {
      const hInfo = HALF_YEARS.find((h) => h.half === selectedHalfYear) ?? HALF_YEARS[0];
      const { start, end } = getHalfYearRangeISO(selectedYear, selectedHalfYear);
      const prevHalf = (selectedHalfYear === 1 ? 2 : 1) as HalfYearNumber;
      const prevYear = selectedHalfYear === 1 ? selectedYear - 1 : selectedYear;
      const prevRange = getHalfYearRangeISO(prevYear, prevHalf);
      return {
        startDate: start,
        endDate: end,
        title: 'Half-Yearly Financial Report',
        periodLabel: `${hInfo.label} ${selectedYear}`,
        previousStartDate: prevRange.start,
        previousEndDate: prevRange.end,
        previousLabel: `H${prevHalf} ${prevYear}`,
        monthIndicesForBar: Array.from({ length: 6 }, (_, i) => hInfo.startMonth + i),
        barYear: selectedYear,
      };
    }

    case 'yearly': {
      const { start, end } = getYearRangeISO(selectedYear);
      const prevRange = getYearRangeISO(selectedYear - 1);
      return {
        startDate: start,
        endDate: end,
        title: 'Yearly Financial Report',
        periodLabel: `Year ${selectedYear}`,
        previousStartDate: prevRange.start,
        previousEndDate: prevRange.end,
        previousLabel: `Year ${selectedYear - 1}`,
        monthIndicesForBar: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        barYear: selectedYear,
      };
    }

    case 'custom': {
      const [start, end] =
        customStartDate <= customEndDate
          ? [customStartDate, customEndDate]
          : [customEndDate, customStartDate];
      const spanDays = getDaysBetweenInclusive(start, end);
      const prevEnd = addDaysISO(start, -1);
      const prevStart = addDaysISO(prevEnd, -(spanDays - 1));
      const startDt = parseISODate(start);
      return {
        startDate: start,
        endDate: end,
        title: 'Custom Date Range Report',
        periodLabel: `${formatIndianDate(start)} to ${formatIndianDate(end)}`,
        previousStartDate: prevStart,
        previousEndDate: prevEnd,
        previousLabel: `${formatIndianDate(prevStart)} to ${formatIndianDate(prevEnd)}`,
        monthIndicesForBar: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        barYear: startDt.getFullYear(),
      };
    }
  }
}

export function generatePeriodReport(
  allExpenses: Expense[],
  allIncomes: Income[],
  categories: Category[],
  params: PeriodFilterParams
): PeriodReportResult {
  const win = resolvePeriodWindow(params);

  // Apply dimension filters (categories, paymentMethod, familyMember)
  const scopedExpensesAll = allExpenses.filter((e) => {
    if (!isValidExpense(e)) return false;
    if (params.categoryIds && params.categoryIds.length > 0 && !params.categoryIds.includes(e.categoryId)) {
      return false;
    }
    if (params.paymentMethod && params.paymentMethod !== 'all' && e.paymentMethod !== params.paymentMethod) {
      return false;
    }
    if (
      params.familyMemberId &&
      params.familyMemberId !== 'all' &&
      (e.familyMemberId || 'fam-self') !== params.familyMemberId
    ) {
      return false;
    }
    return true;
  });

  const scopedIncomesAll = allIncomes.filter((i) => {
    if (!isValidIncome(i)) return false;
    if (params.paymentMethod && params.paymentMethod !== 'all' && i.paymentMethod !== params.paymentMethod) {
      return false;
    }
    if (
      params.familyMemberId &&
      params.familyMemberId !== 'all' &&
      (i.familyMemberId || 'fam-self') !== params.familyMemberId
    ) {
      return false;
    }
    return true;
  });

  const filteredExpenses = sortExpensesByDateDesc(
    filterByDateRange(scopedExpensesAll, win.startDate, win.endDate)
  );
  const filteredIncomes = sortIncomesByDateDesc(
    filterIncomesByDateRange(scopedIncomesAll, win.startDate, win.endDate)
  );

  const totalAmount = sumExpenses(filteredExpenses);
  const totalIncome = sumIncomes(filteredIncomes);
  const netBalance = Math.round((totalIncome - totalAmount) * 100) / 100;
  const savingsRate =
    totalIncome > 0 ? Math.round(((totalIncome - totalAmount) / totalIncome) * 1000) / 10 : 0;

  const transactionCount = filteredExpenses.length;
  const incomeCount = filteredIncomes.length;
  const daysInPeriod = getDaysBetweenInclusive(win.startDate, win.endDate);

  const todayISO = getTodayISO();
  let effectiveDays = daysInPeriod;
  if (todayISO >= win.startDate && todayISO <= win.endDate) {
    effectiveDays = getDaysBetweenInclusive(win.startDate, todayISO);
  }

  const averageDaily = Math.round((totalAmount / Math.max(1, effectiveDays)) * 100) / 100;
  const averageTransaction =
    transactionCount > 0 ? Math.round((totalAmount / transactionCount) * 100) / 100 : 0;

  const categorySummary = buildCategorySummary(filteredExpenses, categories);
  const paymentSummary = buildPaymentSummary(filteredExpenses);

  const includeZero =
    params.periodType === 'weekly' ||
    params.periodType === 'monthly' ||
    (params.periodType === 'custom' && daysInPeriod <= 45);
  const dailyBreakdown = buildDailyBreakdown(filteredExpenses, win.startDate, win.endDate, {
    includeZeroDays: includeZero,
    incomes: filteredIncomes,
  });

  const activeDays = dailyBreakdown.filter((d) => d.total > 0);
  const highestDay =
    activeDays.length > 0 ? [...activeDays].sort((a, b) => b.total - a.total)[0] : null;

  let monthlyBreakdown: MonthlyBreakdownItem[];
  if (params.periodType === 'custom') {
    const startDt = parseISODate(win.startDate);
    const endDt = parseISODate(win.endDate);
    const monthsList: MonthlyBreakdownItem[] = [];
    const cursor = new Date(startDt.getFullYear(), startDt.getMonth(), 1);
    const limit = new Date(endDt.getFullYear(), endDt.getMonth(), 1);
    while (cursor <= limit && monthsList.length < 24) {
      const y = cursor.getFullYear();
      const m = cursor.getMonth();
      const mKey = `${y}-${String(m + 1).padStart(2, '0')}`;
      const mExp = filteredExpenses.filter((e) => e.date.startsWith(mKey));
      const mInc = filteredIncomes.filter((i) => i.date.startsWith(mKey));
      monthsList.push({
        monthIndex: m,
        monthKey: mKey,
        label: `${MONTH_SHORT_NAMES[m]} ${String(y).slice(-2)}`,
        fullLabel: `${MONTH_NAMES[m]} ${y}`,
        total: sumExpenses(mExp),
        incomeTotal: sumIncomes(mInc),
        count: mExp.length,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }
    monthlyBreakdown = monthsList;
  } else if (params.periodType === 'quarterly' || params.periodType === 'half_yearly') {
    monthlyBreakdown = buildMonthlyBreakdown(
      filteredExpenses,
      filteredIncomes,
      win.barYear,
      win.monthIndicesForBar
    );
  } else {
    monthlyBreakdown = buildMonthlyBreakdown(
      scopedExpensesAll,
      scopedIncomesAll,
      win.barYear,
      win.monthIndicesForBar
    );
  }

  const activeMonths = monthlyBreakdown.filter((m) => m.total > 0);
  const highestMonth =
    activeMonths.length > 0 ? [...activeMonths].sort((a, b) => b.total - a.total)[0] : null;

  let monthDivisor = 1;
  if (params.periodType === 'quarterly') monthDivisor = 3;
  else if (params.periodType === 'half_yearly') monthDivisor = 6;
  else if (params.periodType === 'yearly') {
    const currentYr = parseISODate(todayISO).getFullYear();
    monthDivisor = params.selectedYear === currentYr ? parseISODate(todayISO).getMonth() + 1 : 12;
  } else if (params.periodType === 'custom') {
    monthDivisor = Math.max(1, monthlyBreakdown.length);
  }

  const averageMonthly = Math.round((totalAmount / Math.max(1, monthDivisor)) * 100) / 100;

  return {
    title: win.title,
    periodLabel: win.periodLabel,
    startDate: win.startDate,
    endDate: win.endDate,
    totalIncome,
    totalAmount,
    netBalance,
    savingsRate,
    transactionCount,
    incomeCount,
    averageDaily,
    averageTransaction,
    averageMonthly,
    highestCategory: categorySummary.length > 0 ? categorySummary[0] : null,
    highestMonth,
    highestDay,
    categorySummary,
    paymentSummary,
    dailyBreakdown,
    monthlyBreakdown,
    transactions: filteredExpenses,
    incomes: filteredIncomes,
  };
}

export function generateCategoryAnalysis(
  allExpenses: Expense[],
  category: Category,
  params: PeriodFilterParams
): CategoryAnalysisResult {
  const win = resolvePeriodWindow(params);
  const categoryExpensesAll = allExpenses.filter((e) => {
    if (!isValidExpense(e) || e.categoryId !== category.id) return false;
    if (params.paymentMethod && params.paymentMethod !== 'all' && e.paymentMethod !== params.paymentMethod) {
      return false;
    }
    if (
      params.familyMemberId &&
      params.familyMemberId !== 'all' &&
      (e.familyMemberId || 'fam-self') !== params.familyMemberId
    ) {
      return false;
    }
    return true;
  });

  const currentTransactions = sortExpensesByDateDesc(
    filterByDateRange(categoryExpensesAll, win.startDate, win.endDate)
  );
  const prevTransactions = filterByDateRange(
    categoryExpensesAll,
    win.previousStartDate,
    win.previousEndDate
  );

  const totalAmount = sumExpenses(currentTransactions);
  const previousPeriodTotal = sumExpenses(prevTransactions);
  const transactionCount = currentTransactions.length;

  const dailyBreakdown = buildDailyBreakdown(currentTransactions, win.startDate, win.endDate, {
    includeZeroDays: false,
    fullMonthLabel: true,
  });

  const activeDaysCount = dailyBreakdown.length;
  const averagePerTransaction =
    transactionCount > 0 ? Math.round((totalAmount / transactionCount) * 100) / 100 : 0;
  const averagePerActiveDay =
    activeDaysCount > 0 ? Math.round((totalAmount / activeDaysCount) * 100) / 100 : 0;

  const differenceAmount = Math.round((totalAmount - previousPeriodTotal) * 100) / 100;
  const percentageChange =
    previousPeriodTotal > 0
      ? Math.round(((totalAmount - previousPeriodTotal) / previousPeriodTotal) * 1000) / 10
      : null;

  return {
    category,
    title: `${category.name} – ${win.periodLabel}`,
    periodLabel: win.periodLabel,
    startDate: win.startDate,
    endDate: win.endDate,
    totalAmount,
    transactionCount,
    averagePerTransaction,
    averagePerActiveDay,
    previousPeriodLabel: win.previousLabel,
    previousPeriodTotal,
    differenceAmount,
    percentageChange,
    dailyBreakdown,
    paymentSummary: buildPaymentSummary(currentTransactions),
    transactions: currentTransactions,
  };
}

/**
 * Computes utilization & alert status (75%, 90%, 100%+) for Monthly Overall, Weekly, Custom Period, and per-Category budgets.
 */
export function computeBudgetAlerts(
  expenses: Expense[],
  categories: Category[],
  budgets: BudgetConfig,
  todayISO: string = getTodayISO()
): BudgetAlertItem[] {
  const alerts: BudgetAlertItem[] = [];
  const todayDt = parseISODate(todayISO);
  const monthRange = getMonthRangeISO(todayDt.getFullYear(), todayDt.getMonth());
  const weekRange = getWeekRangeISO(todayISO);

  const classify = (pct: number): BudgetAlertItem['level'] => {
    if (pct >= 100) return 'exceeded';
    if (pct >= 90) return 'warn90';
    if (pct >= 75) return 'warn75';
    return 'ok';
  };

  const monthExpenses = filterByDateRange(expenses, monthRange.start, monthRange.end);
  const monthSpent = sumExpenses(monthExpenses);

  if (budgets.monthlyOverall > 0) {
    const pct = Math.round((monthSpent / budgets.monthlyOverall) * 1000) / 10;
    alerts.push({
      id: 'budget-overall-monthly',
      scope: 'overall_monthly',
      label: `Monthly Overall Budget (${MONTH_NAMES[todayDt.getMonth()]})`,
      spent: monthSpent,
      limit: budgets.monthlyOverall,
      percentage: pct,
      level: classify(pct),
    });
  }

  if (budgets.weeklyOverall > 0) {
    const weekSpent = sumExpenses(filterByDateRange(expenses, weekRange.start, weekRange.end));
    const pct = Math.round((weekSpent / budgets.weeklyOverall) * 1000) / 10;
    alerts.push({
      id: 'budget-overall-weekly',
      scope: 'overall_weekly',
      label: 'Weekly Overall Budget (Mon–Sun)',
      spent: weekSpent,
      limit: budgets.weeklyOverall,
      percentage: pct,
      level: classify(pct),
    });
  }

  if (budgets.customPeriod.enabled && budgets.customPeriod.limit > 0) {
    const customSpent = sumExpenses(
      filterByDateRange(expenses, budgets.customPeriod.startDate, budgets.customPeriod.endDate)
    );
    const pct = Math.round((customSpent / budgets.customPeriod.limit) * 1000) / 10;
    alerts.push({
      id: 'budget-custom-period',
      scope: 'custom_period',
      label: budgets.customPeriod.label || 'Custom Period Budget',
      spent: customSpent,
      limit: budgets.customPeriod.limit,
      percentage: pct,
      level: classify(pct),
    });
  }

  // Category monthly budgets
  const spentByCat = new Map<string, number>();
  for (const e of monthExpenses) {
    spentByCat.set(e.categoryId, Math.round(((spentByCat.get(e.categoryId) ?? 0) + e.amount) * 100) / 100);
  }

  for (const cat of categories) {
    if (cat.monthlyBudget > 0) {
      const spent = spentByCat.get(cat.id) ?? 0;
      const pct = Math.round((spent / cat.monthlyBudget) * 1000) / 10;
      alerts.push({
        id: `budget-cat-${cat.id}`,
        scope: 'category',
        label: cat.name,
        spent,
        limit: cat.monthlyBudget,
        percentage: pct,
        level: classify(pct),
        categoryId: cat.id,
      });
    }
  }

  return alerts;
}

/**
 * Deterministic real-data financial insights (works 100% offline, never invents numbers).
 */
export function computeDeterministicInsights(
  expenses: Expense[],
  incomes: Income[],
  categories: Category[],
  budgets: BudgetConfig,
  currency: CurrencyCode,
  todayISO: string = getTodayISO()
): AIInsightItem[] {
  const insights: AIInsightItem[] = [];
  const todayDt = parseISODate(todayISO);
  const year = todayDt.getFullYear();
  const month = todayDt.getMonth();
  const prevMonth = month === 0 ? 11 : month - 1;
  const prevYear = month === 0 ? year - 1 : year;

  const curRange = getMonthRangeISO(year, month);
  const prevRange = getMonthRangeISO(prevYear, prevMonth);

  const curMonthExp = filterByDateRange(expenses, curRange.start, curRange.end);
  const prevMonthExp = filterByDateRange(expenses, prevRange.start, prevRange.end);
  const curMonthInc = filterIncomesByDateRange(incomes, curRange.start, curRange.end);

  const curTotal = sumExpenses(curMonthExp);
  const curIncTotal = sumIncomes(curMonthInc);
  const elapsedDays = Math.max(1, todayDt.getDate());
  const avgDaily = Math.round((curTotal / elapsedDays) * 100) / 100;

  if (curTotal > 0) {
    insights.push({
      title: `Average daily expenditure is ${formatCurrency(avgDaily, currency)}`,
      detail: `Across ${elapsedDays} elapsed days in ${MONTH_NAMES[month]} ${year}, total recorded spending is ${formatCurrency(curTotal, currency)}.`,
      recommendation:
        budgets.monthlyOverall > 0
          ? `At this pace, projected month-end spend is ${formatCurrency(avgDaily * 30, currency)} against your ${formatCurrency(budgets.monthlyOverall, currency)} monthly budget.`
          : 'Set an overall monthly budget in Settings to track your projected pace.',
      severity: budgets.monthlyOverall > 0 && avgDaily * 30 > budgets.monthlyOverall ? 'warning' : 'info',
    });
  }

  const curCats = buildCategorySummary(curMonthExp, categories);
  const prevCatsMap = new Map(
    buildCategorySummary(prevMonthExp, categories).map((c) => [c.categoryId, c.total])
  );

  if (curCats.length >= 2) {
    insights.push({
      title: `${curCats[1].categoryName} is your second-highest spending category`,
      detail: `Top category is ${curCats[0].categoryName} (${formatCurrency(curCats[0].total, currency)}, ${curCats[0].percentage.toFixed(1)}%), followed by ${curCats[1].categoryName} (${formatCurrency(curCats[1].total, currency)}, ${curCats[1].percentage.toFixed(1)}%).`,
      recommendation: `Reviewing ${curCats[1].categoryName} transactions can yield fast monthly savings without affecting fixed essentials.`,
      severity: 'info',
    });
  }

  // Largest MoM increase
  let biggestJump: { name: string; pct: number; cur: number; prev: number } | null = null;
  for (const cat of curCats) {
    const prevVal = prevCatsMap.get(cat.categoryId) ?? 0;
    if (prevVal > 0 && cat.total > prevVal) {
      const pct = Math.round(((cat.total - prevVal) / prevVal) * 1000) / 10;
      if (!biggestJump || pct > biggestJump.pct) {
        biggestJump = { name: cat.categoryName, pct, cur: cat.total, prev: prevVal };
      }
    }
  }
  if (biggestJump) {
    insights.push({
      title: `${biggestJump.name} increased by ${biggestJump.pct.toFixed(1)}% vs ${MONTH_NAMES[prevMonth]}`,
      detail: `Spent ${formatCurrency(biggestJump.cur, currency)} this month compared to ${formatCurrency(biggestJump.prev, currency)} last month.`,
      recommendation: `Open Category Analysis for ${biggestJump.name} to inspect which days drove the increase.`,
      severity: biggestJump.pct >= 15 ? 'warning' : 'info',
    });
  }

  // Savings health
  if (curIncTotal > 0) {
    const net = curIncTotal - curTotal;
    const rate = Math.round((net / curIncTotal) * 1000) / 10;
    insights.push({
      title:
        net >= 0
          ? `You have saved ${formatCurrency(net, currency)} (${rate.toFixed(1)}%) this month`
          : `Expenses exceed income by ${formatCurrency(Math.abs(net), currency)} this month`,
      detail: `Monthly income is ${formatCurrency(curIncTotal, currency)} versus ${formatCurrency(curTotal, currency)} in expenses.`,
      recommendation:
        rate >= 25
          ? 'Strong savings rate. Consider allocating surplus toward emergency reserves or investments.'
          : 'Aim to keep non-essential discretionary categories below 20% of monthly income.',
      severity: net >= 0 && rate >= 20 ? 'positive' : 'warning',
    });
  }

  return insights;
}

/**
 * Builds a concise, strictly accurate JSON snapshot of the user's real financial ledger for Gemini AI Assistant & Insights.
 */
export function buildFinancialSnapshotForAI(
  expenses: Expense[],
  incomes: Income[],
  categories: Category[],
  budgets: BudgetConfig,
  familyMembers: FamilyMember[],
  currency: CurrencyCode
) {
  const todayISO = getTodayISO();
  const todayDt = parseISODate(todayISO);
  const year = todayDt.getFullYear();
  const month = todayDt.getMonth();
  const prevMonth = month === 0 ? 11 : month - 1;
  const prevYear = month === 0 ? year - 1 : year;

  const dash = computeDashboardMetrics(expenses, incomes, todayISO);
  const curMonthRange = getMonthRangeISO(year, month);
  const prevMonthRange = getMonthRangeISO(prevYear, prevMonth);

  const curMonthExpenses = filterByDateRange(expenses, curMonthRange.start, curMonthRange.end);
  const prevMonthExpenses = filterByDateRange(expenses, prevMonthRange.start, prevMonthRange.end);
  const yearExpenses = filterByDateRange(expenses, `${year}-01-01`, `${year}-12-31`);

  const monthlyHistory = buildMonthlyBreakdown(expenses, incomes, year).map((m) => ({
    month: m.fullLabel,
    expenses: m.total,
    income: m.incomeTotal,
    netSavings: Math.round((m.incomeTotal - m.total) * 100) / 100,
    txCount: m.count,
  }));

  const budgetAlerts = computeBudgetAlerts(expenses, categories, budgets, todayISO)
    .filter((b) => b.level !== 'ok' || b.scope === 'overall_monthly')
    .map((b) => ({
      label: b.label,
      spent: b.spent,
      limit: b.limit,
      utilizationPct: b.percentage,
      status: b.level,
    }));

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const memberMap = new Map(familyMembers.map((m) => [m.id, m.name]));

  const familyBreakdown = familyMembers.map((member) => {
    const memberExp = curMonthExpenses.filter((e) => (e.familyMemberId || 'fam-self') === member.id);
    return {
      member: member.name,
      role: member.role,
      currentMonthSpent: sumExpenses(memberExp),
      txCount: memberExp.length,
    };
  });

  return {
    asOfDate: formatIndianDate(todayISO),
    currency,
    currentMonthName: `${MONTH_NAMES[month]} ${year}`,
    previousMonthName: `${MONTH_NAMES[prevMonth]} ${prevYear}`,
    summary: {
      todayExpenses: dash.todayTotal,
      yesterdayExpenses: dash.yesterdayTotal,
      thisWeekExpenses: dash.weekTotal,
      thisMonthExpenses: dash.monthTotal,
      thisMonthIncome: dash.monthIncomeTotal,
      thisMonthSavings: dash.monthSavings,
      thisMonthDailyAverage: Math.round((dash.monthTotal / Math.max(1, todayDt.getDate())) * 100) / 100,
      thisYearExpenses: dash.yearTotal,
      thisYearIncome: dash.yearIncomeTotal,
      thisYearSavings: dash.yearSavings,
      allTimeIncome: dash.allTimeIncomeTotal,
      allTimeExpenses: dash.allTimeTotal,
      availableBalance: dash.availableBalance,
      totalTransactions: dash.totalTransactions,
    },
    currentMonthByCategory: buildCategorySummary(curMonthExpenses, categories).map((c) => ({
      category: c.categoryName,
      spent: c.total,
      sharePct: c.percentage,
      budget: c.budget,
      count: c.count,
    })),
    previousMonthByCategory: buildCategorySummary(prevMonthExpenses, categories).map((c) => ({
      category: c.categoryName,
      spent: c.total,
      count: c.count,
    })),
    thisYearByCategory: buildCategorySummary(yearExpenses, categories).map((c) => ({
      category: c.categoryName,
      spent: c.total,
      sharePct: c.percentage,
      count: c.count,
    })),
    monthlyHistoryForYear: monthlyHistory,
    paymentMethodsCurrentMonth: buildPaymentSummary(curMonthExpenses),
    budgetStatus: budgetAlerts,
    familySpendingCurrentMonth: familyBreakdown,
    recentTransactions: sortExpensesByDateDesc(expenses)
      .slice(0, 20)
      .map((e) => ({
        date: formatIndianDate(e.date),
        title: e.title,
        category: catMap.get(e.categoryId) ?? 'Other Expenses',
        amount: e.amount,
        paymentMethod: e.paymentMethod,
        member: memberMap.get(e.familyMemberId || 'fam-self') ?? 'Self',
      })),
  };
}

export function findPotentialDuplicate(
  expenses: Expense[],
  candidate: {
    title: string;
    amount: number;
    categoryId: string;
    date: string;
    paymentMethod: string;
  },
  excludeId?: string
): Expense | undefined {
  const normalizedTitle = candidate.title.trim().toLowerCase();
  return expenses.find(
    (e) =>
      e.id !== excludeId &&
      e.date === candidate.date &&
      e.categoryId === candidate.categoryId &&
      e.paymentMethod === candidate.paymentMethod &&
      Math.abs(e.amount - candidate.amount) < 0.01 &&
      e.title.trim().toLowerCase() === normalizedTitle
  );
}

/**
 * Detects if a scanned bill appears to duplicate an already saved bill (by bill number or same date + total + vendor).
 */
export function findDuplicateScannedBill(
  expenses: Expense[],
  vendorName: string,
  billNumber: string | undefined,
  billDate: string,
  totalAmount: number
): Expense | undefined {
  const cleanBillNo = billNumber?.trim().toLowerCase();
  const cleanVendor = vendorName.trim().toLowerCase();
  return expenses.find((e) => {
    if (cleanBillNo && e.billNumber && e.billNumber.trim().toLowerCase() === cleanBillNo) {
      return true;
    }
    if (
      billDate &&
      e.date === billDate &&
      Math.abs(e.amount - totalAmount) < 1 &&
      cleanVendor &&
      (e.title.toLowerCase().includes(cleanVendor) || e.notes.toLowerCase().includes(cleanVendor))
    ) {
      return true;
    }
    return false;
  });
}

export function buildRecentDaysTrend(
  expenses: Expense[],
  days: number = 14,
  referenceISO: string = getTodayISO()
): DailyBreakdownItem[] {
  const end = referenceISO;
  const start = addDaysISO(referenceISO, -(days - 1));
  return buildDailyBreakdown(expenses, start, end, { includeZeroDays: true });
}

export function getAvailableYears(expenses: Expense[], incomes: Income[] = []): number[] {
  const currentYear = parseISODate(getTodayISO()).getFullYear();
  const years = new Set<number>([currentYear]);
  for (const e of expenses) {
    if (isValidExpense(e)) {
      const yr = Number(e.date.slice(0, 4));
      if (yr >= 2000 && yr <= 2100) years.add(yr);
    }
  }
  for (const i of incomes) {
    if (isValidIncome(i)) {
      const yr = Number(i.date.slice(0, 4));
      if (yr >= 2000 && yr <= 2100) years.add(yr);
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}
