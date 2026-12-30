import { NextResponse, type NextRequest } from "next/server";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import { getUserAnalyticsReport } from "@/lib/analytics/analytics-service";
import {
  analyticsQuerySchema,
  type AnalyticsPreset,
} from "@/lib/validation/analytics";

export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: true,
    requiredScope: "analytics:read",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const sp = request.nextUrl.searchParams;
  const parsed = analyticsQuerySchema.safeParse({
    preset: (sp.get("preset") as AnalyticsPreset | null) ?? undefined,
    from: sp.get("from"),
    to: sp.get("to"),
    currency: sp.get("currency") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid analytics query parameters.",
          details: parsed.error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        },
      },
      { status: 400 },
    );
  }

  let preferredCurrency: string | null = null;
  try {
    const profile = await getOwnProfile(auth.supabase, auth.user.id);
    preferredCurrency = profile.preferred_currency;
  } catch {
    // Non-fatal fallback
  }

  try {
    const result = await getUserAnalyticsReport(
      auth.supabase,
      auth.user.id,
      parsed.data,
      preferredCurrency,
    );
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "ANALYTICS_FETCH_FAILED",
          message: "Unable to compute analytics right now.",
        },
      },
      { status: 500 },
    );
  }
}
