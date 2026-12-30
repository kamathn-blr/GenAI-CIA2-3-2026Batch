import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import { BillValidationError } from "@/lib/billing/bill-service";
import {
  confirmExtraction,
  ExtractionNotFoundError,
  ExtractionStateError,
} from "@/lib/extraction/extraction-service";
import { uuidSchema } from "@/lib/validation/bills";

export async function POST(
  request: NextRequest,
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

  let body: unknown;
  try {
    body = await request.json();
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
    const result = await confirmExtraction({
      supabase: auth.supabase,
      userId: auth.user.id,
      extractionId: parsedId.data,
      rawBillInput: body,
    });
    return NextResponse.json(result, { status: 201 });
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

    if (error instanceof BillValidationError) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: error.message,
            details: error.details,
          },
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "EXTRACTION_CONFIRM_FAILED",
          message: "Unable to confirm extracted bill right now.",
        },
      },
      { status: 500 },
    );
  }
}
