import { DEFAULT_FAMILY_MEMBERS } from '../../constants/categories';
import { DatabaseAdapter } from '../../core/adapters/types';
import { ensureEntityMeta, withCreateMeta } from '../../core/utils/id';
import { FamilyMember, FamilyRole } from '../../types/expense';

export interface FamilyPermissions {
  canEditLedger: boolean;
  canManageMembers: boolean;
  canViewAllEntries: boolean;
}

export interface FamilyInviteRequest {
  email: string;
  role: FamilyRole;
  canViewAll: boolean;
}

/**
 * Dedicated Family Accounts & Household RBAC Module.
 * Supports local family member attribution today and exposes clean role-based
 * permission helpers + household invitation contracts for future cloud sync.
 */
export class FamilyModuleService {
  constructor(
    private readonly db: DatabaseAdapter,
    private readonly getHouseholdId: () => string
  ) {}

  async list(): Promise<FamilyMember[]> {
    const rows = await this.db.getAll<FamilyMember>('family_members');
    if (rows.length > 0) return rows;
    const defaults = DEFAULT_FAMILY_MEMBERS.map((m) =>
      ensureEntityMeta(m, this.getHouseholdId())
    );
    await this.db.putMany('family_members', defaults);
    return defaults;
  }

  async addMember(input: Omit<FamilyMember, 'id'>): Promise<FamilyMember> {
    if (!input.name.trim()) throw new Error('Member name is required.');
    const record: FamilyMember = withCreateMeta(
      {
        ...input,
        name: input.name.trim(),
        email: (input.email ?? '').trim(),
      },
      { householdId: this.getHouseholdId() }
    );
    await this.db.put('family_members', record);
    await this.db.enqueueSync({
      entity: 'family_members',
      recordId: record.id,
      operation: 'upsert',
      payload: record,
    });
    return record;
  }

  async removeMember(id: string): Promise<void> {
    if (id === 'fam-self') {
      throw new Error('Primary household owner cannot be removed.');
    }
    await this.db.delete('family_members', id);
    await this.db.enqueueSync({
      entity: 'family_members',
      recordId: id,
      operation: 'delete',
    });
  }

  getPermissions(member: FamilyMember | undefined): FamilyPermissions {
    if (!member) {
      return { canEditLedger: true, canManageMembers: true, canViewAllEntries: true };
    }
    return {
      canEditLedger: member.role === 'Admin' || member.role === 'Member',
      canManageMembers: member.role === 'Admin',
      canViewAllEntries: member.role === 'Admin' || Boolean(member.canViewAll),
    };
  }
}
