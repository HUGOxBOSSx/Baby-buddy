export interface OfflineEnvConfig {
  readonly mode: 'offline_local';
  readonly supabaseUrl: string | null;
  readonly supabaseAnonKeyConfigured: boolean;
  readonly geminiApiKeyConfigured: boolean;
  readonly vercelEnv: 'local';
  readonly hasLiveCredentials: false;
}

export function loadOfflineEnvConfig(
  envSource: Record<string, string | undefined> = typeof process !==
    'undefined' && process.env
    ? process.env
    : {},
): OfflineEnvConfig {
  const rawSupabaseUrl =
    envSource.NEXT_PUBLIC_SUPABASE_URL ??
    envSource.EXPO_PUBLIC_SUPABASE_URL ??
    '';
  const trimmedUrl = rawSupabaseUrl.trim();

  const rawAnonKey =
    envSource.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    envSource.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
    '';

  const rawGeminiKey = envSource.GEMINI_API_KEY ?? '';

  return {
    mode: 'offline_local',
    supabaseUrl: trimmedUrl.length > 0 ? trimmedUrl : null,
    supabaseAnonKeyConfigured: rawAnonKey.trim().length > 0,
    geminiApiKeyConfigured: rawGeminiKey.trim().length > 0,
    vercelEnv: 'local',
    hasLiveCredentials: false,
  };
}

export interface SupabaseSyncConfig {
  readonly enabled: boolean;
  readonly url: string | null;
  readonly anonKey: string | null;
}

export function loadSupabaseSyncConfig(
  envSource: Record<string, string | undefined> = typeof process !==
    'undefined' && process.env
    ? process.env
    : {},
): SupabaseSyncConfig {
  if (envSource.NEXT_PUBLIC_APP_MODE === 'offline') {
    return { enabled: false, url: null, anonKey: null };
  }
  const rawUrl = (
    envSource.NEXT_PUBLIC_SUPABASE_URL ??
    envSource.EXPO_PUBLIC_SUPABASE_URL ??
    ''
  )
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/rest\/v1$/i, '');
  const rawKey = (
    envSource.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    envSource.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
    ''
  ).trim();

  if (rawUrl.length === 0 || rawKey.length === 0) {
    return { enabled: false, url: null, anonKey: null };
  }

  return {
    enabled: true,
    url: rawUrl,
    anonKey: rawKey,
  };
}
