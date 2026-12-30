import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { isClerkConfigured } from "@/lib/auth/clerk-config";
import { isAuthRoute, isProtectedRoute } from "@/lib/supabase/proxy";

const clerkHandler = clerkMiddleware(async (auth, request) => {
  const { pathname, search } = request.nextUrl;
  const protectedRoute = isProtectedRoute(pathname);
  const authRoute = isAuthRoute(pathname);

  if (!protectedRoute && !authRoute) {
    return NextResponse.next();
  }

  const { userId } = await auth();

  if (protectedRoute && !userId) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirectTo", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (authRoute && userId) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
});

export async function proxy(request: NextRequest, event: unknown) {
  const { pathname, search, searchParams } = request.nextUrl;
  const protectedRoute = isProtectedRoute(pathname);
  const authRoute = isAuthRoute(pathname);

  // Skip Clerk middleware completely on public non-API pages (e.g. /) for instant CDN delivery
  if (!protectedRoute && !authRoute && !pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // Serve unauthenticated visits to /login & /signup directly from Edge/cache without cold-starting Clerk auth()
  if (authRoute) {
    const cookieHeader = request.headers.get("cookie") ?? "";
    const hasClerkCookie =
      cookieHeader.includes("__session") ||
      cookieHeader.includes("__clerk_handshake");
    const hasClerkHandshakeParam =
      searchParams.has("__clerk_handshake") ||
      searchParams.has("__clerk_handshake_nonce") ||
      searchParams.has("__clerk_db_jwt") ||
      searchParams.has("__clerk_redirect_url");

    if (!hasClerkCookie && !hasClerkHandshakeParam) {
      return NextResponse.next();
    }
  }

  if (!isClerkConfigured()) {
    if (protectedRoute) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirectTo", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  return (clerkHandler as (req: NextRequest, evt: unknown) => Promise<Response>)(
    request,
    event,
  );
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|js|css)$).*)",
  ],
};
