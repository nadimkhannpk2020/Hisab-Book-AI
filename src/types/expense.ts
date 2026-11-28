export type PaymentMethod =
  | 'Cash'
  | 'UPI'
  | 'Debit Card'
  | 'Credit Card'
  | 'Bank Transfer'
  | 'Other';

export type IncomeCategory =
  | 'Salary'
  | 'Business Income'
  | 'Freelancing'
  | 'Rent Income'
  | 'Interest'
  | 'Investment Returns'
  | 'Other Income';

export type BillReminderType =
  | 'Electricity'
  | 'Water'
  | 'Mobile'
  | 'Internet'
  | 'Rent'
  | 'Insurance'
  | 'EMI'
  | 'Other Bills';

export type NavigationTab = 'home' | 'transactions' | 'add' | 'reports' | 'settings';

export type AddMode = 'expense' | 'income' | 'voice' | 'scan';

export type ReportPeriodType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'half_yearly'
  | 'yearly'
  | 'custom';

export type QuarterNumber = 1 | 2 | 3 | 4;
export type HalfYearNumber = 1 | 2;

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export type ThemeMode = 'light' | 'dark';

export type AppLanguage = 'English' | 'Hindi' | 'Hinglish';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'SGD';

export type FamilyRole = 'Admin' | 'Member' | 'Viewer';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  monthlyBudget: number;
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  syncStatus?: 'local' | 'pending' | 'synced';
  householdId?: string | null;
}

export interface FamilyMember {
  id: string;
  name: string;
  role: FamilyRole;
  email: string;
  color: string;
  canViewAll: boolean;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  syncStatus?: 'local' | 'pending' | 'synced';
  householdId?: string | null;
  userId?: string | null;
}

export interface BillAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  uploadedAt: string;
  createdAt?: string;
  updatedAt?: string;
  storagePath?: string | null;
  syncStatus?: 'local' | 'pending' | 'synced';
  householdId?: string | null;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  categoryId: string;
  /** Stored as YYYY-MM-DD in local calendar date */
  date: string;
  paymentMethod: PaymentMethod;
  notes: string;
  familyMemberId?: string;
  billNumber?: string;
  attachmentId?: string;
  recurringRuleId?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  syncStatus?: 'local' | 'pending' | 'synced';
  userId?: string | null;
  householdId?: string | null;
}

export interface Income {
  id: string;
  title: string;
  amount: number;
  category: IncomeCategory;
  /** Stored as YYYY-MM-DD in local calendar date */
  date: string;
  paymentMethod: PaymentMethod;
  notes: string;
  familyMemberId?: string;
  recurringRuleId?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  syncStatus?: 'local' | 'pending' | 'synced';
  userId?: string | null;
  householdId?: string | null;
}

export interface CustomBudgetPeriod {
  enabled: boolean;
  label: string;
  startDate: string;
  endDate: string;
  limit: number;
}

export interface BudgetConfig {
  id?: string;
  monthlyOverall: number;
  weeklyOverall: number;
  customPeriod: CustomBudgetPeriod;
  createdAt?: string;
  updatedAt?: string;
  householdId?: string | null;
}

export interface RecurringRule {
  id: string;
  type: 'expense' | 'income';
  title: string;
  amount: number;
  categoryId: string; // Expense category id or IncomeCategory name
  paymentMethod: PaymentMethod;
  frequency: RecurringFrequency;
  nextDueDate: string; // YYYY-MM-DD
  familyMemberId?: string;
  notes: string;
  active: boolean;
  lastPostedDate?: string;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  syncStatus?: 'local' | 'pending' | 'synced';
  householdId?: string | null;
}

export interface BillReminder {
  id: string;
  title: string;
  billType: BillReminderType;
  categoryId: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  notifyDaysBefore: number;
  recurringMonthly: boolean;
  paid: boolean;
  paidDate?: string;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  syncStatus?: 'local' | 'pending' | 'synced';
  householdId?: string | null;
}

export interface AppSettings {
  id?: string;
  profileName: string;
  profileEmail: string;
  familyGroupName: string;
  currency: CurrencyCode;
  language: AppLanguage;
  theme: ThemeMode;
  budgetAlertsEnabled: boolean;
  billRemindersEnabled: boolean;
  recurringAlertsEnabled: boolean;
  pinHash: string; // Empty string = no PIN lock
  seeded: boolean;
  updatedAt?: string;
  householdId?: string | null;
}

