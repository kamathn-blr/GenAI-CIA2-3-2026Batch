import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  deleteTariffProfile,
  getTariffProfileById,
  TariffNotFoundError,
  TariffValidationError,
  updateTariffProfile,
} from "@/lib/tariffs/tariff-service";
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
  const tariffId = parseId(id);
  if (!tariffId) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid tariff identifier.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const tariff = await getTariffProfileById(
      auth.supabase,
      auth.user.id,
      tariffId,
    );
    if (!tariff) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Tariff profile not found.",
          },
        },
        { status: 404 },
      );
    }
    return NextResponse.json({ tariff });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "TARIFF_FETCH_FAILED",
          message: "Unable to load tariff profile.",
        },
      },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const tariffId = parseId(id);
  if (!tariffId) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid tariff identifier.",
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
    const tariff = await updateTariffProfile(
      auth.supabase,
      auth.user.id,
      tariffId,
      body,
    );
    return NextResponse.json({ tariff });
  } catch (error) {
    if (error instanceof TariffNotFoundError) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Tariff profile not found.",
          },
        },
        { status: 404 },
      );
    }
    if (error instanceof TariffValidationError) {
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
          code: "TARIFF_UPDATE_FAILED",
          message: "Unable to update tariff profile.",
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
  const tariffId = parseId(id);
  if (!tariffId) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid tariff identifier.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await deleteTariffProfile(
      auth.supabase,
      auth.user.id,
      tariffId,
    );
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof TariffNotFoundError) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Tariff profile not found.",
          },
        },
        { status: 404 },
      );
    }
    return NextResponse.json(
      {
        error: {
          code: "TARIFF_DELETE_FAILED",
          message: "Unable to delete tariff profile.",
        },
      },
      { status: 500 },
    );
  }
}
