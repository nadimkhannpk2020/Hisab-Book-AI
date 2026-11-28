import { DatabaseAdapter } from '../../core/adapters/types';
import { withCreateMeta, withUpdateMeta } from '../../core/utils/id';
import { Income, IncomeCategory, PaymentMethod } from '../../types/expense';
import { sortIncomesByDateDesc } from '../../utils/calculations';

export interface CreateIncomeInput {
  title: string;
  amount: number;
  category: IncomeCategory;
  date: string;
  paymentMethod: PaymentMethod;
  notes: string;
  familyMemberId?: string;
  recurringRuleId?: string;
}

export class IncomeModuleService {
  constructor(
    private readonly db: DatabaseAdapter,
    private readonly getHouseholdId: () => string
  ) {}

  async list(): Promise<Income[]> {
    const rows = await this.db.getAll<Income>('incomes');
    return sortIncomesByDateDesc(rows);
  }

  async create(input: CreateIncomeInput, defaultMemberId = 'fam-self'): Promise<Income> {
    const normalizedAmount = Math.round(Number(input.amount) * 100) / 100;
    if (!input.title.trim()) throw new Error('Income title is required.');
    if (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) {
      throw new Error('Income amount must be greater than zero.');
    }

    const record: Income = withCreateMeta(
      {
        title: input.title.trim(),
        amount: normalizedAmount,
        category: input.category,
        date: input.date,
        paymentMethod: input.paymentMethod,
        notes: (input.notes ?? '').trim(),
        familyMemberId: input.familyMemberId || defaultMemberId,
        recurringRuleId: input.recurringRuleId || undefined,
      },
      { householdId: this.getHouseholdId() }
    );

    await this.db.put('incomes', record);
    await this.db.enqueueSync({
      entity: 'incomes',
      recordId: record.id,
      operation: 'upsert',
      payload: record,
    });
    return record;
  }

  async update(existing: Income, updates: Partial<CreateIncomeInput>): Promise<Income> {
    const nextAmount =
      updates.amount !== undefined
        ? Math.round(Number(updates.amount) * 100) / 100
        : existing.amount;
    if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
      throw new Error('Income amount must be greater than zero.');
    }

    const updated: Income = withUpdateMeta(existing, {
      ...updates,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      amount: nextAmount,
      notes: updates.notes !== undefined ? updates.notes.trim() : existing.notes,
      householdId: existing.householdId ?? this.getHouseholdId(),
    });

    await this.db.put('incomes', updated);
    await this.db.enqueueSync({
      entity: 'incomes',
      recordId: updated.id,
      operation: 'upsert',
      payload: updated,
    });
    return updated;
  }

  async remove(id: string): Promise<void> {
    await this.db.delete('incomes', id);
    await this.db.enqueueSync({
      entity: 'incomes',
      recordId: id,
      operation: 'delete',
    });
  }
}
