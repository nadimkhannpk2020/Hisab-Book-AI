import { SyncStatus } from '../types/base';

/**
 * Generates an RFC-4122 v4 UUID suitable as a primary key in both
 * local IndexedDB tables and PostgreSQL / Supabase `uuid` columns.
 */
export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback RFC-4122 v4 generator
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function withCreateMeta<T extends object>(
  record: T,
  options?: {
    id?: string;
    householdId?: string | null;
    userId?: string | null;
    syncStatus?: SyncStatus;
  }
): T & {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: null;
  syncStatus: SyncStatus;
  householdId: string | null;
  userId: string | null;
} {
  const ts = nowISO();
  return {
    ...record,
    id: options?.id ?? createUuid(),
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
    syncStatus: options?.syncStatus ?? 'pending',
    householdId: options?.householdId ?? null,
    userId: options?.userId ?? null,
  };
}

export function withUpdateMeta<T extends { createdAt?: string; syncStatus?: SyncStatus }>(
  existing: T,
  updates: Partial<T>
): T & { createdAt: string; updatedAt: string; syncStatus: SyncStatus } {
  const ts = nowISO();
  return {
    ...existing,
    ...updates,
    createdAt: existing.createdAt || ts,
    updatedAt: ts,
    syncStatus: 'pending',
  };
}

export function ensureEntityMeta<
  T extends {
    id: string;
    createdAt?: string;
    updatedAt?: string;
    deletedAt?: string | null;
    syncStatus?: SyncStatus;
    householdId?: string | null;
    userId?: string | null;
  },
>(item: T, householdId: string): T & { createdAt: string; updatedAt: string; syncStatus: SyncStatus } {
  const ts = nowISO();
  return {
    ...item,
    id: item.id || createUuid(),
    createdAt: item.createdAt || ts,
    updatedAt: item.updatedAt || item.createdAt || ts,
    deletedAt: item.deletedAt ?? null,
    syncStatus: item.syncStatus ?? 'local',
    householdId: item.householdId ?? householdId,
    userId: item.userId ?? null,
  };
}
