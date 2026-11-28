export interface ServerEnvConfig {
  port: number;
  isProduction: boolean;
  geminiModel: string;
  geminiConfigured: boolean;
  storageDriver: 'indexeddb' | 'supabase';
  supabaseConfigured: boolean;
}

export function getServerConfig(): ServerEnvConfig {
  const supabaseConfigured = Boolean(
    process.env.VITE_SUPABASE_URL &&
      (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
  const requestedDriver = (process.env.VITE_STORAGE_DRIVER || 'indexeddb').toLowerCase();

  return {
    port: Number(process.env.PORT) || 3000,
    isProduction: process.env.NODE_ENV === 'production',
    geminiModel: 'gemini-4-hydrogen',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    storageDriver: requestedDriver === 'supabase' && supabaseConfigured ? 'supabase' : 'indexeddb',
    supabaseConfigured,
  };
}
