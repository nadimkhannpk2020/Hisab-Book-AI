import { DatabaseAdapter } from '../../core/adapters/types';
import { withCreateMeta, withUpdateMeta } from '../../core/utils/id';
import {
  BillReminder,
  Expense,
  Income,
  IncomeCategory,
  RecurringRule,
} from '../../types/expense';
import { addMonthsISO, advanceRecurringDate, getTodayISO } from '../../utils/formatters';
import { ExpenseModuleService } from '../expenses/expenseService';
import { IncomeModuleService } from '../income/incomeService';

export type UnifiedLedgerEntry =
  | { kind: 'expense'; id: string; date: string; createdAt: string; amount: number; record: Expense }
  | { kind: 'income'; id: string; date: string; createdAt: string; amount: number; record: Income };

/**
 * Dedicated Transaction, Recurring Schedule & Bill Reminder domain module.
 * Coordinates unified chronological timelines across Expenses & Income plus
 * duplicate-safe recurring posting and bill reminder rollovers.
 */
export class TransactionModuleService {
  constructor(
    private readonly db: DatabaseAdapter,
    private readonly expenseService: ExpenseModuleService,
    private readonly incomeService: IncomeModuleService,
    private readonly getHouseholdId: () => string
  ) {}

  buildUnifiedTimeline(expenses: Expense[], incomes: Income[]): UnifiedLedgerEntry[] {
    const expItems: UnifiedLedgerEntry[] = expenses.map((record) => ({
      kind: 'expense',
      id: record.id,
      date: record.date,
      createdAt: record.createdAt,
      amount: record.amount,
      record,
    }));
    const incItems: UnifiedLedgerEntry[] = incomes.map((record) => ({
      kind: 'income',
      id: record.id,
      date: record.date,
      createdAt: record.createdAt,
      amount: record.amount,
      record,
    }));
    return [...expItems, ...incItems].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }

  // Recurring Rules
  async listRecurringRules(): Promise<RecurringRule[]> {
    return this.db.getAll<RecurringRule>('recurring_rules');
  }

  async createRecurringRule(input: Omit<RecurringRule, 'id'>): Promise<RecurringRule> {
    const record: RecurringRule = withCreateMeta(
      { ...input },
      { householdId: this.getHouseholdId() }
    );
    await this.db.put('recurring_rules', record);
    await this.db.enqueueSync({
      entity: 'recurring_rules',
      recordId: record.id,
      operation: 'upsert',
      payload: record,
    });
    return record;
  }

  async toggleRecurringRule(rule: RecurringRule): Promise<RecurringRule> {
    const updated: RecurringRule = withUpdateMeta(rule, { active: !rule.active });
    await this.db.put('recurring_rules', updated);
    await this.db.enqueueSync({
      entity: 'recurring_rules',
      recordId: updated.id,
      operation: 'upsert',
      payload: updated,
    });
    return updated;
  }

  async removeRecurringRule(id: string): Promise<void> {
    await this.db.delete('recurring_rules', id);
    await this.db.enqueueSync({
      entity: 'recurring_rules',
      recordId: id,
      operation: 'delete',
    });
  }

