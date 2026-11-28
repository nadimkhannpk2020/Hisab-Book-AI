import { DEFAULT_CATEGORIES, DEFAULT_FAMILY_MEMBERS } from '../../constants/categories';
import {
  AppSettings,
  BillReminder,
  BudgetConfig,
  Category,
  Expense,
  FamilyMember,
  Income,
  RecurringRule,
} from '../../types/expense';
import { addDaysISO, getTodayISO } from '../../utils/formatters';
import { DatabaseAdapter } from '../adapters/types';
import { DatabaseMeta, MigrationRecord } from '../types/base';
import { createUuid, ensureEntityMeta, nowISO } from '../utils/id';

export const CURRENT_SCHEMA_VERSION = 3;

const LEGACY_V2_KEYS = {
  expenses: 'hisabbook_ai_expenses_v2',
  incomes: 'hisabbook_ai_incomes_v2',
  categories: 'hisabbook_ai_categories_v2',
  budgets: 'hisabbook_ai_budgets_v2',
  recurring: 'hisabbook_ai_recurring_v2',
  reminders: 'hisabbook_ai_reminders_v2',
  family: 'hisabbook_ai_family_v2',
  settings: 'hisabbook_ai_settings_v2',
} as const;

const LEGACY_V1_KEYS = {
  expenses: 'hisabbook_expenses_v1',
  categories: 'hisabbook_categories_v1',
  settings: 'hisabbook_settings_v1',
} as const;

export function createCleanDefaultSettings(householdId: string): AppSettings {
  return {
    id: 'default',
    profileName: 'Household Admin',
    profileEmail: '',
    familyGroupName: 'My Family Ledger',
    currency: 'INR',
    language: 'Hinglish',
    theme: 'light',
    budgetAlertsEnabled: true,
    billRemindersEnabled: true,
    recurringAlertsEnabled: true,
    pinHash: '',
    seeded: false,
    updatedAt: nowISO(),
    householdId,
  };
}

export function createCleanDefaultBudgets(householdId: string): BudgetConfig {
  const todayISO = getTodayISO();
  const ts = nowISO();
  return {
    id: 'default',
    monthlyOverall: 0,
    weeklyOverall: 0,
    customPeriod: {
      enabled: false,
      label: 'Custom Budget Period',
      startDate: todayISO,
      endDate: addDaysISO(todayISO, 30),
      limit: 0,
    },
    createdAt: ts,
    updatedAt: ts,
    householdId,
  };
}

function mergeByIdPreservingExisting<T extends { id: string }>(
  existing: T[],
  incoming: T[]
): T[] {
  const byId = new Map<string, T>();
  for (const item of incoming) {
    byId.set(item.id, item);
  }
  // Existing records always win — never overwrite user data during updates
  for (const item of existing) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values());
}

/**
 * Forward-only, idempotent, non-destructive schema migration engine.
 *
 * Guarantees:
 * - Existing user data from v1 (`HISABBOOK`), v2 (`HISABBOOK AI` kv_store/localStorage),
 *   and v3 structured tables is NEVER deleted or overwritten during app updates.
 * - Brand-new installations initialize with a clean, real empty ledger (zero permanent
 *   hardcoded sample transactions) plus editable default categories and primary profile.
 * - Every entity receives unique IDs, ISO-8601 timestamps, householdId, and syncStatus.
 */
