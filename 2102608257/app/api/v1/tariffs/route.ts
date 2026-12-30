import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  createTariffProfile,
  listTariffProfiles,
  TariffValidationError,
} from "@/lib/tariffs/tariff-service";

export async function GET() {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const tariffs = await listTariffProfiles(auth.supabase, auth.user.id);
    return NextResponse.json(
      { tariffs },
      {
        headers: {
          "Cache-Control": "private, max-age=30, stale-while-revalidate=120",
        },
      },
    );
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "TARIFFS_FETCH_FAILED",
          message: "Unable to load tariff profiles.",
        },
      },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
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
    const tariff = await createTariffProfile(auth.supabase, auth.user.id, body);
    return NextResponse.json({ tariff }, { status: 201 });
  } catch (error) {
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
          code: "TARIFF_CREATE_FAILED",
          message: "Unable to save tariff profile.",
        },
      },
      { status: 500 },
    );
  }
}
