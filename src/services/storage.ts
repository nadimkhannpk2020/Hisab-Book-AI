import { DEFAULT_CATEGORIES, DEFAULT_FAMILY_MEMBERS } from '../constants/categories';
import { getDatabaseAdapter } from '../core/adapters';
import {
  createCleanDefaultBudgets,
  createCleanDefaultSettings,
  runDatabaseMigrations,
} from '../core/migrations/migrationEngine';
import { StorageDiagnostics } from '../core/types/base';
import { createUuid, ensureEntityMeta, nowISO } from '../core/utils/id';
import {
  createBackupPayload as createV3BackupPayload,
  validateBackupPayload as validateV3BackupPayload,
} from '../modules/backup/backupService';
import {
  AppSettings,
  BillAttachment,
  BillReminder,
  BudgetConfig,
  Category,
  Expense,
  FamilyMember,
  Income,
  RecurringRule,
} from '../types/expense';

export const DEFAULT_SETTINGS: AppSettings = createCleanDefaultSettings('local-household');

export interface HydratedAIState {
  expenses: Expense[];
  incomes: Income[];
  categories: Category[];
  budgets: BudgetConfig;
  recurringRules: RecurringRule[];
  billReminders: BillReminder[];
  familyMembers: FamilyMember[];
  settings: AppSettings;
  householdId: string;
  diagnostics: StorageDiagnostics;
}

/**
 * Hydrates application state through the structured v3 DatabaseAdapter after
 * running forward-only, non-destructive schema migrations.
 *
 * - Existing user data from v1/v2/v3 is always preserved intact.
 * - Brand-new installations start with an authentic empty ledger (no permanent
 *   hardcoded sample transactions).
 */
export async function hydrateAppState(): Promise<HydratedAIState> {
  const db = getDatabaseAdapter();
  const meta = await runDatabaseMigrations(db);
  const householdId = meta.householdId || createUuid();

  const [
    expenses,
    incomes,
    categories,
    recurringRules,
    billReminders,
    familyMembers,
    settings,
    budgets,
    diagnostics,
  ] = await Promise.all([
    db.getAll<Expense>('expenses'),
    db.getAll<Income>('incomes'),
    db.getAll<Category>('categories'),
    db.getAll<RecurringRule>('recurring_rules'),
    db.getAll<BillReminder>('bill_reminders'),
    db.getAll<FamilyMember>('family_members'),
    db.getSingleton<AppSettings>('settings'),
    db.getSingleton<BudgetConfig>('budgets'),
    db.getDiagnostics(),
  ]);

  const safeCategories =
    categories.length > 0
      ? categories
      : DEFAULT_CATEGORIES.map((c) => ensureEntityMeta(c, householdId));
  const safeFamily =
    familyMembers.length > 0
      ? familyMembers
      : DEFAULT_FAMILY_MEMBERS.map((m) => ensureEntityMeta(m, householdId));

  return {
    expenses,
    incomes,
    categories: safeCategories,
    recurringRules,
    billReminders,
    familyMembers: safeFamily,
    settings: settings ?? createCleanDefaultSettings(householdId),
    budgets: budgets ?? createCleanDefaultBudgets(householdId),
    householdId,
    diagnostics,
  };
}

// Binary Bill Attachments in structured `bill_attachments` store
export async function saveBillAttachment(attachment: BillAttachment): Promise<void> {
  const db = getDatabaseAdapter();
  const ts = nowISO();
  await db.put('bill_attachments', {
    ...attachment,
    createdAt: attachment.createdAt || ts,
    updatedAt: ts,
    syncStatus: 'pending',
  });
}

export async function getBillAttachment(id: string): Promise<BillAttachment | null> {
  const db = getDatabaseAdapter();
  return db.getById<BillAttachment>('bill_attachments', id);
}

// Backward-compatible table persistence helpers (delegated to DatabaseAdapter)
export async function saveExpenses(expenses: Expense[]): Promise<void> {
  const db = getDatabaseAdapter();
  await db.replaceTable('expenses', expenses);
}

export async function saveIncomes(incomes: Income[]): Promise<void> {
  const db = getDatabaseAdapter();
  await db.replaceTable('incomes', incomes);
}

export async function saveCategories(categories: Category[]): Promise<void> {
  const db = getDatabaseAdapter();
  await db.replaceTable('categories', categories);
}

export async function saveBudgets(budgets: BudgetConfig): Promise<void> {
  const db = getDatabaseAdapter();
  await db.setSingleton('budgets', { ...budgets, updatedAt: nowISO() });
}

export async function saveRecurringRules(rules: RecurringRule[]): Promise<void> {
  const db = getDatabaseAdapter();
  await db.replaceTable('recurring_rules', rules);
}

export async function saveBillReminders(reminders: BillReminder[]): Promise<void> {
  const db = getDatabaseAdapter();
  await db.replaceTable('bill_reminders', reminders);
}

export async function saveFamilyMembers(members: FamilyMember[]): Promise<void> {
  const db = getDatabaseAdapter();
  await db.replaceTable('family_members', members);
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = getDatabaseAdapter();
  await db.setSingleton('settings', { ...settings, updatedAt: nowISO() });
}

export async function getStorageDiagnostics(): Promise<StorageDiagnostics> {
  const db = getDatabaseAdapter();
  return db.getDiagnostics();
}

export const createBackupPayload = createV3BackupPayload;
export const validateBackupPayload = validateV3BackupPayload;
