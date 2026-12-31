import { NextResponse, type NextRequest } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { isClerkServerConfigured } from "@/lib/auth/clerk-config";

/**
 * Next.js 16 request proxy (`proxy.ts`) integrating Clerk authentication.
 *
 * - Public routes remain reachable: landing overview (/), auth pages (/sign-in, /sign-up),
 *   API docs (/docs), project info (/about), sample CSVs (/samples), OpenAPI spec,
 *   and external API v1 routes (which enforce their own SHA-256 scoped API keys).
 * - Workspace routes (/upload, /profile, /dictionary, /insights, /export, /datasets, /api-keys)
 *   require Clerk sign-in ONCE `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`
 *   are configured. Until Clerk keys are added, requests pass through cleanly so builds
 *   and unlinked local previews keep working.
 */
const isProtectedRoute = createRouteMatcher([
  "/upload(.*)",
  "/profile(.*)",
  "/dictionary(.*)",
  "/insights(.*)",
  "/export(.*)",
  "/datasets(.*)",
  "/api-keys(.*)",
]);

const clerkHandler = clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) {
    await auth.protect();
  }
});

export default function proxy(req: NextRequest, event: Parameters<typeof clerkHandler>[1]) {
  if (!isClerkServerConfigured()) {
    return NextResponse.next();
  }
  return clerkHandler(req, event);
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
    // Always run for Clerk-specific frontend API routes
    "/__clerk/(.*)",
  ],
};
