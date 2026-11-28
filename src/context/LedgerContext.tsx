import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_CATEGORIES, DEFAULT_FAMILY_MEMBERS } from '../constants/categories';
import { getDatabaseAdapter } from '../core/adapters';
import {
  createCleanDefaultBudgets,
  createCleanDefaultSettings,
} from '../core/migrations/migrationEngine';
import { StorageDiagnostics } from '../core/types/base';
import { ensureEntityMeta, nowISO } from '../core/utils/id';
import { CategoryInput, CategoryModuleService } from '../modules/categories/categoryService';
import { CreateExpenseInput, ExpenseModuleService } from '../modules/expenses/expenseService';
import { FamilyModuleService } from '../modules/family/familyModule';
import { CreateIncomeInput, IncomeModuleService } from '../modules/income/incomeService';
import { subscriptionModule, SubscriptionPlanInfo } from '../modules/subscription/subscriptionModule';
import { TransactionModuleService } from '../modules/transactions/transactionService';
import {
  getStorageDiagnostics,
  hydrateAppState,
  saveBillReminders,
  saveBudgets,
  saveCategories,
  saveExpenses,
  saveFamilyMembers,
  saveIncomes,
  saveRecurringRules,
  saveSettings,
} from '../services/storage';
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
} from '../types/expense';
import {
  generateSampleBillReminders,
  generateSampleBudgets,
  generateSampleExpenses,
  generateSampleFamilyMembers,
  generateSampleIncomes,
  generateSampleRecurringRules,
} from '../utils/seedData';

export interface LedgerContextValue {
  hydrated: boolean;
  householdId: string;
  diagnostics: StorageDiagnostics | null;
  subscriptionPlan: SubscriptionPlanInfo;

  // Entity state
  expenses: Expense[];
  incomes: Income[];
  categories: Category[];
  budgets: BudgetConfig;
  recurringRules: RecurringRule[];
  billReminders: BillReminder[];
  familyMembers: FamilyMember[];
  settings: AppSettings;

  // Expense module actions
  saveExpense: (input: CreateExpenseInput, editingId?: string) => Promise<Expense>;
  saveMultipleExpenses: (inputs: CreateExpenseInput[]) => Promise<Expense[]>;
  deleteExpense: (id: string) => Promise<void>;

  // Income module actions
  saveIncome: (input: CreateIncomeInput, editingId?: string) => Promise<Income>;
  deleteIncome: (id: string) => Promise<void>;

  // Category module actions
  addCategory: (input: CategoryInput) => Promise<Category>;
  updateCategory: (id: string, updates: CategoryInput) => Promise<Category | null>;
  deleteCategory: (id: string) => Promise<{ ok: boolean; error?: string }>;

  // Transactions / Recurring / Reminders module actions
  addRecurringRule: (rule: Omit<RecurringRule, 'id'>) => Promise<RecurringRule>;
  toggleRecurringRule: (id: string) => Promise<void>;
  deleteRecurringRule: (id: string) => Promise<void>;
  postRecurringRuleNow: (rule: RecurringRule) => Promise<{
    alreadyPosted: boolean;
    nextDueDate?: string;
  }>;
  addBillReminder: (rem: Omit<BillReminder, 'id'>) => Promise<BillReminder>;
  markBillReminderPaid: (
    rem: BillReminder,
    recordExpense: boolean
  ) => Promise<{ shiftedNextDueDate?: string }>;
  deleteBillReminder: (id: string) => Promise<void>;

  // Family module actions
  addFamilyMember: (member: Omit<FamilyMember, 'id'>) => Promise<FamilyMember>;
  deleteFamilyMember: (id: string) => Promise<void>;

