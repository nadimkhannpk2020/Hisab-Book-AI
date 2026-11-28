export type StorageDriver = 'indexeddb' | 'supabase';

export type SyncStatus = 'local' | 'pending' | 'synced';

export type EntityTableName =
  | 'expenses'
  | 'incomes'
  | 'categories'
  | 'recurring_rules'
  | 'bill_reminders'
  | 'family_members'
  | 'bill_attachments';

export type SingletonStoreKey = 'budgets' | 'settings';

/**
 * Shared structured metadata attached to every persisted entity.
 * Ensures unique IDs, audit timestamps, soft-delete tombstones, and
 * multi-tenant readiness for future Supabase cloud sync.
 */
export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  syncStatus?: SyncStatus;
  userId?: string | null;
  householdId?: string | null;
}

export interface SyncQueueItem {
  id: string;
  entity: EntityTableName | SingletonStoreKey;
  recordId: string;
  operation: 'upsert' | 'delete';
  payload?: unknown;
  createdAt: string;
  attempts: number;
}

export interface MigrationRecord {
  fromVersion: number;
  toVersion: number;
  appliedAt: string;
  migratedCounts: Record<string, number>;
  notes: string;
}

export interface DatabaseMeta {
  schemaVersion: number;
  initializedAt: string;
  lastUpdatedAt: string;
  storageDriver: StorageDriver;
  householdId: string;
  migrationHistory: MigrationRecord[];
}

export interface StorageDiagnostics {
  driver: StorageDriver;
  schemaVersion: number;
  supabaseConfigured: boolean;
  pendingSyncCount: number;
  migrationCount: number;
  lastMigratedAt: string | null;
  recordCounts: Record<EntityTableName, number>;
}
