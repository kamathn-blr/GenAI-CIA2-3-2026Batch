import { NextResponse, type NextRequest } from "next/server";
import {
  askAssistant,
  AssistantServiceError,
  clearAssistantHistory,
  loadAssistantHistory,
} from "@/lib/ai/assistant-service";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import { getConfiguredAIProvider } from "@/lib/extraction/ai-fallback";
import { checkRateLimit } from "@/lib/security/rate-limit";

const ASSISTANT_RATE_LIMIT = 20;
const ASSISTANT_WINDOW_MS = 10 * 60 * 1000;

export async function GET() {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  const messages = await loadAssistantHistory(auth.supabase, auth.user.id);
  const configured = getConfiguredAIProvider().isConfigured();
  return NextResponse.json({ messages, configured });
}

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: true,
    requiredScope: "assistant:chat",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const rate = checkRateLimit(
    `assistant:${auth.user.id}`,
    ASSISTANT_RATE_LIMIT,
    ASSISTANT_WINDOW_MS,
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: `Assistant rate limit reached. Retry in ${rate.retryAfterSeconds} seconds.`,
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  let body: { question?: unknown; history?: unknown };
  try {
    body = (await request.json()) as { question?: unknown; history?: unknown };
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await askAssistant({
      supabase: auth.supabase,
      userId: auth.user.id,
      question: typeof body.question === "string" ? body.question : "",
      history: Array.isArray(body.history)
        ? (body.history as Array<{ role: "user" | "assistant"; content: string }>)
        : undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AssistantServiceError) {
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
          },
        },
        { status: error.status },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "ASSISTANT_FAILED",
          message:
            "Unable to reach the AI assistant right now. Your question was preserved — please retry.",
        },
      },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    await clearAssistantHistory(auth.supabase, auth.user.id);
    return NextResponse.json({ cleared: true });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "HISTORY_CLEAR_FAILED",
          message: "Unable to clear assistant conversation history.",
        },
      },
      { status: 500 },
    );
  }
}
