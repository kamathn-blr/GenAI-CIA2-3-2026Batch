import { getPublicEnv, getServerEnv } from "@/lib/env";

export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

/**
 * Returns public Supabase configuration if both URL and anon key are configured,
 * or null when credentials are not yet set.
 */
export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const env = getPublicEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return null;
  }
  return {
    url: env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

/**
 * Indicates whether public Supabase credentials are configured.
 */
export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}

/**
 * Returns server-side Supabase service-role configuration if configured.
 * Never call from browser code.
 */
export function getSupabaseServiceConfig(): {
  url: string;
  serviceRoleKey: string;
} | null {
  const publicConfig = getSupabasePublicConfig();
  const serverEnv = getServerEnv();
  if (!publicConfig || !serverEnv.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  return {
    url: publicConfig.url,
    serviceRoleKey: serverEnv.SUPABASE_SERVICE_ROLE_KEY,
  };
}
