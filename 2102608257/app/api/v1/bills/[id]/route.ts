import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import {
  BillNotFoundError,
  BillValidationError,
  deleteBill,
  getBillById,
  updateBill,
} from "@/lib/billing/bill-service";
import { uuidSchema } from "@/lib/validation/bills";

function parseBillId(rawId: string): string | null {
  const parsed = uuidSchema.safeParse(rawId);
  return parsed.success ? parsed.data : null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: true,
    requiredScope: "bills:read",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const billId = parseBillId(id);
  if (!billId) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid bill identifier.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const bill = await getBillById(auth.supabase, auth.user.id, billId);
    if (!bill) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Bill not found.",
          },
        },
        { status: 404 },
      );
    }
    return NextResponse.json({ bill });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "BILL_FETCH_FAILED",
          message: "Unable to load bill details.",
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
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: true,
    requiredScope: "bills:write",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const billId = parseBillId(id);
  if (!billId) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid bill identifier.",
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
    const result = await updateBill(auth.supabase, auth.user.id, billId, body);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof BillNotFoundError) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Bill not found.",
          },
        },
        { status: 404 },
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
          code: "BILL_UPDATE_FAILED",
          message: "Unable to update bill right now.",
        },
      },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: true,
    requiredScope: "bills:write",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const billId = parseBillId(id);
  if (!billId) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid bill identifier.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await deleteBill(auth.supabase, auth.user.id, billId);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof BillNotFoundError) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Bill not found.",
          },
        },
        { status: 404 },
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "BILL_DELETE_FAILED",
          message: "Unable to delete bill right now.",
        },
      },
      { status: 500 },
    );
  }
}
