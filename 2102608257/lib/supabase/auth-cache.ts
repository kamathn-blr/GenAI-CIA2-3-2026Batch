import crypto from "node:crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type GetClaimsOptions = NonNullable<
  Parameters<SupabaseClient<Database>["auth"]["getClaims"]>[1]
>;
type CachedJwk = NonNullable<GetClaimsOptions["keys"]>[number];

interface CachedTokenEntry {
  user: User;
  expiresAtMs: number;
}

interface JwksCacheEntry {
  url: string;
  keys: CachedJwk[];
  fetchedAtMs: number;
}

const VERIFIED_TOKEN_TTL_MS = 30_000; // 30s bounded short-lived verification cache
const JWKS_CACHE_TTL_MS = 10 * 60_000; // 10m public signing key cache
const MAX_CACHED_TOKENS = 200;

const globalState = globalThis as typeof globalThis & {
  __wattwiseTokenCache?: Map<string, CachedTokenEntry>;
  __wattwiseJwksCache?: JwksCacheEntry | null;
};

function getTokenCache(): Map<string, CachedTokenEntry> {
  if (!globalState.__wattwiseTokenCache) {
    globalState.__wattwiseTokenCache = new Map();
  }
  return globalState.__wattwiseTokenCache;
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function buildUserFromClaims(claims: Record<string, unknown>): User | null {
  if (typeof claims.sub !== "string" || !claims.sub) {
    return null;
  }
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : undefined,
    user_metadata:
      claims.user_metadata && typeof claims.user_metadata === "object"
        ? (claims.user_metadata as Record<string, unknown>)
        : {},
    app_metadata:
      claims.app_metadata && typeof claims.app_metadata === "object"
        ? (claims.app_metadata as Record<string, unknown>)
        : {},
    aud: typeof claims.aud === "string" ? claims.aud : "authenticated",
    created_at: "",
  } as User;
}

async function getSharedJwks(
  supabaseUrl: string,
): Promise<CachedJwk[] | undefined> {
  const cached = globalState.__wattwiseJwksCache;
  const now = Date.now();
  if (
    cached &&
    cached.url === supabaseUrl &&
    now - cached.fetchedAtMs < JWKS_CACHE_TTL_MS
  ) {
    return cached.keys.length > 0 ? cached.keys : undefined;
  }

  try {
    const cleanBase = supabaseUrl.replace(/\/+$/, "");
    const res = await fetch(`${cleanBase}/auth/v1/.well-known/jwks.json`, {
      cache: "no-store",
    });
    if (!res.ok) {
      return undefined;
    }
    const json = (await res.json()) as {
      keys?: CachedJwk[];
    };
    const keys = Array.isArray(json.keys) ? json.keys : [];
    globalState.__wattwiseJwksCache = {
      url: supabaseUrl,
      keys,
      fetchedAtMs: now,
    };
    return keys.length > 0 ? keys : undefined;
  } catch {
    return undefined;
  }
}

export function invalidateCachedUserSessions(userId: string): void {
  const cache = getTokenCache();
  for (const [key, entry] of cache.entries()) {
    if (entry.user.id === userId) {
      cache.delete(key);
    }
  }
}

export function clearAuthCacheForTests(): void {
  getTokenCache().clear();
  globalState.__wattwiseJwksCache = null;
}

/**
 * Verifies the active Supabase session rapidly across per-request server clients:
 * - Caches asymmetric JWKS keys process-wide so `getClaims()` never re-fetches JWKS every request.
 * - Caches verified session JWT hashes for up to 30s (strictly bounded below JWT `exp`)
 *   so symmetric HS256 projects also avoid redundant `/auth/v1/user` HTTP round-trips.
 * - Falls back seamlessly to `supabase.auth.getUser()` when mocked or when `getSession` is absent.
 */
export async function resolveVerifiedSupabaseUser(
  supabase: SupabaseClient<Database>,
  supabaseUrl?: string,
): Promise<User | null> {
  const authApi = supabase.auth as unknown as {
    getSession?: typeof supabase.auth.getSession;
    getClaims?: typeof supabase.auth.getClaims;
    getUser: typeof supabase.auth.getUser;
  };

  if (typeof authApi.getSession === "function") {
    const { data: sessionData, error: sessionError } =
      await authApi.getSession();
    const token = sessionData?.session?.access_token;

    if (sessionError || !token) {
      return null;
    }

    const tokenKey = hashToken(token);
    const cache = getTokenCache();
    const nowMs = Date.now();
    const hit = cache.get(tokenKey);

    if (hit && hit.expiresAtMs > nowMs) {
      return hit.user;
    }

    let verifiedUser: User | null = null;
    let jwtExpMs = nowMs + VERIFIED_TOKEN_TTL_MS;

    if (typeof authApi.getClaims === "function") {
      const jwksKeys = supabaseUrl
        ? await getSharedJwks(supabaseUrl)
        : undefined;
      const { data: claimsData, error: claimsError } = await authApi.getClaims(
        token,
        jwksKeys ? { jwks: { keys: jwksKeys } } : undefined,
      );

      if (!claimsError && claimsData?.claims) {
        const claimsObj = claimsData.claims as unknown as Record<string, unknown>;
        verifiedUser = buildUserFromClaims(claimsObj);
        if (typeof claimsObj.exp === "number" && claimsObj.exp > 0) {
          jwtExpMs = claimsObj.exp * 1000;
        }
      }
    } else {
      const {
        data: { user },
        error: userError,
      } = await authApi.getUser(token);
      if (!userError && user) {
        verifiedUser = user;
      }
    }

    if (!verifiedUser) {
      cache.delete(tokenKey);
      return null;
    }

    const boundedExpiry = Math.min(nowMs + VERIFIED_TOKEN_TTL_MS, jwtExpMs - 5_000);
    if (boundedExpiry > nowMs) {
      if (cache.size >= MAX_CACHED_TOKENS) {
        const firstKey = cache.keys().next().value;
        if (firstKey) cache.delete(firstKey);
      }
      cache.set(tokenKey, {
        user: verifiedUser,
        expiresAtMs: boundedExpiry,
      });
    }

    return verifiedUser;
  }

  // Fallback for minimal mock objects in tests
  if (typeof authApi.getClaims === "function") {
    const { data, error } = await authApi.getClaims();
    if (!error && data?.claims) {
      return buildUserFromClaims(
        data.claims as unknown as Record<string, unknown>,
      );
    }
  }

  const {
    data: { user },
    error,
  } = await authApi.getUser();

  if (error || !user) {
    return null;
  }
  return user;
}
