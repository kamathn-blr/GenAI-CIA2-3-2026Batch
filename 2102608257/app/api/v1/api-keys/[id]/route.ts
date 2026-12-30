import { NextResponse, type NextRequest } from "next/server";
import { apiErrorResponse } from "@/lib/api/error";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  ApiKeyNotFoundError,
  revokeUserApiKey,
} from "@/lib/security/api-key-service";
import { uuidSchema } from "@/lib/validation/bills";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: false,
  });
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return apiErrorResponse("VALIDATION_ERROR", "Invalid API key identifier.", 400);
  }

  try {
    const apiKey = await revokeUserApiKey(
      auth.supabase,
      auth.user.id,
      parsedId.data,
    );
    return NextResponse.json(
      { apiKey },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      },
    );
  } catch (err) {
    if (err instanceof ApiKeyNotFoundError) {
      return apiErrorResponse("NOT_FOUND", "API key not found.", 404);
    }

    return apiErrorResponse(
      "API_KEY_REVOKE_FAILED",
      "Unable to revoke API key right now.",
      500,
    );
  }
}
