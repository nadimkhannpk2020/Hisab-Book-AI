import { DatabaseAdapter } from '../../core/adapters/types';
import { createUuid, nowISO, withCreateMeta, withUpdateMeta } from '../../core/utils/id';
import { BillAttachment, Expense, PaymentMethod } from '../../types/expense';
import {
  findDuplicateScannedBill,
  findPotentialDuplicate,
  sortExpensesByDateDesc,
} from '../../utils/calculations';

export interface CreateExpenseInput {
  title: string;
  amount: number;
  categoryId: string;
  date: string;
  paymentMethod: PaymentMethod;
  notes: string;
  familyMemberId?: string;
  billNumber?: string;
  attachmentId?: string;
  recurringRuleId?: string;
}

export class ExpenseModuleService {
  constructor(
    private readonly db: DatabaseAdapter,
    private readonly getHouseholdId: () => string
  ) {}

  async list(): Promise<Expense[]> {
    const rows = await this.db.getAll<Expense>('expenses');
    return sortExpensesByDateDesc(rows);
  }

  async create(input: CreateExpenseInput, defaultMemberId = 'fam-self'): Promise<Expense> {
    const normalizedAmount = Math.round(Number(input.amount) * 100) / 100;
    if (!input.title.trim()) throw new Error('Expense title is required.');
    if (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) {
      throw new Error('Expense amount must be greater than zero.');
    }

    const record: Expense = withCreateMeta(
      {
        title: input.title.trim(),
        amount: normalizedAmount,
        categoryId: input.categoryId,
        date: input.date,
        paymentMethod: input.paymentMethod,
        notes: (input.notes ?? '').trim(),
        familyMemberId: input.familyMemberId || defaultMemberId,
        billNumber: input.billNumber?.trim() || undefined,
        attachmentId: input.attachmentId || undefined,
        recurringRuleId: input.recurringRuleId || undefined,
      },
      { householdId: this.getHouseholdId() }
    );

    await this.db.put('expenses', record);
    await this.db.enqueueSync({
      entity: 'expenses',
      recordId: record.id,
      operation: 'upsert',
      payload: record,
    });
    return record;
  }

  async createMany(
    inputs: CreateExpenseInput[],
    defaultMemberId = 'fam-self'
  ): Promise<Expense[]> {
    const householdId = this.getHouseholdId();
    const created: Expense[] = inputs
      .filter((i) => i.title.trim() && Number.isFinite(Number(i.amount)) && Number(i.amount) > 0)
      .map((input) =>
        withCreateMeta(
          {
            title: input.title.trim(),
            amount: Math.round(Number(input.amount) * 100) / 100,
            categoryId: input.categoryId,
            date: input.date,
            paymentMethod: input.paymentMethod,
            notes: (input.notes ?? '').trim(),
            familyMemberId: input.familyMemberId || defaultMemberId,
            billNumber: input.billNumber?.trim() || undefined,
            attachmentId: input.attachmentId || undefined,
            recurringRuleId: input.recurringRuleId || undefined,
          },
          { householdId }
        )
      );

    if (created.length === 0) return [];
    await this.db.putMany('expenses', created);
    for (const rec of created) {
      await this.db.enqueueSync({
        entity: 'expenses',
        recordId: rec.id,
        operation: 'upsert',
        payload: rec,
      });
    }
    return created;
  }

  async update(existing: Expense, updates: Partial<CreateExpenseInput>): Promise<Expense> {
    const nextAmount =
      updates.amount !== undefined
        ? Math.round(Number(updates.amount) * 100) / 100
        : existing.amount;
    if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
      throw new Error('Expense amount must be greater than zero.');
    }

    const updated: Expense = withUpdateMeta(existing, {
      ...updates,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      amount: nextAmount,
      notes: updates.notes !== undefined ? updates.notes.trim() : existing.notes,
      householdId: existing.householdId ?? this.getHouseholdId(),
    });

    await this.db.put('expenses', updated);
    await this.db.enqueueSync({
      entity: 'expenses',
      recordId: updated.id,
      operation: 'upsert',
      payload: updated,
    });
    return updated;
  }

  async remove(id: string): Promise<void> {
    await this.db.delete('expenses', id);
    await this.db.enqueueSync({
      entity: 'expenses',
      recordId: id,
      operation: 'delete',
    });
  }

  async saveAttachment(
    attachment: Omit<BillAttachment, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<BillAttachment> {
    const ts = nowISO();
    const record: BillAttachment = {
      ...attachment,
      id: attachment.id || createUuid(),
      uploadedAt: attachment.uploadedAt || ts,
      createdAt: ts,
      updatedAt: ts,
      syncStatus: 'pending',
      householdId: this.getHouseholdId(),
    };
    await this.db.put('bill_attachments', record);
    return record;
  }

  async getAttachment(id: string): Promise<BillAttachment | null> {
    return this.db.getById<BillAttachment>('bill_attachments', id);
  }

  checkPotentialDuplicate(
    expenses: Expense[],
    candidate: {
      title: string;
      amount: number;
      date: string;
      categoryId: string;
      paymentMethod: PaymentMethod;
    },
    excludeId?: string
  ): Expense | undefined {
    return findPotentialDuplicate(expenses, candidate, excludeId);
  }

  checkScannedBillDuplicate(
    expenses: Expense[],
    vendorName: string,
    billNumber: string | undefined,
    billDate: string,
    totalAmount: number
  ): Expense | undefined {
    return findDuplicateScannedBill(expenses, vendorName, billNumber, billDate, totalAmount);
  }
}
