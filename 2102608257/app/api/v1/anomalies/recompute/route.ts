import { NextResponse } from "next/server";
import { recomputeAnomaliesForUser } from "@/lib/analytics/anomaly-service";
import { getAuthenticatedApiContext } from "@/lib/auth/session";

export async function POST() {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const result = await recomputeAnomaliesForUser(auth.supabase, auth.user.id);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "ANOMALY_RECOMPUTE_FAILED",
          message: "Unable to recompute anomalies right now.",
        },
      },
      { status: 500 },
    );
  }
}