  // Settings, Budgets, Backup & Optional Demo Dataset
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  updateBudgets: (next: BudgetConfig) => Promise<void>;
  restoreBackup: (payload: BackupPayload, mode: 'replace' | 'merge') => Promise<void>;
  resetAllData: () => Promise<void>;
  loadOptionalDemoData: () => Promise<void>;
  refreshDiagnostics: () => Promise<void>;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

export const LedgerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hydrated, setHydrated] = useState(false);
  const [householdId, setHouseholdId] = useState('local-household');
  const [diagnostics, setDiagnostics] = useState<StorageDiagnostics | null>(null);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [budgets, setBudgets] = useState<BudgetConfig>(() =>
    createCleanDefaultBudgets('local-household')
  );
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [billReminders, setBillReminders] = useState<BillReminder[]>([]);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>(DEFAULT_FAMILY_MEMBERS);
  const [settings, setSettings] = useState<AppSettings>(() =>
    createCleanDefaultSettings('local-household')
  );

  // Separated domain module instances backed by the active DatabaseAdapter
  const modules = useMemo(() => {
    const db = getDatabaseAdapter();
    const getHousehold = () => householdId;
    const expenseService = new ExpenseModuleService(db, getHousehold);
    const incomeService = new IncomeModuleService(db, getHousehold);
    const categoryService = new CategoryModuleService(db, getHousehold);
    const transactionService = new TransactionModuleService(
      db,
      expenseService,
      incomeService,
      getHousehold
    );
    const familyService = new FamilyModuleService(db, getHousehold);
    return {
      expenseService,
      incomeService,
      categoryService,
      transactionService,
      familyService,
    };
  }, [householdId]);

  const refreshDiagnostics = useCallback(async () => {
    const diag = await getStorageDiagnostics();
    setDiagnostics(diag);
  }, []);

  // Hydrate structured DB via non-destructive migration engine
  useEffect(() => {
    let active = true;
    hydrateAppState()
      .then((state) => {
        if (!active) return;
        setHouseholdId(state.householdId);
        setExpenses(state.expenses);
        setIncomes(state.incomes);
        setCategories(state.categories);
        setBudgets(state.budgets);
        setRecurringRules(state.recurringRules);
        setBillReminders(state.billReminders);
        setFamilyMembers(state.familyMembers);
        setSettings(state.settings);
        setDiagnostics(state.diagnostics);
        setHydrated(true);
      })
      .catch(() => {
        if (active) setHydrated(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Expense Module Operations
  const saveExpense = useCallback(
    async (input: CreateExpenseInput, editingId?: string): Promise<Expense> => {
      if (editingId) {
        const existing = expenses.find((e) => e.id === editingId);
        if (existing) {
          const updated = await modules.expenseService.update(existing, input);
          setExpenses((prev) => prev.map((e) => (e.id === editingId ? updated : e)));
          void refreshDiagnostics();
          return updated;
        }
      }
      const created = await modules.expenseService.create(
        input,
        familyMembers[0]?.id || 'fam-self'
      );
      setExpenses((prev) => [created, ...prev]);
      void refreshDiagnostics();
      return created;
    },
    [expenses, familyMembers, modules.expenseService, refreshDiagnostics]
  );

  const saveMultipleExpenses = useCallback(
    async (inputs: CreateExpenseInput[]): Promise<Expense[]> => {
      const created = await modules.expenseService.createMany(
        inputs,
        familyMembers[0]?.id || 'fam-self'
      );
      if (created.length > 0) {
        setExpenses((prev) => [...created, ...prev]);
        void refreshDiagnostics();
      }
      return created;
    },
    [familyMembers, modules.expenseService, refreshDiagnostics]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      await modules.expenseService.remove(id);
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      void refreshDiagnostics();
    },
    [modules.expenseService, refreshDiagnostics]
  );

  // Income Module Operations
  const saveIncome = useCallback(
    async (input: CreateIncomeInput, editingId?: string): Promise<Income> => {
      if (editingId) {
        const existing = incomes.find((i) => i.id === editingId);
        if (existing) {
          const updated = await modules.incomeService.update(existing, input);
          setIncomes((prev) => prev.map((i) => (i.id === editingId ? updated : i)));
          void refreshDiagnostics();
          return updated;
        }
      }
      const created = await modules.incomeService.create(
        input,
        familyMembers[0]?.id || 'fam-self'
      );
      setIncomes((prev) => [created, ...prev]);
      void refreshDiagnostics();
      return created;
    },
    [incomes, familyMembers, modules.incomeService, refreshDiagnostics]
  );

  const deleteIncome = useCallback(
    async (id: string) => {
      await modules.incomeService.remove(id);
      setIncomes((prev) => prev.filter((i) => i.id !== id));
      void refreshDiagnostics();
    },
    [modules.incomeService, refreshDiagnostics]
  );

  // Category Module Operations
  const addCategory = useCallback(
    async (input: CategoryInput): Promise<Category> => {
      const created = await modules.categoryService.create(input);
      setCategories((prev) => [...prev, created]);
      void refreshDiagnostics();
      return created;
    },
    [modules.categoryService, refreshDiagnostics]
  );

  const updateCategory = useCallback(
    async (id: string, updates: CategoryInput): Promise<Category | null> => {
      const existing = categories.find((c) => c.id === id);
      if (!existing) return null;
      const updated = await modules.categoryService.update(existing, updates);
      setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)));
      void refreshDiagnostics();
      return updated;
    },
    [categories, modules.categoryService, refreshDiagnostics]
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      const check = modules.categoryService.canDelete(id, expenses, categories.length);
      if (!check.allowed) return { ok: false, error: check.reason };
      await modules.categoryService.remove(id);
      setCategories((prev) => prev.filter((c) => c.id !== id));
      void refreshDiagnostics();
      return { ok: true };
    },
    [categories.length, expenses, modules.categoryService, refreshDiagnostics]
  );

  // Transactions / Recurring / Reminders Module Operations
  const addRecurringRule = useCallback(
    async (rule: Omit<RecurringRule, 'id'>): Promise<RecurringRule> => {
      const created = await modules.transactionService.createRecurringRule(rule);
      setRecurringRules((prev) => [created, ...prev]);
      void refreshDiagnostics();
      return created;
    },
    [modules.transactionService, refreshDiagnostics]
  );

  const toggleRecurringRule = useCallback(
    async (id: string) => {
      const existing = recurringRules.find((r) => r.id === id);
      if (!existing) return;
      const updated = await modules.transactionService.toggleRecurringRule(existing);
      setRecurringRules((prev) => prev.map((r) => (r.id === id ? updated : r)));
    },
    [modules.transactionService, recurringRules]
  );

  const deleteRecurringRule = useCallback(
    async (id: string) => {
      await modules.transactionService.removeRecurringRule(id);
      setRecurringRules((prev) => prev.filter((r) => r.id !== id));
      void refreshDiagnostics();
    },
    [modules.transactionService, refreshDiagnostics]
  );

  const postRecurringRuleNow = useCallback(
    async (rule: RecurringRule) => {
      const result = await modules.transactionService.postRecurringRule(
        rule,
        expenses,
        incomes,
        familyMembers[0]?.id || 'fam-self'
      );
      if (result.alreadyPosted) return { alreadyPosted: true };
      if (result.createdExpense) {
        setExpenses((prev) => [result.createdExpense!, ...prev]);
      }
      if (result.createdIncome) {
        setIncomes((prev) => [result.createdIncome!, ...prev]);
      }
      if (result.updatedRule) {
        setRecurringRules((prev) =>
          prev.map((r) => (r.id === rule.id ? result.updatedRule! : r))
        );
      }
      void refreshDiagnostics();
      return { alreadyPosted: false, nextDueDate: result.nextDueDate };
    },
    [expenses, familyMembers, incomes, modules.transactionService, refreshDiagnostics]
  );

  const addBillReminder = useCallback(
    async (rem: Omit<BillReminder, 'id'>): Promise<BillReminder> => {
      const created = await modules.transactionService.createBillReminder(rem);
      setBillReminders((prev) => [created, ...prev]);
      void refreshDiagnostics();
      return created;
    },
    [modules.transactionService, refreshDiagnostics]
  );

  const markBillReminderPaid = useCallback(
    async (rem: BillReminder, recordExpense: boolean) => {
      const result = await modules.transactionService.markReminderPaid(
        rem,
        recordExpense,
        familyMembers[0]?.id || 'fam-self'
      );
      if (result.createdExpense) {
        setExpenses((prev) => [result.createdExpense!, ...prev]);
      }
      setBillReminders((prev) =>
        prev.map((r) => (r.id === rem.id ? result.updatedReminder : r))
      );
      void refreshDiagnostics();
      return { shiftedNextDueDate: result.shiftedNextDueDate };
    },
    [familyMembers, modules.transactionService, refreshDiagnostics]
  );

  const deleteBillReminder = useCallback(
    async (id: string) => {
      await modules.transactionService.removeBillReminder(id);
      setBillReminders((prev) => prev.filter((r) => r.id !== id));
      void refreshDiagnostics();
    },
    [modules.transactionService, refreshDiagnostics]
  );

  // Family Module Operations
  const addFamilyMember = useCallback(
    async (member: Omit<FamilyMember, 'id'>): Promise<FamilyMember> => {
      const created = await modules.familyService.addMember(member);
      setFamilyMembers((prev) => [...prev, created]);
      void refreshDiagnostics();
      return created;
    },
    [modules.familyService, refreshDiagnostics]
  );

  const deleteFamilyMember = useCallback(
    async (id: string) => {
      await modules.familyService.removeMember(id);
      setFamilyMembers((prev) => prev.filter((m) => m.id !== id));
      void refreshDiagnostics();
    },
    [modules.familyService, refreshDiagnostics]
  );

  // Settings & Budgets
  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next: AppSettings = { ...settings, ...partial, updatedAt: nowISO(), householdId };
      setSettings(next);
      await saveSettings(next);
    },
    [householdId, settings]
  );

  const updateBudgets = useCallback(
    async (next: BudgetConfig) => {
      const enriched: BudgetConfig = { ...next, updatedAt: nowISO(), householdId };
      setBudgets(enriched);
      await saveBudgets(enriched);
    },
    [householdId]
  );

  // Backup / Restore
  const restoreBackup = useCallback(
    async (payload: BackupPayload, mode: 'replace' | 'merge') => {
      if (mode === 'replace') {
        setExpenses(payload.expenses);
        setIncomes(payload.incomes);
        setCategories(payload.categories);
        setBudgets(payload.budgets);
        setFamilyMembers(payload.familyMembers);
        setRecurringRules(payload.recurringRules);
        setBillReminders(payload.billReminders);
        setSettings(payload.settings);
        await Promise.all([
          saveExpenses(payload.expenses),
          saveIncomes(payload.incomes),
          saveCategories(payload.categories),
          saveBudgets(payload.budgets),
          saveFamilyMembers(payload.familyMembers),
          saveRecurringRules(payload.recurringRules),
          saveBillReminders(payload.billReminders),
          saveSettings(payload.settings),
        ]);
        void refreshDiagnostics();
        return;
      }

      const expIds = new Set(expenses.map((e) => e.id));
      const incIds = new Set(incomes.map((i) => i.id));
      const catIds = new Set(categories.map((c) => c.id));
      const recIds = new Set(recurringRules.map((r) => r.id));
      const remIds = new Set(billReminders.map((r) => r.id));

      const nextExp = [...payload.expenses.filter((e) => !expIds.has(e.id)), ...expenses];
      const nextInc = [...payload.incomes.filter((i) => !incIds.has(i.id)), ...incomes];
      const nextCat = [...categories, ...payload.categories.filter((c) => !catIds.has(c.id))];
      const nextRec = [...payload.recurringRules.filter((r) => !recIds.has(r.id)), ...recurringRules];
      const nextRem = [...payload.billReminders.filter((r) => !remIds.has(r.id)), ...billReminders];

      setExpenses(nextExp);
      setIncomes(nextInc);
      setCategories(nextCat);
      setRecurringRules(nextRec);
      setBillReminders(nextRem);
      await Promise.all([
        saveExpenses(nextExp),
        saveIncomes(nextInc),
        saveCategories(nextCat),
        saveRecurringRules(nextRec),
        saveBillReminders(nextRem),
      ]);
      void refreshDiagnostics();
    },
    [billReminders, categories, expenses, incomes, recurringRules, refreshDiagnostics]
  );

  // Explicit User-Initiated Reset
  const resetAllData = useCallback(async () => {
    const cleanCats = DEFAULT_CATEGORIES.map((c) => ensureEntityMeta(c, householdId));
    const cleanBudgets = createCleanDefaultBudgets(householdId);
    const cleanSettings: AppSettings = { ...settings, seeded: false, updatedAt: nowISO() };
    setExpenses([]);
    setIncomes([]);
    setRecurringRules([]);
    setBillReminders([]);
    setCategories(cleanCats);
    setBudgets(cleanBudgets);
    setSettings(cleanSettings);
    await Promise.all([
      saveExpenses([]),
      saveIncomes([]),
      saveRecurringRules([]),
      saveBillReminders([]),
      saveCategories(cleanCats),
      saveBudgets(cleanBudgets),
      saveSettings(cleanSettings),
    ]);
    void refreshDiagnostics();
  }, [householdId, refreshDiagnostics, settings]);

  // Explicit Optional Demo Dataset Loader (never auto-loaded permanently)
  const loadOptionalDemoData = useCallback(async () => {
    const sExp = generateSampleExpenses().map((e) => ensureEntityMeta(e, householdId));
    const sInc = generateSampleIncomes().map((i) => ensureEntityMeta(i, householdId));
    const sRec = generateSampleRecurringRules().map((r) => ensureEntityMeta(r, householdId));
    const sRem = generateSampleBillReminders().map((r) => ensureEntityMeta(r, householdId));
    const sFam = generateSampleFamilyMembers().map((m) => ensureEntityMeta(m, householdId));
    const sBud = { ...generateSampleBudgets(), householdId, updatedAt: nowISO() };
    const nextSettings: AppSettings = { ...settings, seeded: true, updatedAt: nowISO() };

    setExpenses(sExp);
    setIncomes(sInc);
    setRecurringRules(sRec);
    setBillReminders(sRem);
    setFamilyMembers(sFam);
    setBudgets(sBud);
    setSettings(nextSettings);

    await Promise.all([
      saveExpenses(sExp),
      saveIncomes(sInc),
      saveRecurringRules(sRec),
      saveBillReminders(sRem),
      saveFamilyMembers(sFam),
      saveBudgets(sBud),
      saveSettings(nextSettings),
    ]);
    void refreshDiagnostics();
  }, [householdId, refreshDiagnostics, settings]);

  const subscriptionPlan = useMemo(() => subscriptionModule.getCurrentPlan(), []);

  const value: LedgerContextValue = {
    hydrated,
    householdId,
    diagnostics,
    subscriptionPlan,
    expenses,
    incomes,
    categories,
    budgets,
    recurringRules,
    billReminders,
    familyMembers,
    settings,
    saveExpense,
    saveMultipleExpenses,
    deleteExpense,
    saveIncome,
    deleteIncome,
    addCategory,
    updateCategory,
    deleteCategory,
    addRecurringRule,
    toggleRecurringRule,
    deleteRecurringRule,
    postRecurringRuleNow,
    addBillReminder,
    markBillReminderPaid,
    deleteBillReminder,
    addFamilyMember,
    deleteFamilyMember,
    updateSettings,
    updateBudgets,
    restoreBackup,
    resetAllData,
    loadOptionalDemoData,
    refreshDiagnostics,
  };

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
};

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error('useLedger must be used inside a LedgerProvider.');
  }
  return ctx;
}
