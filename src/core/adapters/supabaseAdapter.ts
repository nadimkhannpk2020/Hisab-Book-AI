import {
  DatabaseMeta,
  EntityTableName,
  SingletonStoreKey,
  StorageDiagnostics,
  SyncQueueItem,
} from '../types/base';
import { IndexedDBRepositoryAdapter } from './indexedDbAdapter';
import { DatabaseAdapter } from './types';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  accessTokenProvider?: () => string | null;
}

/**
 * Bidirectional camelCase <-> snake_case row conversion so local TypeScript models
 * align 1-to-1 with PostgreSQL columns defined in `supabase/schema.sql`.
 */
function toSnakeKey(key: string): string {
  return key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);
}

function toCamelKey(key: string): string {
  return key.replace(/_([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

export function mapRecordToSupabaseRow<T extends Record<string, unknown>>(
  record: T
): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    if (k === 'syncStatus') continue; // Client-only sync flag
    row[toSnakeKey(k)] = v;
  }
  return row;
}

export function mapSupabaseRowToRecord<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    out[toCamelKey(k)] = v;
  }
  out.syncStatus = 'synced';
  return out as T;
}

/**
 * Cloud-ready Supabase PostgREST Repository Adapter.
 *
 * Uses local IndexedDB as an offline-first cache + outbox queue and mirrors reads/writes
 * to Supabase REST endpoints (`/rest/v1/<table>`) whenever `VITE_SUPABASE_URL` and
 * `VITE_SUPABASE_ANON_KEY` are configured and the client is online.
 */
export class SupabaseRepositoryAdapter implements DatabaseAdapter {
  readonly driver = 'supabase' as const;
  readonly isCloud = true;

  private readonly config: SupabaseConfig;
  private readonly localCache: IndexedDBRepositoryAdapter;

  constructor(config: SupabaseConfig, localCache?: IndexedDBRepositoryAdapter) {
    this.config = {
      ...config,
      url: config.url.replace(/\/+$/, ''),
    };
    this.localCache = localCache ?? new IndexedDBRepositoryAdapter();
  }

  isAvailable(): boolean {
    return Boolean(this.config.url && this.config.anonKey);
  }

  private isOnline(): boolean {
    return typeof navigator === 'undefined' ? true : navigator.onLine;
  }

