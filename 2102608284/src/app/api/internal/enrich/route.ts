import { NextResponse } from "next/server";
import { requireClerkSession } from "@/lib/auth/require-clerk";
import { checkSlidingRateLimit } from "@/lib/auth/rate-limit";
import { enrichRequestSchema } from "@/lib/validation/schemas";
import {
  enrichDictionaryWithGemini,
  GeminiEnrichmentError,
} from "@/lib/gemini/enrich";

export const maxDuration = 30;

export async function POST(req: Request) {
  const session = await requireClerkSession();
  if (!session.ok) return session.response;

  const limit = checkSlidingRateLimit(`enrich:${session.userId}`, 12, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMIT_EXCEEDED",
        message: `Too many AI enrichment requests. Please wait ${limit.retryAfterSec}s before retrying.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "BAD_REQUEST", message: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const parsed = enrichRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: "Invalid enrichment payload.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  try {
    const { data, modelUsed } = await enrichDictionaryWithGemini(parsed.data);
    return NextResponse.json({
      modelUsed,
      enrichedAt: new Date().toISOString(),
      ...data,
    });
  } catch (err) {
    if (err instanceof GeminiEnrichmentError) {
      return NextResponse.json(
        { error: "GEMINI_ERROR", message: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "Unexpected error while enriching dictionary.",
      },
      { status: 500 }
    );
  }
}
