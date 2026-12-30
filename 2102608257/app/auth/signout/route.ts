import { auth, clerkClient } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { isClerkConfigured } from "@/lib/auth/clerk-config";

export async function POST(request: NextRequest) {
  const origin = request.nextUrl.origin;

  if (isClerkConfigured()) {
    try {
      const { sessionId } = await auth();
      if (sessionId) {
        const client = await clerkClient();
        await client.sessions.revokeSession(sessionId);
      }
    } catch {
      // Proceed to redirect to login cleanly
    }
  }

  const response = NextResponse.redirect(`${origin}/login`, { status: 303 });
  response.cookies.delete("__session");
  response.cookies.delete("__client_uat");
  return response;
}
