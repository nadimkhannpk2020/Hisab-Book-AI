import {
  DatabaseMeta,
  EntityTableName,
  SingletonStoreKey,
  StorageDiagnostics,
  StorageDriver,
  SyncQueueItem,
} from '../types/base';

/**
 * Pluggable persistence contract implemented by IndexedDBRepositoryAdapter (offline-first)
 * and SupabaseRepositoryAdapter (cloud PostgreSQL/PostgREST).
 * All domain modules depend strictly on this interface — never on a concrete storage backend.
 */
export interface DatabaseAdapter {
  readonly driver: StorageDriver;
  readonly isCloud: boolean;

  isAvailable(): boolean;

  // Entity table CRUD
  getAll<T extends { id: string; deletedAt?: string | null }>(
    table: EntityTableName,
    options?: { includeDeleted?: boolean }
  ): Promise<T[]>;
  getById<T extends { id: string }>(table: EntityTableName, id: string): Promise<T | null>;
  put<T extends { id: string }>(table: EntityTableName, record: T): Promise<void>;
  putMany<T extends { id: string }>(table: EntityTableName, records: T[]): Promise<void>;
  delete(table: EntityTableName, id: string): Promise<void>;
  replaceTable<T extends { id: string }>(table: EntityTableName, records: T[]): Promise<void>;

  // Singleton document stores (budgets, settings)
  getSingleton<T>(key: SingletonStoreKey): Promise<T | null>;
  setSingleton<T>(key: SingletonStoreKey, value: T): Promise<void>;

  // Metadata & migration ledger
  getMeta(): Promise<DatabaseMeta | null>;
  setMeta(meta: DatabaseMeta): Promise<void>;

  // Cloud sync outbox queue
  enqueueSync(item: Omit<SyncQueueItem, 'id' | 'createdAt' | 'attempts'>): Promise<void>;
  getSyncQueue(): Promise<SyncQueueItem[]>;
  clearSyncQueue(): Promise<void>;

  // Legacy v1/v2 reader for non-destructive migration
  readLegacyKey<T>(key: string): Promise<T | null>;

  // Diagnostics
  getDiagnostics(): Promise<StorageDiagnostics>;
}
