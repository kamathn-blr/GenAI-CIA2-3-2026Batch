import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { resolveVerifiedSupabaseUser } from "@/lib/supabase/auth-cache";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import type { Database } from "@/types/database";

export const PROTECTED_ROUTE_PREFIXES = [
  "/dashboard",
  "/settings",
  "/bills",
  "/analytics",
  "/anomalies",
  "/assistant",
  "/forecast",
  "/tariffs",
  "/reports",
] as const;

export const AUTH_ROUTE_PATHS = ["/login", "/signup"] as const;

export function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isAuthRoute(pathname: string): boolean {
  return AUTH_ROUTE_PATHS.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

/**
 * Refreshes Supabase auth cookies and enforces route protection.
 * Fails closed on protected routes even when Supabase env vars are missing.
 */
export async function updateSessionAndEnforceAuth(
  request: NextRequest,
): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const config = getSupabasePublicConfig();

  if (!config) {
    if (isProtectedRoute(pathname)) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirectTo", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const verifiedUser = await resolveVerifiedSupabaseUser(supabase, config.url);
  const hasAuthenticatedUser = Boolean(verifiedUser);

  if (isProtectedRoute(pathname) && !hasAuthenticatedUser) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirectTo", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthRoute(pathname) && hasAuthenticatedUser) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return response;
}
