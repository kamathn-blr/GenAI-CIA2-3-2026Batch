import { cache } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { apiErrorResponse } from "@/lib/api/error";
import * as clerkConfig from "@/lib/auth/clerk-config";
import { isClerkConfigured } from "@/lib/auth/clerk-config";
import { registerVerifiedClientUser } from "@/lib/cache/reference-cache";
import {
  ApiKeyConfigError,
  verifyBearerApiKey,
} from "@/lib/security/api-key-service";
import {
  getSupabasePublicConfig,
  getSupabaseServiceConfig,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import {
  createServerSupabaseClient,
  createServiceRoleSupabaseClient,
} from "@/lib/supabase/server";
import type { ApiKeyScope } from "@/lib/validation/api-keys";
import type { Database } from "@/types/database";

export interface AuthSessionResult {
  configured: boolean;
  user: User | null;
  supabase: SupabaseClient<Database> | null;
}

export interface ApiAuthOptions {
  allowApiKey?: boolean;
  requiredScope?: ApiKeyScope;
  lightweight?: boolean;
}

export type AuthenticatedApiContext =
  | {
      ok: true;
      authMethod: "session" | "api_key";
      user: User;
      supabase: SupabaseClient<Database>;
      apiKeyId?: string;
      scopes?: string[];
    }
  | { ok: false; response: NextResponse };

const FORBIDDEN_QUERY_TOKEN_PARAMS = [
  "api_key",
  "apiKey",
  "access_token",
  "token",
] as const;

const CLERK_USER_CACHE_TTL_MS = 60_000;
const MAX_CLERK_USER_CACHE_ENTRIES = 500;

interface CachedClerkUserInfo {
  email?: string;
  displayName?: string;
  expiresAt: number;
}

const clerkUserCache = new Map<string, CachedClerkUserInfo>();

function readCachedClerkUser(userId: string): CachedClerkUserInfo | null {
  const entry = clerkUserCache.get(userId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    clerkUserCache.delete(userId);
    return null;
  }
  return entry;
}

function writeCachedClerkUser(
  userId: string,
  info: { email?: string; displayName?: string },
) {
  if (clerkUserCache.size >= MAX_CLERK_USER_CACHE_ENTRIES) {
    const oldestKey = clerkUserCache.keys().next().value;
    if (oldestKey !== undefined) {
      clerkUserCache.delete(oldestKey);
    }
  }
  clerkUserCache.set(userId, {
    ...info,
    expiresAt: Date.now() + CLERK_USER_CACHE_TTL_MS,
  });
}

function extractClaimString(
  claims: Record<string, unknown> | null | undefined,
  keys: readonly string[],
): string | undefined {
  if (!claims) return undefined;
  for (const key of keys) {
    const val = claims[key];
    if (typeof val === "string" && val.trim()) {
      return val.trim();
    }
  }
  return undefined;
}

export interface FastAuthSummary {
  configured: boolean;
  userId: string | null;
  email: string | null;
}

/**
 * Lightweight local JWT session check for public/auth routes (/, /login, /signup).
 * Avoids external Clerk REST API or Supabase client round-trips so navigation stays instant.
 */
export const getFastAuthSummary = cache(async (): Promise<FastAuthSummary> => {
  if (!isClerkConfigured() || !isSupabaseConfigured()) {
    return { configured: false, userId: null, email: null };
  }

  try {
    const clerkAuth = await auth();
    if (!clerkAuth.userId) {
      return { configured: true, userId: null, email: null };
    }

    const claims = clerkAuth.sessionClaims as
      | Record<string, unknown>
      | undefined;
    const claimEmail = extractClaimString(claims, ["email", "primary_email"]);
    const cached = readCachedClerkUser(clerkAuth.userId);

    return {
      configured: true,
      userId: clerkAuth.userId,
      email: claimEmail ?? cached?.email ?? null,
    };
  } catch {
    return { configured: true, userId: null, email: null };
  }
});

/**
 * Reads the current authenticated Clerk user and creates a Clerk-JWT-scoped
 * Supabase client for Third-Party Auth RLS enforcement.
 * Deduplicated per server render pass via React cache(), with a 60s metadata cache
 * to avoid calling Clerk's REST users endpoint on every navigation.
 */
export const getCurrentUser = cache(async (): Promise<AuthSessionResult> => {
  const publicConfig = getSupabasePublicConfig();
  if (!publicConfig || !isSupabaseConfigured() || !isClerkConfigured()) {
    return { configured: false, user: null, supabase: null };
  }

  try {
    const clerkAuth = await auth();
    if (!clerkAuth.userId) {
      return { configured: true, user: null, supabase: null };
    }

    const claims = clerkAuth.sessionClaims as
      | Record<string, unknown>
      | undefined;
    const claimEmail = extractClaimString(claims, ["email", "primary_email"]);
    const claimName = extractClaimString(claims, ["name", "full_name"]);
    const cachedUser = readCachedClerkUser(clerkAuth.userId);

    const needsClerkProfileFetch = !cachedUser && !claimEmail;

    const boundedCurrentUser = needsClerkProfileFetch
      ? Promise.race([
          currentUser().catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 650)),
        ])
      : Promise.resolve(null);

    const [clerkToken, fetchedClerkUser] = await Promise.all([
      clerkAuth.getToken().catch(() => null),
      boundedCurrentUser,
    ]);

    if (!clerkToken) {
      return { configured: true, user: null, supabase: null };
    }

    const primaryEmail =
      claimEmail ??
      cachedUser?.email ??
      fetchedClerkUser?.primaryEmailAddress?.emailAddress ??
      fetchedClerkUser?.emailAddresses?.[0]?.emailAddress;
    const displayName =
      claimName ??
      cachedUser?.displayName ??
      fetchedClerkUser?.fullName ??
      fetchedClerkUser?.firstName ??
      undefined;

    if (fetchedClerkUser || (primaryEmail && !cachedUser)) {
      writeCachedClerkUser(clerkAuth.userId, {
        email: primaryEmail,
        displayName,
      });
    }

    const supabase = await createServerSupabaseClient(clerkToken);
    registerVerifiedClientUser(supabase, clerkAuth.userId);

    const user = {
      id: clerkAuth.userId,
      email: primaryEmail,
      user_metadata: {
        display_name: displayName,
      },
      app_metadata: {},
      aud: "authenticated",
      created_at: "",
    } as User;

    return { configured: true, user, supabase };
  } catch {
    return { configured: true, user: null, supabase: null };
  }
});