export interface CategorySummaryItem {
  categoryId: string;
  categoryName: string;
  icon: string;
  color: string;
  total: number;
  count: number;
  percentage: number;
  budget: number;
}

export interface PaymentMethodSummaryItem {
  method: PaymentMethod;
  total: number;
  count: number;
  percentage: number;
  color: string;
}

export interface DailyBreakdownItem {
  date: string; // YYYY-MM-DD
  label: string;
  total: number;
  incomeTotal?: number;
  count: number;
}

export interface MonthlyBreakdownItem {
  monthIndex: number; // 0-11
  monthKey: string; // YYYY-MM
  label: string;
  fullLabel: string;
  total: number;
  incomeTotal: number;
  count: number;
}

export interface BudgetAlertItem {
  id: string;
  scope: 'overall_monthly' | 'overall_weekly' | 'custom_period' | 'category';
  label: string;
  spent: number;
  limit: number;
  percentage: number;
  level: 'ok' | 'warn75' | 'warn90' | 'exceeded';
  categoryId?: string;
}

export interface PeriodReportResult {
  title: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  totalIncome: number;
  totalAmount: number; // Total Expenses
  netBalance: number;
  savingsRate: number;
  transactionCount: number;
  incomeCount: number;
  averageDaily: number;
  averageTransaction: number;
  averageMonthly: number;
  highestCategory: CategorySummaryItem | null;
  highestMonth: MonthlyBreakdownItem | null;
  highestDay: DailyBreakdownItem | null;
  categorySummary: CategorySummaryItem[];
  paymentSummary: PaymentMethodSummaryItem[];
  dailyBreakdown: DailyBreakdownItem[];
  monthlyBreakdown: MonthlyBreakdownItem[];
  transactions: Expense[];
  incomes: Income[];
}

export interface CategoryAnalysisResult {
  category: Category;
  title: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  totalAmount: number;
  transactionCount: number;
  averagePerTransaction: number;
  averagePerActiveDay: number;
  previousPeriodLabel: string;
  previousPeriodTotal: number;
  differenceAmount: number;
  percentageChange: number | null;
  dailyBreakdown: DailyBreakdownItem[];
  paymentSummary: PaymentMethodSummaryItem[];
  transactions: Expense[];
}

export interface VoiceParseResult {
  intent:
    | 'add_expense'
    | 'add_income'
    | 'query'
    | 'open_report'
    | 'export_report'
    | 'search'
    | 'unknown';
  transactionType?: 'expense' | 'income';
  title?: string;
  amount?: number;
  date?: string;
  categoryId?: string;
  categoryName?: string;
  paymentMethod?: PaymentMethod;
  notes?: string;
  familyMemberId?: string;
  reportPeriod?: ReportPeriodType;
  reportMonth?: number;
  reportYear?: number;
  reportQuarter?: number;
  exportFormat?: 'pdf' | 'excel' | 'csv' | 'png' | 'jpeg' | '';
  searchQuery?: string;
  confidence: number;
  ambiguousFields: string[];
  spokenReply: string;
}

export interface ScannedBillItem {
  name: string;
  quantity?: string;
  price: number;
  suggestedCategoryId: string;
  suggestedCategoryName?: string;
  uncertain?: boolean;
}

export interface ScannedBillResult {
  isValidBill: boolean;
  vendorName: string;
  billNumber?: string;
  billDate?: string;
  totalAmount: number;
  taxAmount?: number;
  paymentMethod?: PaymentMethod;
  suggestedCategoryId?: string;
  pageCountEstimated?: number;
  overallConfidence?: number;
  uncertainFields: string[];
  items: ScannedBillItem[];
}

export interface AIInsightItem {
  title: string;
  detail: string;
  recommendation: string;
  severity: 'positive' | 'warning' | 'info';
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export interface BackupPayload {
  app: 'HISABBOOK' | 'HISABBOOK_AI';
  version: number;
  exportedAt: string;
  settings: AppSettings;
  budgets: BudgetConfig;
  categories: Category[];
  familyMembers: FamilyMember[];
  expenses: Expense[];
  incomes: Income[];
  recurringRules: RecurringRule[];
  billReminders: BillReminder[];
}
