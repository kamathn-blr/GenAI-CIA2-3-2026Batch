import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import {
  getSupabasePublicConfig,
  getSupabaseServiceConfig,
} from "@/lib/supabase/config";

/**
 * Creates a request-scoped Supabase server client authenticated via Clerk's session JWT
 * (Supabase Third-Party Auth) or falls back to cookie-scoped SSR client.
 */
export async function createServerSupabaseClient(
  clerkAccessToken?: string | null,
): Promise<SupabaseClient<Database>> {
  const config = getSupabasePublicConfig();
  if (!config) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.",
    );
  }

  if (clerkAccessToken) {
    return createClient<Database>(config.url, config.anonKey, {
      accessToken: async () => clerkAccessToken,
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component where mutating cookies is disallowed.
        }
      },
    },
  });
}

/**
 * Creates a privileged service-role Supabase client for strictly server-side tasks.
 * Never expose to client bundles or bypass user ownership checks in standard flows.
 */
export function createServiceRoleSupabaseClient(): SupabaseClient<Database> {
  if (typeof window !== "undefined") {
    throw new Error("Service-role client must never be created in the browser.");
  }

  const config = getSupabaseServiceConfig();
  if (!config) {
    throw new Error(
      "Supabase service-role configuration is missing. Set SUPABASE_SERVICE_ROLE_KEY in .env.local.",
    );
  }

  return createClient<Database>(config.url, config.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
