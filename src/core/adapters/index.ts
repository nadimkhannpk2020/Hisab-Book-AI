import { StorageDriver } from '../types/base';
import { IndexedDBRepositoryAdapter } from './indexedDbAdapter';
import { SupabaseRepositoryAdapter } from './supabaseAdapter';
import { DatabaseAdapter } from './types';

let activeAdapter: DatabaseAdapter | null = null;

function readEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return env?.[key]?.trim() ?? '';
  } catch {
    return '';
  }
}

export function getConfiguredStorageDriver(): StorageDriver {
  const configured = readEnv('VITE_STORAGE_DRIVER').toLowerCase();
  const hasSupabase = Boolean(readEnv('VITE_SUPABASE_URL') && readEnv('VITE_SUPABASE_ANON_KEY'));
  if (configured === 'supabase' && hasSupabase) {
    return 'supabase';
  }
  return 'indexeddb';
}

export function getDatabaseAdapter(): DatabaseAdapter {
  if (activeAdapter) return activeAdapter;

  const localAdapter = new IndexedDBRepositoryAdapter();
  const driver = getConfiguredStorageDriver();

  if (driver === 'supabase') {
    activeAdapter = new SupabaseRepositoryAdapter(
      {
        url: readEnv('VITE_SUPABASE_URL'),
        anonKey: readEnv('VITE_SUPABASE_ANON_KEY'),
      },
      localAdapter
    );
  } else {
    activeAdapter = localAdapter;
  }

  return activeAdapter;
}

/**
 * Allows runtime swapping (e.g., after user signs into Supabase Auth in future releases
 * or during unit tests) without modifying any domain module.
 */
export function setDatabaseAdapter(adapter: DatabaseAdapter): void {
  activeAdapter = adapter;
}

export type { DatabaseAdapter } from './types';
export { IndexedDBRepositoryAdapter } from './indexedDbAdapter';
export {
  SupabaseRepositoryAdapter,
  mapRecordToSupabaseRow,
  mapSupabaseRowToRecord,
} from './supabaseAdapter';
