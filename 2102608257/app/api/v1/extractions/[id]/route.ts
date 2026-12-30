import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  discardExtraction,
  ExtractionNotFoundError,
  ExtractionStateError,
  getExtractionWithSignedUrl,
} from "@/lib/extraction/extraction-service";
import { uuidSchema } from "@/lib/validation/bills";

function parseId(raw: string): string | null {
  const parsed = uuidSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const extractionId = parseId(id);
  if (!extractionId) {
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

  try {
    const result = await getExtractionWithSignedUrl(
      auth.supabase,
      auth.user.id,
      extractionId,
    );
    if (!result) {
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

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "EXTRACTION_FETCH_FAILED",
          message: "Unable to load extraction record.",
        },
      },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const extractionId = parseId(id);
  if (!extractionId) {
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

  try {
    const result = await discardExtraction(
      auth.supabase,
      auth.user.id,
      extractionId,
    );
    return NextResponse.json(result);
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
          code: "EXTRACTION_DELETE_FAILED",
          message: "Unable to discard extraction.",
        },
      },
      { status: 500 },
    );
  }
}
