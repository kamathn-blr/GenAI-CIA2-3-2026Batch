import { NextResponse, type NextRequest } from "next/server";
import {
  AnomalyNotFoundError,
  AnomalyValidationError,
  getAnomalyById,
  updateAnomalyStatus,
} from "@/lib/analytics/anomaly-service";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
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
  const anomalyId = parseId(id);
  if (!anomalyId) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid anomaly identifier.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const anomaly = await getAnomalyById(auth.supabase, auth.user.id, anomalyId);
    if (!anomaly) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Anomaly event not found.",
          },
        },
        { status: 404 },
      );
    }
    return NextResponse.json({ anomaly });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "ANOMALY_FETCH_FAILED",
          message: "Unable to load anomaly event.",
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
  const anomalyId = parseId(id);
  if (!anomalyId) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid anomaly identifier.",
        },
      },
      { status: 400 },
    );
  }

  let body: { status?: unknown };
  try {
    body = (await request.json()) as { status?: unknown };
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
    const anomaly = await updateAnomalyStatus(
      auth.supabase,
      auth.user.id,
      anomalyId,
      body.status,
    );
    return NextResponse.json({ anomaly });
  } catch (error) {
    if (error instanceof AnomalyNotFoundError) {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Anomaly event not found.",
          },
        },
        { status: 404 },
      );
    }
    if (error instanceof AnomalyValidationError) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: error.message,
          },
        },
        { status: 400 },
      );
    }
    return NextResponse.json(
      {
        error: {
          code: "ANOMALY_UPDATE_FAILED",
          message: "Unable to update anomaly status.",
        },
      },
      { status: 500 },
    );
  }
}
