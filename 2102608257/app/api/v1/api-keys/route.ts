import { NextResponse, type NextRequest } from "next/server";
import { apiErrorResponse } from "@/lib/api/error";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  ApiKeyConfigError,
  ApiKeyValidationError,
  createUserApiKey,
  listUserApiKeys,
} from "@/lib/security/api-key-service";
import { checkRateLimit } from "@/lib/security/rate-limit";

const KEY_MGMT_RATE_LIMIT = 30;
const KEY_MGMT_WINDOW_MS = 60_000;

export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: false,
  });
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const apiKeys = await listUserApiKeys(auth.supabase, auth.user.id);
    return NextResponse.json(
      { apiKeys },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      },
    );
  } catch {
    return apiErrorResponse(
      "API_KEYS_FETCH_FAILED",
      "Unable to load API keys right now.",
      500,
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: false,
  });
  if (!auth.ok) {
    return auth.response;
  }

  const rate = checkRateLimit(
    `api-key-create:${auth.user.id}`,
    KEY_MGMT_RATE_LIMIT,
    KEY_MGMT_WINDOW_MS,
  );
  if (!rate.allowed) {
    return apiErrorResponse(
      "RATE_LIMITED",
      "Too many API key management requests. Please retry shortly.",
      429,
      {
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiErrorResponse(
      "INVALID_JSON",
      "Request body must be valid JSON.",
      400,
    );
  }

  try {
    const result = await createUserApiKey(auth.supabase, auth.user.id, body);
    return NextResponse.json(result, {
      status: 201,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (err) {
    if (err instanceof ApiKeyValidationError) {
      return apiErrorResponse("VALIDATION_ERROR", err.message, 400, {
        details: err.details,
      });
    }
    if (err instanceof ApiKeyConfigError) {
      return apiErrorResponse("SERVICE_UNAVAILABLE", err.message, 503);
    }

    return apiErrorResponse(
      "API_KEY_CREATE_FAILED",
      "Unable to create API key right now.",
      500,
    );
  }
}
