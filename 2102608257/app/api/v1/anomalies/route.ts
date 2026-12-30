import { NextResponse, type NextRequest } from "next/server";
import {
  AnomalyValidationError,
  listAnomalies,
} from "@/lib/analytics/anomaly-service";
import { getAuthenticatedApiContext } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: true,
    requiredScope: "anomalies:read",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const sp = request.nextUrl.searchParams;
  try {
    const result = await listAnomalies(auth.supabase, auth.user.id, {
      status:
        (sp.get("status") as "all" | "open" | "acknowledged" | "dismissed" | null) ??
        undefined,
      severity:
        (sp.get("severity") as "all" | "low" | "medium" | "high" | null) ??
        undefined,
      page: sp.get("page") ? Number(sp.get("page")) : undefined,
      pageSize: sp.get("pageSize") ? Number(sp.get("pageSize")) : undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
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
          code: "ANOMALIES_FETCH_FAILED",
          message: "Unable to load anomaly events right now.",
        },
      },
      { status: 500 },
    );
  }
}