/**
 * Enforces an authenticated user in Server Components / protected layouts.
 * Redirects to /login when unauthenticated or when Clerk/Supabase is not configured.
 */
export async function requireAuthenticatedUser(redirectTo?: string): Promise<{
  user: User;
  supabase: SupabaseClient<Database>;
}> {
  const session = await getCurrentUser();
  if (!session.configured || !session.user || !session.supabase) {
    const loginUrl = redirectTo
      ? `/login?redirectTo=${encodeURIComponent(redirectTo)}`
      : "/login";
    redirect(loginUrl);
  }

  return { user: session.user, supabase: session.supabase };
}

/**
 * Authenticates API Route Handler requests via Clerk web session or Bearer API key.
 * Rejects query-parameter credentials, verifies HMAC hash/revocation/expiry/scopes/rate-limits,
 * and ensures API key management remains session-only when `allowApiKey` is false.
 */
export async function getAuthenticatedApiContext(
  request?: NextRequest,
  options?: ApiAuthOptions,
): Promise<AuthenticatedApiContext> {
  if (request) {
    const sp = request.nextUrl.searchParams;
    if (FORBIDDEN_QUERY_TOKEN_PARAMS.some((key) => sp.has(key))) {
      return {
        ok: false,
        response: apiErrorResponse(
          "QUERY_AUTH_FORBIDDEN",
          "API keys are not accepted in URL query parameters. Send Authorization: Bearer <key> instead.",
          401,
        ),
      };
    }

    const authHeader = request.headers.get("authorization");
    if (authHeader !== null) {
      const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
      if (!match) {
        return {
          ok: false,
          response: apiErrorResponse(
            "INVALID_AUTH_HEADER",
            "Authorization header must use Bearer token format.",
            401,
          ),
        };
      }

      if (!options?.allowApiKey) {
        return {
          ok: false,
          response: apiErrorResponse(
            "SESSION_REQUIRED",
            "This endpoint requires an authenticated web session; API keys are not permitted.",
            403,
          ),
        };
      }

      if (!getSupabaseServiceConfig()) {
        return {
          ok: false,
          response: apiErrorResponse(
            "SERVICE_UNAVAILABLE",
            "External API key authentication service is not configured.",
            503,
          ),
        };
      }

      try {
        const serviceSupabase = createServiceRoleSupabaseClient();
        const verified = await verifyBearerApiKey(serviceSupabase, match[1], {
          requiredScope: options.requiredScope,
        });

        if (!verified.ok) {
          return {
            ok: false,
            response: apiErrorResponse(
              verified.code,
              verified.message,
              verified.status,
              verified.retryAfterSeconds
                ? {
                    headers: {
                      "Retry-After": String(verified.retryAfterSeconds),
                    },
                  }
                : undefined,
            ),
          };
        }

        registerVerifiedClientUser(serviceSupabase, verified.userId);

        return {
          ok: true,
          authMethod: "api_key",
          user: { id: verified.userId } as User,
          supabase: serviceSupabase,
          apiKeyId: verified.apiKeyId,
          scopes: verified.scopes,
        };
      } catch (err) {
        if (err instanceof ApiKeyConfigError) {
          return {
            ok: false,
            response: apiErrorResponse(
              "SERVICE_UNAVAILABLE",
              "API key verification configuration is incomplete.",
              503,
            ),
          };
        }
        return {
          ok: false,
          response: apiErrorResponse(
            "AUTH_ERROR",
            "Unable to verify API key right now.",
            500,
          ),
        };
      }
    }
  }

  const secretIssue =
    typeof clerkConfig.getClerkSecretConfigIssue === "function"
      ? clerkConfig.getClerkSecretConfigIssue()
      : null;

  if (secretIssue?.code === "invalid_format") {
    return {
      ok: false,
      response: apiErrorResponse(
        "AUTH_MISCONFIGURED",
        secretIssue.message,
        503,
      ),
    };
  }

  if (options?.lightweight) {
    const publicConfig = getSupabasePublicConfig();
    if (!publicConfig || !isSupabaseConfigured() || !isClerkConfigured()) {
      return {
        ok: false,
        response: apiErrorResponse(
          "SERVICE_UNAVAILABLE",
          "Authentication service is not configured.",
          503,
        ),
      };
    }

    try {
      const clerkAuth = await auth();
      if (!clerkAuth.userId) {
        return {
          ok: false,
          response: apiErrorResponse(
            "UNAUTHORIZED",
            "Authentication required.",
            401,
          ),
        };
      }

      const clerkToken = await clerkAuth.getToken().catch(() => null);
      if (!clerkToken) {
        return {
          ok: false,
          response: apiErrorResponse(
            "UNAUTHORIZED",
            "Authentication required.",
            401,
          ),
        };
      }

      return {
        ok: true,
        authMethod: "session",
        user: { id: clerkAuth.userId } as User,
        supabase: null as unknown as SupabaseClient<Database>,
      };
    } catch {
      return {
        ok: false,
        response: apiErrorResponse(
          "UNAUTHORIZED",
          "Authentication required.",
          401,
        ),
      };
    }
  }

  const session = await getCurrentUser();

  if (!session.configured) {
    return {
      ok: false,
      response: apiErrorResponse(
        "SERVICE_UNAVAILABLE",
        "Authentication service is not configured.",
        503,
      ),
    };
  }

  if (!session.user || !session.supabase) {
    return {
      ok: false,
      response: apiErrorResponse(
        "UNAUTHORIZED",
        "Authentication required.",
        401,
      ),
    };
  }

  return {
    ok: true,
    authMethod: "session",
    user: session.user,
    supabase: session.supabase,
  };
}
