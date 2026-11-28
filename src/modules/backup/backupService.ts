import { DEFAULT_CATEGORIES, DEFAULT_FAMILY_MEMBERS } from '../../constants/categories';
import {
  createCleanDefaultBudgets,
  createCleanDefaultSettings,
  CURRENT_SCHEMA_VERSION,
} from '../../core/migrations/migrationEngine';
import { createUuid, ensureEntityMeta, nowISO } from '../../core/utils/id';
import {
  AppSettings,
  BackupPayload,
  BillReminder,
  BudgetConfig,
  Category,
  Expense,
  FamilyMember,
  Income,
  RecurringRule,
} from '../../types/expense';

export interface LedgerSnapshot {
  expenses: Expense[];
  incomes: Income[];
  categories: Category[];
  budgets: BudgetConfig;
  recurringRules: RecurringRule[];
  billReminders: BillReminder[];
  familyMembers: FamilyMember[];
  settings: AppSettings;
}

/**
 * Creates a schema-versioned v3 backup payload containing complete structured
 * entities with unique IDs and timestamps.
 */
export function createBackupPayload(state: LedgerSnapshot): BackupPayload {
  return {
    app: 'HISABBOOK_AI',
    version: CURRENT_SCHEMA_VERSION,
    exportedAt: nowISO(),
    settings: state.settings,
    budgets: state.budgets,
    categories: state.categories,
    familyMembers: state.familyMembers,
    expenses: state.expenses,
    incomes: state.incomes,
    recurringRules: state.recurringRules,
    billReminders: state.billReminders,
  };
}

/**
 * Backward-compatible backup validator supporting v1 (`HISABBOOK`),
 * v2 (`HISABBOOK_AI`), and v3 structured payloads. Never drops valid user
 * records and automatically backfills missing timestamps/metadata.
 */
export function validateBackupPayload(raw: unknown): {
  valid: boolean;
  payload?: BackupPayload;
  error?: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Backup file is not a valid JSON object.' };
  }
  const obj = raw as Partial<BackupPayload>;
  if (obj.app !== 'HISABBOOK' && obj.app !== 'HISABBOOK_AI') {
    return {
      valid: false,
      error: 'Unrecognized backup format. Please choose a HISABBOOK or HISABBOOK AI JSON backup.',
    };
  }
  if (!Array.isArray(obj.expenses) || !Array.isArray(obj.categories)) {
    return { valid: false, error: 'Backup file is missing expenses or categories data.' };
  }

  const householdId = obj.settings?.householdId || createUuid();
  const fallbackSettings = createCleanDefaultSettings(householdId);
  const fallbackBudgets = createCleanDefaultBudgets(householdId);

  const validExpenses: Expense[] = obj.expenses
    .filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.amount === 'number' &&
        Number.isFinite(item.amount) &&
        item.amount > 0 &&
        typeof item.categoryId === 'string' &&
        typeof item.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.date)
    )
    .map((item) =>
      ensureEntityMeta(
        {
          ...item,
          title: item.title.trim(),
          amount: Math.round(item.amount * 100) / 100,
          paymentMethod: item.paymentMethod ?? 'Other',
          notes: typeof item.notes === 'string' ? item.notes : '',
        },
        householdId
      )
    );

  const validIncomes: Income[] = Array.isArray(obj.incomes)
    ? obj.incomes
        .filter(
          (item) =>
            item &&
            typeof item.id === 'string' &&
            typeof item.title === 'string' &&
            typeof item.amount === 'number' &&
            Number.isFinite(item.amount) &&
            item.amount > 0 &&
            typeof item.date === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(item.date)
        )
        .map((item) =>
          ensureEntityMeta(
            {
              ...item,
              title: item.title.trim(),
              amount: Math.round(item.amount * 100) / 100,
              category: item.category ?? 'Other Income',
              paymentMethod: item.paymentMethod ?? 'Bank Transfer',
              notes: typeof item.notes === 'string' ? item.notes : '',
            },
            householdId
          )
        )
    : [];

  const validCategories: Category[] = obj.categories
    .filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string')
    .map((c) =>
      ensureEntityMeta(
        {
          id: c.id,
          name: c.name.trim(),
          icon: typeof c.icon === 'string' ? c.icon : 'Package',
          color: typeof c.color === 'string' ? c.color : '#0F766E',
          monthlyBudget:
            typeof c.monthlyBudget === 'number' && c.monthlyBudget >= 0 ? c.monthlyBudget : 0,
          isDefault: Boolean(c.isDefault),
        },
        householdId
      )
    );

  const validFamily: FamilyMember[] =
    Array.isArray(obj.familyMembers) && obj.familyMembers.length > 0
      ? obj.familyMembers.map((m) => ensureEntityMeta(m, householdId))
      : DEFAULT_FAMILY_MEMBERS.map((m) => ensureEntityMeta(m, householdId));

  const validRecurring: RecurringRule[] = Array.isArray(obj.recurringRules)
    ? obj.recurringRules.map((r) => ensureEntityMeta(r, householdId))
    : [];

  const validReminders: BillReminder[] = Array.isArray(obj.billReminders)
    ? obj.billReminders.map((r) => ensureEntityMeta(r, householdId))
    : [];

  return {
    valid: true,
    payload: {
      app: 'HISABBOOK_AI',
      version: CURRENT_SCHEMA_VERSION,
      exportedAt: obj.exportedAt ?? nowISO(),
      settings: { ...fallbackSettings, ...(obj.settings ?? {}), householdId },
      budgets: {
        ...fallbackBudgets,
        ...(obj.budgets ?? {}),
        customPeriod: {
          ...fallbackBudgets.customPeriod,
          ...(obj.budgets?.customPeriod ?? {}),
        },
        householdId,
      },
      categories:
        validCategories.length > 0
          ? validCategories
          : DEFAULT_CATEGORIES.map((c) => ensureEntityMeta(c, householdId)),
      familyMembers: validFamily,
      expenses: validExpenses,
      incomes: validIncomes,
      recurringRules: validRecurring,
      billReminders: validReminders,
    },
  };
}