  async postRecurringRule(
    rule: RecurringRule,
    currentExpenses: Expense[],
    currentIncomes: Income[],
    defaultMemberId = 'fam-self'
  ): Promise<{
    alreadyPosted: boolean;
    createdExpense?: Expense;
    createdIncome?: Income;
    updatedRule?: RecurringRule;
    nextDueDate?: string;
  }> {
    const alreadyPosted =
      rule.type === 'expense'
        ? currentExpenses.some((e) => e.recurringRuleId === rule.id && e.date === rule.nextDueDate)
        : currentIncomes.some((i) => i.recurringRuleId === rule.id && i.date === rule.nextDueDate);

    if (alreadyPosted) {
      return { alreadyPosted: true };
    }

    let createdExpense: Expense | undefined;
    let createdIncome: Income | undefined;

    if (rule.type === 'expense') {
      createdExpense = await this.expenseService.create(
        {
          title: rule.title,
          amount: rule.amount,
          categoryId: rule.categoryId,
          date: rule.nextDueDate,
          paymentMethod: rule.paymentMethod,
          notes: rule.notes || `Recurring (${rule.frequency})`,
          familyMemberId: rule.familyMemberId || defaultMemberId,
          recurringRuleId: rule.id,
        },
        defaultMemberId
      );
    } else {
      createdIncome = await this.incomeService.create(
        {
          title: rule.title,
          amount: rule.amount,
          category: rule.categoryId as IncomeCategory,
          date: rule.nextDueDate,
          paymentMethod: rule.paymentMethod,
          notes: rule.notes || `Recurring (${rule.frequency})`,
          familyMemberId: rule.familyMemberId || defaultMemberId,
          recurringRuleId: rule.id,
        },
        defaultMemberId
      );
    }

    const nextDueDate = advanceRecurringDate(rule.nextDueDate, rule.frequency);
    const updatedRule: RecurringRule = withUpdateMeta(rule, {
      lastPostedDate: rule.nextDueDate,
      nextDueDate,
    });
    await this.db.put('recurring_rules', updatedRule);
    await this.db.enqueueSync({
      entity: 'recurring_rules',
      recordId: updatedRule.id,
      operation: 'upsert',
      payload: updatedRule,
    });

    return {
      alreadyPosted: false,
      createdExpense,
      createdIncome,
      updatedRule,
      nextDueDate,
    };
  }

  // Bill Reminders
  async listBillReminders(): Promise<BillReminder[]> {
    return this.db.getAll<BillReminder>('bill_reminders');
  }

  async createBillReminder(input: Omit<BillReminder, 'id'>): Promise<BillReminder> {
    const record: BillReminder = withCreateMeta(
      { ...input },
      { householdId: this.getHouseholdId() }
    );
    await this.db.put('bill_reminders', record);
    await this.db.enqueueSync({
      entity: 'bill_reminders',
      recordId: record.id,
      operation: 'upsert',
      payload: record,
    });
    return record;
  }

  async markReminderPaid(
    rem: BillReminder,
    recordExpense: boolean,
    defaultMemberId = 'fam-self'
  ): Promise<{
    updatedReminder: BillReminder;
    createdExpense?: Expense;
    shiftedNextDueDate?: string;
  }> {
    const today = getTodayISO();
    let createdExpense: Expense | undefined;

    if (recordExpense && rem.amount > 0) {
      createdExpense = await this.expenseService.create(
        {
          title: rem.title,
          amount: rem.amount,
          categoryId: rem.categoryId,
          date: today,
          paymentMethod: 'UPI',
          notes: `Paid from bill reminder (${rem.billType})`,
          familyMemberId: defaultMemberId,
        },
        defaultMemberId
      );
    }

    let updatedReminder: BillReminder;
    let shiftedNextDueDate: string | undefined;

    if (rem.recurringMonthly) {
      shiftedNextDueDate = addMonthsISO(rem.dueDate, 1);
      updatedReminder = withUpdateMeta(rem, {
        dueDate: shiftedNextDueDate,
        paid: false,
        paidDate: today,
      });
    } else {
      updatedReminder = withUpdateMeta(rem, {
        paid: true,
        paidDate: today,
      });
    }

    await this.db.put('bill_reminders', updatedReminder);
    await this.db.enqueueSync({
      entity: 'bill_reminders',
      recordId: updatedReminder.id,
      operation: 'upsert',
      payload: updatedReminder,
    });

    return { updatedReminder, createdExpense, shiftedNextDueDate };
  }

  async removeBillReminder(id: string): Promise<void> {
    await this.db.delete('bill_reminders', id);
    await this.db.enqueueSync({
      entity: 'bill_reminders',
      recordId: id,
      operation: 'delete',
    });
  }
}
