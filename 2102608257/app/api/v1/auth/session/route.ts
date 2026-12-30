import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";

/**
 * Lightweight server-side session verification endpoint.
 * Used by /login and /signup to confirm the server sees a valid Clerk session
 * (supporting HttpOnly cookies that are invisible to document.cookie) without
 * exposing any tokens, user identifiers, or cookie values.
 */
export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: false,
    lightweight: true,
  });
  if (!auth.ok) {
    return auth.response;
  }

  return NextResponse.json(
    { authenticated: true },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    },
  );
}
