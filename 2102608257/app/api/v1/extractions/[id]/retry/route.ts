import { NextResponse, type NextRequest } from "next/server";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  ExtractionNotFoundError,
  ExtractionStateError,
  retryExtraction,
} from "@/lib/extraction/extraction-service";
import { uuidSchema } from "@/lib/validation/bills";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid extraction identifier.",
        },
      },
      { status: 400 },
    );
  }

  let defaultCurrency = "INR";
  try {
    const profile = await getOwnProfile(auth.supabase, auth.user.id);
    defaultCurrency = profile.preferred_currency;
  } catch {
    // Non-fatal fallback
  }

  try {
    const extraction = await retryExtraction({
      supabase: auth.supabase,
      userId: auth.user.id,
      extractionId: parsedId.data,
      defaultCurrency,
    });
    return NextResponse.json({ extraction });
  } catch (error) {
    if (error instanceof ExtractionNotFoundError) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Extraction record not found.",
          },
        },
        { status: 404 },
      );
    }

    if (error instanceof ExtractionStateError) {
      return NextResponse.json(
        {
          error: {
            code: "CONFLICT",
            message: error.message,
          },
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "EXTRACTION_RETRY_FAILED",
          message: "Unable to retry extraction right now.",
        },
      },
      { status: 500 },
    );
  }
}