  private buildHeaders(prefer?: string): Record<string, string> {
    const token = this.config.accessTokenProvider?.() || this.config.anonKey;
    const headers: Record<string, string> = {
      apikey: this.config.anonKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
    if (prefer) headers.Prefer = prefer;
    return headers;
  }

  async getAll<T extends { id: string; deletedAt?: string | null }>(
    table: EntityTableName,
    options?: { includeDeleted?: boolean }
  ): Promise<T[]> {
    if (!this.isAvailable() || !this.isOnline()) {
      return this.localCache.getAll<T>(table, options);
    }

    try {
      const filter = options?.includeDeleted ? '' : '&deleted_at=is.null';
      const res = await fetch(`${this.config.url}/rest/v1/${table}?select=*${filter}`, {
        headers: this.buildHeaders(),
      });
      if (!res.ok) throw new Error(`Supabase GET ${table} failed (${res.status})`);
      const rows = (await res.json()) as Record<string, unknown>[];
      const mapped = rows.map((r) => mapSupabaseRowToRecord<T>(r));
      await this.localCache.replaceTable(table, mapped);
      return mapped;
    } catch {
      return this.localCache.getAll<T>(table, options);
    }
  }

  async getById<T extends { id: string }>(table: EntityTableName, id: string): Promise<T | null> {
    if (!this.isAvailable() || !this.isOnline()) {
      return this.localCache.getById<T>(table, id);
    }
    try {
      const res = await fetch(
        `${this.config.url}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}&select=*`,
        { headers: this.buildHeaders() }
      );
      if (!res.ok) throw new Error(`Supabase GET ${table}/${id} failed`);
      const rows = (await res.json()) as Record<string, unknown>[];
      return rows[0] ? mapSupabaseRowToRecord<T>(rows[0]) : null;
    } catch {
      return this.localCache.getById<T>(table, id);
    }
  }

  async put<T extends { id: string }>(table: EntityTableName, record: T): Promise<void> {
    await this.localCache.put(table, record);
    if (!this.isAvailable() || !this.isOnline()) {
      await this.localCache.enqueueSync({
        entity: table,
        recordId: record.id,
        operation: 'upsert',
        payload: record,
      });
      return;
    }
    try {
      const row = mapRecordToSupabaseRow(record as unknown as Record<string, unknown>);
      const res = await fetch(`${this.config.url}/rest/v1/${table}`, {
        method: 'POST',
        headers: this.buildHeaders('resolution=merge-duplicates,return=minimal'),
        body: JSON.stringify(row),
      });
      if (!res.ok) throw new Error(`Supabase UPSERT ${table} failed (${res.status})`);
    } catch {
      await this.localCache.enqueueSync({
        entity: table,
        recordId: record.id,
        operation: 'upsert',
        payload: record,
      });
    }
  }

  async putMany<T extends { id: string }>(table: EntityTableName, records: T[]): Promise<void> {
    if (records.length === 0) return;
    await this.localCache.putMany(table, records);
    if (!this.isAvailable() || !this.isOnline()) {
      for (const rec of records) {
        await this.localCache.enqueueSync({
          entity: table,
          recordId: rec.id,
          operation: 'upsert',
          payload: rec,
        });
      }
      return;
    }
    try {
      const rows = records.map((r) =>
        mapRecordToSupabaseRow(r as unknown as Record<string, unknown>)
      );
      const res = await fetch(`${this.config.url}/rest/v1/${table}`, {
        method: 'POST',
        headers: this.buildHeaders('resolution=merge-duplicates,return=minimal'),
        body: JSON.stringify(rows),
      });
      if (!res.ok) throw new Error(`Supabase bulk UPSERT ${table} failed`);
    } catch {
      for (const rec of records) {
        await this.localCache.enqueueSync({
          entity: table,
          recordId: rec.id,
          operation: 'upsert',
          payload: rec,
        });
      }
    }
  }

  async delete(table: EntityTableName, id: string): Promise<void> {
    await this.localCache.delete(table, id);
    if (!this.isAvailable() || !this.isOnline()) {
      await this.localCache.enqueueSync({
        entity: table,
        recordId: id,
        operation: 'delete',
      });
      return;
    }
    try {
      const res = await fetch(
        `${this.config.url}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`,
        {
          method: 'DELETE',
          headers: this.buildHeaders(),
        }
      );
      if (!res.ok) throw new Error(`Supabase DELETE ${table}/${id} failed`);
    } catch {
      await this.localCache.enqueueSync({
        entity: table,
        recordId: id,
        operation: 'delete',
      });
    }
  }

  async replaceTable<T extends { id: string }>(table: EntityTableName, records: T[]): Promise<void> {
    await this.localCache.replaceTable(table, records);
    if (records.length > 0 && this.isAvailable() && this.isOnline()) {
      await this.putMany(table, records);
    }
  }

  async getSingleton<T>(key: SingletonStoreKey): Promise<T | null> {
    return this.localCache.getSingleton<T>(key);
  }

  async setSingleton<T>(key: SingletonStoreKey, value: T): Promise<void> {
    await this.localCache.setSingleton(key, value);
    await this.localCache.enqueueSync({
      entity: key,
      recordId: key,
      operation: 'upsert',
      payload: value,
    });
  }

  getMeta(): Promise<DatabaseMeta | null> {
    return this.localCache.getMeta();
  }

  setMeta(meta: DatabaseMeta): Promise<void> {
    return this.localCache.setMeta(meta);
  }

  enqueueSync(item: Omit<SyncQueueItem, 'id' | 'createdAt' | 'attempts'>): Promise<void> {
    return this.localCache.enqueueSync(item);
  }

  getSyncQueue(): Promise<SyncQueueItem[]> {
    return this.localCache.getSyncQueue();
  }

  clearSyncQueue(): Promise<void> {
    return this.localCache.clearSyncQueue();
  }

  readLegacyKey<T>(key: string): Promise<T | null> {
    return this.localCache.readLegacyKey<T>(key);
  }

  async getDiagnostics(): Promise<StorageDiagnostics> {
    const base = await this.localCache.getDiagnostics();
    return {
      ...base,
      driver: 'supabase',
      supabaseConfigured: this.isAvailable(),
    };
  }
}
