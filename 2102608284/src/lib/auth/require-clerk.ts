import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { isClerkServerConfigured } from "./clerk-config";

export type ClerkSessionResult =
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse };

/**
 * Enforces an active Clerk user session on internal dashboard API routes
 * (`/api/internal/datasets*`, `/api/internal/enrich`) when Clerk is configured.
 *
 * When Clerk keys are absent (local unlinked preview/build), returns a synthetic
 * `"local-dev"` user so deterministic offline workflows keep working.
 */
export async function requireClerkSession(): Promise<ClerkSessionResult> {
  if (!isClerkServerConfigured()) {
    return { ok: true, userId: "local-dev" };
  }

  const { userId } = await auth();
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "UNAUTHORIZED",
          message:
            "Authentication required. Please sign in to access this internal API endpoint.",
        },
        { status: 401 }
      ),
    };
  }

  return { ok: true, userId };
}
