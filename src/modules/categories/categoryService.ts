import { DEFAULT_CATEGORIES } from '../../constants/categories';
import { DatabaseAdapter } from '../../core/adapters/types';
import { ensureEntityMeta, withCreateMeta, withUpdateMeta } from '../../core/utils/id';
import { Category, Expense } from '../../types/expense';

export interface CategoryInput {
  name: string;
  icon: string;
  color: string;
  monthlyBudget: number;
}

export class CategoryModuleService {
  constructor(
    private readonly db: DatabaseAdapter,
    private readonly getHouseholdId: () => string
  ) {}

  async list(): Promise<Category[]> {
    const rows = await this.db.getAll<Category>('categories');
    if (rows.length > 0) return rows;
    const defaults = DEFAULT_CATEGORIES.map((c) => ensureEntityMeta(c, this.getHouseholdId()));
    await this.db.putMany('categories', defaults);
    return defaults;
  }

  async create(input: CategoryInput): Promise<Category> {
    if (!input.name.trim()) throw new Error('Category name is required.');
    const record: Category = withCreateMeta(
      {
        name: input.name.trim(),
        icon: input.icon || 'Package',
        color: input.color || '#0F766E',
        monthlyBudget: Math.max(0, Number(input.monthlyBudget) || 0),
        isDefault: false,
      },
      { householdId: this.getHouseholdId() }
    );
    await this.db.put('categories', record);
    await this.db.enqueueSync({
      entity: 'categories',
      recordId: record.id,
      operation: 'upsert',
      payload: record,
    });
    return record;
  }

  async update(existing: Category, updates: CategoryInput): Promise<Category> {
    if (!updates.name.trim()) throw new Error('Category name is required.');
    const updated: Category = withUpdateMeta(existing, {
      name: updates.name.trim(),
      icon: updates.icon || existing.icon,
      color: updates.color || existing.color,
      monthlyBudget: Math.max(0, Number(updates.monthlyBudget) || 0),
      householdId: existing.householdId ?? this.getHouseholdId(),
    });
    await this.db.put('categories', updated);
    await this.db.enqueueSync({
      entity: 'categories',
      recordId: updated.id,
      operation: 'upsert',
      payload: updated,
    });
    return updated;
  }

  canDelete(categoryId: string, expenses: Expense[], totalCategoryCount: number): {
    allowed: boolean;
    reason?: string;
  } {
    if (totalCategoryCount <= 1) {
      return { allowed: false, reason: 'At least one category must remain.' };
    }
    if (expenses.some((e) => e.categoryId === categoryId)) {
      return {
        allowed: false,
        reason: 'Cannot delete a category that has existing transactions.',
      };
    }
    return { allowed: true };
  }

  async remove(id: string): Promise<void> {
    await this.db.delete('categories', id);
    await this.db.enqueueSync({
      entity: 'categories',
      recordId: id,
      operation: 'delete',
    });
  }
}