export async function runDatabaseMigrations(adapter: DatabaseAdapter): Promise<DatabaseMeta> {
  const existingMeta = await adapter.getMeta();
  const currentVersion = existingMeta?.schemaVersion ?? 0;
  const householdId = existingMeta?.householdId || createUuid();
  const ts = nowISO();

  if (currentVersion >= CURRENT_SCHEMA_VERSION && existingMeta) {
    // Ensure default categories and primary member exist if someone cleared storage externally,
    // without touching any user records.
    const [existingCats, existingMembers, existingSettings, existingBudgets] = await Promise.all([
      adapter.getAll<Category>('categories'),
      adapter.getAll<FamilyMember>('family_members'),
      adapter.getSingleton<AppSettings>('settings'),
      adapter.getSingleton<BudgetConfig>('budgets'),
    ]);

    if (existingCats.length === 0) {
      await adapter.putMany(
        'categories',
        DEFAULT_CATEGORIES.map((c) => ensureEntityMeta(c, householdId))
      );
    }
    if (existingMembers.length === 0) {
      await adapter.putMany(
        'family_members',
        DEFAULT_FAMILY_MEMBERS.map((m) => ensureEntityMeta(m, householdId))
      );
    }
    if (!existingSettings) {
      await adapter.setSingleton('settings', createCleanDefaultSettings(householdId));
    }
    if (!existingBudgets) {
      await adapter.setSingleton('budgets', createCleanDefaultBudgets(householdId));
    }
    return existingMeta;
  }

  // Read any existing v3 records first so we never clobber partial/in-place data
  const [
    v3Expenses,
    v3Incomes,
    v3Categories,
    v3Recurring,
    v3Reminders,
    v3Family,
    v3Settings,
    v3Budgets,
  ] = await Promise.all([
    adapter.getAll<Expense>('expenses', { includeDeleted: true }),
    adapter.getAll<Income>('incomes', { includeDeleted: true }),
    adapter.getAll<Category>('categories', { includeDeleted: true }),
    adapter.getAll<RecurringRule>('recurring_rules', { includeDeleted: true }),
    adapter.getAll<BillReminder>('bill_reminders', { includeDeleted: true }),
    adapter.getAll<FamilyMember>('family_members', { includeDeleted: true }),
    adapter.getSingleton<AppSettings>('settings'),
    adapter.getSingleton<BudgetConfig>('budgets'),
  ]);

  // Non-destructively read legacy v2 and v1 stores
  const [
    legV2Exp,
    legV2Inc,
    legV2Cat,
    legV2Bud,
    legV2Rec,
    legV2Rem,
    legV2Fam,
    legV2Set,
    legV1Exp,
    legV1Cat,
    legV1Set,
  ] = await Promise.all([
    adapter.readLegacyKey<Expense[]>(LEGACY_V2_KEYS.expenses),
    adapter.readLegacyKey<Income[]>(LEGACY_V2_KEYS.incomes),
    adapter.readLegacyKey<Category[]>(LEGACY_V2_KEYS.categories),
    adapter.readLegacyKey<BudgetConfig>(LEGACY_V2_KEYS.budgets),
    adapter.readLegacyKey<RecurringRule[]>(LEGACY_V2_KEYS.recurring),
    adapter.readLegacyKey<BillReminder[]>(LEGACY_V2_KEYS.reminders),
    adapter.readLegacyKey<FamilyMember[]>(LEGACY_V2_KEYS.family),
    adapter.readLegacyKey<AppSettings>(LEGACY_V2_KEYS.settings),
    adapter.readLegacyKey<Expense[]>(LEGACY_V1_KEYS.expenses),
    adapter.readLegacyKey<Category[]>(LEGACY_V1_KEYS.categories),
    adapter.readLegacyKey<Partial<AppSettings>>(LEGACY_V1_KEYS.settings),
  ]);

  const legacyExpenses = Array.isArray(legV2Exp)
    ? legV2Exp
    : Array.isArray(legV1Exp)
      ? legV1Exp
      : [];
  const legacyIncomes = Array.isArray(legV2Inc) ? legV2Inc : [];
  const legacyCategories = Array.isArray(legV2Cat)
    ? legV2Cat
    : Array.isArray(legV1Cat)
      ? legV1Cat
      : [];
  const legacyRecurring = Array.isArray(legV2Rec) ? legV2Rec : [];
  const legacyReminders = Array.isArray(legV2Rem) ? legV2Rem : [];
  const legacyFamily = Array.isArray(legV2Fam) ? legV2Fam : [];
  const legacySettings = legV2Set ?? legV1Set ?? null;
  const legacyBudgets = legV2Bud ?? null;

  // Normalize & backfill timestamps/IDs/defaults without losing any user record
  const migratedExpenses = mergeByIdPreservingExisting(
    v3Expenses,
    legacyExpenses
      .filter((e) => e && typeof e.amount === 'number' && Number.isFinite(e.amount))
      .map((e) =>
        ensureEntityMeta(
          {
            ...e,
            paymentMethod: e.paymentMethod ?? 'Other',
            notes: typeof e.notes === 'string' ? e.notes : '',
          },
          householdId
        )
      )
  );

  const migratedIncomes = mergeByIdPreservingExisting(
    v3Incomes,
    legacyIncomes
      .filter((i) => i && typeof i.amount === 'number' && Number.isFinite(i.amount))
      .map((i) =>
        ensureEntityMeta(
          {
            ...i,
            category: i.category ?? 'Other Income',
            paymentMethod: i.paymentMethod ?? 'Bank Transfer',
            notes: typeof i.notes === 'string' ? i.notes : '',
          },
          householdId
        )
      )
  );

  const baseCategories =
    v3Categories.length > 0 || legacyCategories.length > 0
      ? mergeByIdPreservingExisting(
          v3Categories,
          legacyCategories.map((c) =>
            ensureEntityMeta(
              {
                ...c,
                monthlyBudget: typeof c.monthlyBudget === 'number' ? c.monthlyBudget : 0,
                icon: c.icon || 'Package',
                color: c.color || '#0F766E',
                isDefault: Boolean(c.isDefault),
              },
              householdId
            )
          )
        )
      : DEFAULT_CATEGORIES.map((c) => ensureEntityMeta(c, householdId));

  const migratedRecurring = mergeByIdPreservingExisting(
    v3Recurring,
    legacyRecurring.map((r) => ensureEntityMeta(r, householdId))
  );

  const migratedReminders = mergeByIdPreservingExisting(
    v3Reminders,
    legacyReminders.map((r) => ensureEntityMeta(r, householdId))
  );

  const migratedFamily =
    v3Family.length > 0 || legacyFamily.length > 0
      ? mergeByIdPreservingExisting(
          v3Family,
          legacyFamily.map((m) => ensureEntityMeta(m, householdId))
        )
      : DEFAULT_FAMILY_MEMBERS.map((m) => ensureEntityMeta(m, householdId));

  const mergedSettings: AppSettings = {
    ...createCleanDefaultSettings(householdId),
    ...(legacySettings ?? {}),
    ...(v3Settings ?? {}),
    householdId,
    updatedAt: ts,
  };

  const mergedBudgets: BudgetConfig = {
    ...createCleanDefaultBudgets(householdId),
    ...(legacyBudgets ?? {}),
    ...(v3Budgets ?? {}),
    customPeriod: {
      ...createCleanDefaultBudgets(householdId).customPeriod,
      ...(legacyBudgets?.customPeriod ?? {}),
      ...(v3Budgets?.customPeriod ?? {}),
    },
    householdId,
    updatedAt: ts,
  };

  // Persist upgraded records into normalized v3 tables (non-destructive)
  await Promise.all([
    migratedExpenses.length > 0 ? adapter.putMany('expenses', migratedExpenses) : Promise.resolve(),
    migratedIncomes.length > 0 ? adapter.putMany('incomes', migratedIncomes) : Promise.resolve(),
    adapter.putMany('categories', baseCategories),
    migratedRecurring.length > 0
      ? adapter.putMany('recurring_rules', migratedRecurring)
      : Promise.resolve(),
    migratedReminders.length > 0
      ? adapter.putMany('bill_reminders', migratedReminders)
      : Promise.resolve(),
    adapter.putMany('family_members', migratedFamily),
    adapter.setSingleton('settings', mergedSettings),
    adapter.setSingleton('budgets', mergedBudgets),
  ]);

  const migratedLegacyRecords =
    legacyExpenses.length +
    legacyIncomes.length +
    legacyRecurring.length +
    legacyReminders.length;

  const migrationRecord: MigrationRecord = {
    fromVersion: currentVersion,
    toVersion: CURRENT_SCHEMA_VERSION,
    appliedAt: ts,
    migratedCounts: {
      expenses: migratedExpenses.length,
      incomes: migratedIncomes.length,
      categories: baseCategories.length,
      recurringRules: migratedRecurring.length,
      billReminders: migratedReminders.length,
      familyMembers: migratedFamily.length,
    },
    notes:
      migratedLegacyRecords > 0
        ? `Non-destructively upgraded ${migratedLegacyRecords} existing user records into structured v3 tables.`
        : 'Initialized clean structured v3 database (no hardcoded sample transactions).',
  };

  const nextMeta: DatabaseMeta = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    initializedAt: existingMeta?.initializedAt || ts,
    lastUpdatedAt: ts,
    storageDriver: adapter.driver,
    householdId,
    migrationHistory: [...(existingMeta?.migrationHistory ?? []), migrationRecord],
  };

  await adapter.setMeta(nextMeta);
  return nextMeta;
}
