import {
  DatabaseMeta,
  EntityTableName,
  SingletonStoreKey,
  StorageDiagnostics,
  SyncQueueItem,
} from '../types/base';
import { createUuid, nowISO } from '../utils/id';
import { DatabaseAdapter } from './types';

export const IDB_DATABASE_NAME = 'hisabbook_ai_offline_db';
export const IDB_DATABASE_VERSION = 3;

const LEGACY_KV_STORE = 'kv_store';
const SINGLETON_STORE = 'singletons';
const SYNC_QUEUE_STORE = 'sync_queue';
const META_STORE = 'meta';

const ENTITY_TABLES: EntityTableName[] = [
  'expenses',
  'incomes',
  'categories',
  'recurring_rules',
  'bill_reminders',
  'family_members',
  'bill_attachments',
];

const LS_TABLE_PREFIX = 'hisabbook_v3_table_';
const LS_SINGLETON_PREFIX = 'hisabbook_v3_singleton_';
const LS_META_KEY = 'hisabbook_v3_meta';
const LS_SYNC_KEY = 'hisabbook_v3_sync_queue';

function lsRead<T>(key: string): T | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function lsWrite<T>(key: string, value: T): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota fallback: IndexedDB holds full capacity
  }
}

/**
 * Structured, indexed, offline-first IndexedDB adapter (Schema v3).
 *
 * Non-destructive upgrade guarantee:
 * - Preserves legacy `kv_store` intact during v2 -> v3 upgrade so the migration
 *   engine can copy every existing user record safely without data loss.
 * - Creates normalized object stores per domain entity with secondary indexes
 *   matching PostgreSQL / Supabase table layout.
 */
export class IndexedDBRepositoryAdapter implements DatabaseAdapter {
  readonly driver = 'indexeddb' as const;
  readonly isCloud = false;

  private dbPromise: Promise<IDBDatabase | null> | null = null;

  isAvailable(): boolean {
    return typeof window !== 'undefined' && ('indexedDB' in window || 'localStorage' in window);
  }

