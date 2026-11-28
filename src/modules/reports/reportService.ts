import {
  BudgetConfig,
  Category,
  CurrencyCode,
  Expense,
  FamilyMember,
  Income,
} from '../../types/expense';
import {
  buildCategorySummary,
  buildDailyBreakdown,
  buildFinancialSnapshotForAI,
  buildMonthlyBreakdown,
  buildPaymentSummary,
  computeBudgetAlerts,
  computeDashboardMetrics,
  computeDeterministicInsights,
  generateCategoryAnalysis,
  generatePeriodReport,
  getAvailableYears,
  PeriodFilterParams,
} from '../../utils/calculations';
import {
  exportReportToCSV,
  exportReportToExcel,
  exportReportToImage,
  exportReportToPDF,
  ExportReportPayload,
  shareReportNative,
} from '../../utils/exporters';

/**
 * Dedicated Reports & Financial Analytics Module.
 * Encapsulates dashboard aggregations, 7-period report generation,
 * category comparisons, budget alert evaluation, AI ledger snapshots,
 * and multi-format export pipelines (Excel, PDF, PNG, JPEG, CSV, Share).
 */
export const ReportModuleService = {
  computeDashboardMetrics,
  generatePeriodReport,
  generateCategoryAnalysis,
  buildCategorySummary,
  buildPaymentSummary,
  buildDailyBreakdown,
  buildMonthlyBreakdown,
  computeBudgetAlerts,
  computeDeterministicInsights,
  getAvailableYears,

  buildAISnapshot(
    expenses: Expense[],
    incomes: Income[],
    categories: Category[],
    budgets: BudgetConfig,
    familyMembers: FamilyMember[],
    currency: CurrencyCode
  ) {
    return buildFinancialSnapshotForAI(
      expenses,
      incomes,
      categories,
      budgets,
      familyMembers,
      currency
    );
  },

  exportExcel(payload: ExportReportPayload) {
    return exportReportToExcel(payload);
  },

  exportPDF(payload: ExportReportPayload) {
    return exportReportToPDF(payload);
  },

  exportImage(payload: ExportReportPayload, format: 'png' | 'jpeg') {
    return exportReportToImage(payload, format);
  },

  exportCSV(payload: ExportReportPayload) {
    return exportReportToCSV(payload);
  },

  shareNative(payload: ExportReportPayload) {
    return shareReportNative(payload);
  },
};

export type { PeriodFilterParams, ExportReportPayload };
