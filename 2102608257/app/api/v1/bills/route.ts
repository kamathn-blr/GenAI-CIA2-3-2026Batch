import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  BillValidationError,
  createManualBill,
  listBills,
} from "@/lib/billing/bill-service";

export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: true,
    requiredScope: "bills:read",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const sp = request.nextUrl.searchParams;
  try {
    const result = await listBills(auth.supabase, auth.user.id, {
      page: sp.get("page") ? Number(sp.get("page")) : undefined,
      pageSize: sp.get("pageSize") ? Number(sp.get("pageSize")) : undefined,
      status:
        (sp.get("status") as "all" | "verified" | "needs_review" | null) ??
        undefined,
      provider: sp.get("provider") ?? undefined,
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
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
          code: "BILLS_FETCH_FAILED",
          message: "Unable to load bills right now.",
        },
      },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: true,
    requiredScope: "bills:write",
  });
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
    const result = await createManualBill(auth.supabase, auth.user.id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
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
          code: "BILL_CREATE_FAILED",
          message: "Unable to create bill right now.",
        },
      },
      { status: 500 },
    );
  }
}