  private openDB(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve) => {
      if (typeof window === 'undefined' || !('indexedDB' in window)) {
        resolve(null);
        return;
      }
      try {
        const request = window.indexedDB.open(IDB_DATABASE_NAME, IDB_DATABASE_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;

          // Keep legacy kv_store intact for non-destructive migration
          if (!db.objectStoreNames.contains(LEGACY_KV_STORE)) {
            db.createObjectStore(LEGACY_KV_STORE);
          }

          // Normalized entity tables with indexes
          if (!db.objectStoreNames.contains('expenses')) {
            const store = db.createObjectStore('expenses', { keyPath: 'id' });
            store.createIndex('by_date', 'date', { unique: false });
            store.createIndex('by_category', 'categoryId', { unique: false });
            store.createIndex('by_member', 'familyMemberId', { unique: false });
            store.createIndex('by_updatedAt', 'updatedAt', { unique: false });
          }

          if (!db.objectStoreNames.contains('incomes')) {
            const store = db.createObjectStore('incomes', { keyPath: 'id' });
            store.createIndex('by_date', 'date', { unique: false });
            store.createIndex('by_category', 'category', { unique: false });
            store.createIndex('by_member', 'familyMemberId', { unique: false });
            store.createIndex('by_updatedAt', 'updatedAt', { unique: false });
          }

          if (!db.objectStoreNames.contains('categories')) {
            const store = db.createObjectStore('categories', { keyPath: 'id' });
            store.createIndex('by_name', 'name', { unique: false });
            store.createIndex('by_updatedAt', 'updatedAt', { unique: false });
          }

          if (!db.objectStoreNames.contains('recurring_rules')) {
            const store = db.createObjectStore('recurring_rules', { keyPath: 'id' });
            store.createIndex('by_nextDueDate', 'nextDueDate', { unique: false });
            store.createIndex('by_active', 'active', { unique: false });
          }

          if (!db.objectStoreNames.contains('bill_reminders')) {
            const store = db.createObjectStore('bill_reminders', { keyPath: 'id' });
            store.createIndex('by_dueDate', 'dueDate', { unique: false });
            store.createIndex('by_paid', 'paid', { unique: false });
          }

          if (!db.objectStoreNames.contains('family_members')) {
            const store = db.createObjectStore('family_members', { keyPath: 'id' });
            store.createIndex('by_role', 'role', { unique: false });
          }

          if (!db.objectStoreNames.contains('bill_attachments')) {
            const store = db.createObjectStore('bill_attachments', { keyPath: 'id' });
            store.createIndex('by_uploadedAt', 'uploadedAt', { unique: false });
          }

          if (!db.objectStoreNames.contains(SINGLETON_STORE)) {
            db.createObjectStore(SINGLETON_STORE, { keyPath: 'key' });
          }

          if (!db.objectStoreNames.contains(SYNC_QUEUE_STORE)) {
            const store = db.createObjectStore(SYNC_QUEUE_STORE, { keyPath: 'id' });
            store.createIndex('by_entity', 'entity', { unique: false });
            store.createIndex('by_createdAt', 'createdAt', { unique: false });
          }

          if (!db.objectStoreNames.contains(META_STORE)) {
            db.createObjectStore(META_STORE, { keyPath: 'key' });
          }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  async getAll<T extends { id: string; deletedAt?: string | null }>(
    table: EntityTableName,
    options?: { includeDeleted?: boolean }
  ): Promise<T[]> {
    const db = await this.openDB();
    let rows: T[] = [];
    if (db) {
      rows = await new Promise<T[]>((resolve) => {
        try {
          const tx = db.transaction(table, 'readonly');
          const req = tx.objectStore(table).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
          req.onerror = () => resolve(lsRead<T[]>(`${LS_TABLE_PREFIX}${table}`) ?? []);
        } catch {
          resolve(lsRead<T[]>(`${LS_TABLE_PREFIX}${table}`) ?? []);
        }
      });
    } else {
      rows = lsRead<T[]>(`${LS_TABLE_PREFIX}${table}`) ?? [];
    }

    if (options?.includeDeleted) return rows;
    return rows.filter((r) => !r.deletedAt);
  }

  async getById<T extends { id: string }>(table: EntityTableName, id: string): Promise<T | null> {
    const db = await this.openDB();
    if (db) {
      return new Promise<T | null>((resolve) => {
        try {
          const tx = db.transaction(table, 'readonly');
          const req = tx.objectStore(table).get(id);
          req.onsuccess = () => resolve((req.result as T) ?? null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
    }
    const all = lsRead<T[]>(`${LS_TABLE_PREFIX}${table}`) ?? [];
    return all.find((item) => item.id === id) ?? null;
  }

  async put<T extends { id: string }>(table: EntityTableName, record: T): Promise<void> {
    const db = await this.openDB();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(table, 'readwrite');
          tx.objectStore(table).put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
    // Mirror lightweight tables (skip binary bill_attachments to avoid localStorage quota issues)
    if (table !== 'bill_attachments') {
      const existing = lsRead<T[]>(`${LS_TABLE_PREFIX}${table}`) ?? [];
      const idx = existing.findIndex((r) => r.id === record.id);
      if (idx >= 0) existing[idx] = record;
      else existing.unshift(record);
      lsWrite(`${LS_TABLE_PREFIX}${table}`, existing);
    }
  }

  async putMany<T extends { id: string }>(table: EntityTableName, records: T[]): Promise<void> {
    if (records.length === 0) return;
    const db = await this.openDB();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(table, 'readwrite');
          const store = tx.objectStore(table);
          for (const rec of records) {
            store.put(rec);
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
    if (table !== 'bill_attachments') {
      const existing = lsRead<T[]>(`${LS_TABLE_PREFIX}${table}`) ?? [];
      const byId = new Map(existing.map((r) => [r.id, r]));
      for (const rec of records) byId.set(rec.id, rec);
      lsWrite(`${LS_TABLE_PREFIX}${table}`, Array.from(byId.values()));
    }
  }

  async delete(table: EntityTableName, id: string): Promise<void> {
    const db = await this.openDB();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(table, 'readwrite');
          tx.objectStore(table).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
    if (table !== 'bill_attachments') {
      const existing = lsRead<{ id: string }[]>(`${LS_TABLE_PREFIX}${table}`) ?? [];
      lsWrite(
        `${LS_TABLE_PREFIX}${table}`,
        existing.filter((r) => r.id !== id)
      );
    }
  }

  async replaceTable<T extends { id: string }>(table: EntityTableName, records: T[]): Promise<void> {
    const db = await this.openDB();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(table, 'readwrite');
          const store = tx.objectStore(table);
          store.clear();
          for (const rec of records) {
            store.put(rec);
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
    if (table !== 'bill_attachments') {
      lsWrite(`${LS_TABLE_PREFIX}${table}`, records);
    }
  }

  async getSingleton<T>(key: SingletonStoreKey): Promise<T | null> {
    const db = await this.openDB();
    if (db) {
      const fromDb = await new Promise<T | null>((resolve) => {
        try {
          const tx = db.transaction(SINGLETON_STORE, 'readonly');
          const req = tx.objectStore(SINGLETON_STORE).get(key);
          req.onsuccess = () => {
            const row = req.result as { key: string; value: T } | undefined;
            resolve(row ? row.value : null);
          };
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      if (fromDb !== null) return fromDb;
    }
    return lsRead<T>(`${LS_SINGLETON_PREFIX}${key}`);
  }

  async setSingleton<T>(key: SingletonStoreKey, value: T): Promise<void> {
    lsWrite(`${LS_SINGLETON_PREFIX}${key}`, value);
    const db = await this.openDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(SINGLETON_STORE, 'readwrite');
        tx.objectStore(SINGLETON_STORE).put({ key, value, updatedAt: nowISO() });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async getMeta(): Promise<DatabaseMeta | null> {
    const db = await this.openDB();
    if (db) {
      const fromDb = await new Promise<DatabaseMeta | null>((resolve) => {
        try {
          const tx = db.transaction(META_STORE, 'readonly');
          const req = tx.objectStore(META_STORE).get('database_meta');
          req.onsuccess = () => {
            const row = req.result as { key: string; value: DatabaseMeta } | undefined;
            resolve(row ? row.value : null);
          };
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      if (fromDb) return fromDb;
    }
    return lsRead<DatabaseMeta>(LS_META_KEY);
  }

  async setMeta(meta: DatabaseMeta): Promise<void> {
    lsWrite(LS_META_KEY, meta);
    const db = await this.openDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(META_STORE, 'readwrite');
        tx.objectStore(META_STORE).put({ key: 'database_meta', value: meta });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async enqueueSync(item: Omit<SyncQueueItem, 'id' | 'createdAt' | 'attempts'>): Promise<void> {
    const entry: SyncQueueItem = {
      ...item,
      id: createUuid(),
      createdAt: nowISO(),
      attempts: 0,
    };
    const db = await this.openDB();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(SYNC_QUEUE_STORE, 'readwrite');
          tx.objectStore(SYNC_QUEUE_STORE).put(entry);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
      return;
    }
    const q = lsRead<SyncQueueItem[]>(LS_SYNC_KEY) ?? [];
    q.push(entry);
    lsWrite(LS_SYNC_KEY, q.slice(-500));
  }

  async getSyncQueue(): Promise<SyncQueueItem[]> {
    const db = await this.openDB();
    if (db) {
      return new Promise<SyncQueueItem[]>((resolve) => {
        try {
          const tx = db.transaction(SYNC_QUEUE_STORE, 'readonly');
          const req = tx.objectStore(SYNC_QUEUE_STORE).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as SyncQueueItem[]) : []);
          req.onerror = () => resolve([]);
        } catch {
          resolve([]);
        }
      });
    }
    return lsRead<SyncQueueItem[]>(LS_SYNC_KEY) ?? [];
  }

  async clearSyncQueue(): Promise<void> {
    lsWrite(LS_SYNC_KEY, []);
    const db = await this.openDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(SYNC_QUEUE_STORE, 'readwrite');
        tx.objectStore(SYNC_QUEUE_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async readLegacyKey<T>(key: string): Promise<T | null> {
    const db = await this.openDB();
    if (db && db.objectStoreNames.contains(LEGACY_KV_STORE)) {
      const fromKv = await new Promise<T | null>((resolve) => {
        try {
          const tx = db.transaction(LEGACY_KV_STORE, 'readonly');
          const req = tx.objectStore(LEGACY_KV_STORE).get(key);
          req.onsuccess = () => resolve((req.result as T) ?? null);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      if (fromKv !== null) return fromKv;
    }
    return lsRead<T>(key);
  }

  async getDiagnostics(): Promise<StorageDiagnostics> {
    const [meta, queue, ...counts] = await Promise.all([
      this.getMeta(),
      this.getSyncQueue(),
      ...ENTITY_TABLES.map(async (t) => (await this.getAll(t)).length),
    ]);

    const recordCounts = ENTITY_TABLES.reduce(
      (acc, table, idx) => {
        acc[table] = counts[idx] ?? 0;
        return acc;
      },
      {} as Record<EntityTableName, number>
    );

    const supabaseConfigured = Boolean(
      typeof import.meta !== 'undefined' &&
        (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SUPABASE_URL &&
        (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SUPABASE_ANON_KEY
    );

    const lastMigration =
      meta?.migrationHistory && meta.migrationHistory.length > 0
        ? meta.migrationHistory[meta.migrationHistory.length - 1].appliedAt
        : null;

    return {
      driver: this.driver,
      schemaVersion: meta?.schemaVersion ?? IDB_DATABASE_VERSION,
      supabaseConfigured,
      pendingSyncCount: queue.length,
      migrationCount: meta?.migrationHistory?.length ?? 0,
      lastMigratedAt: lastMigration,
      recordCounts,
    };
  }
}
