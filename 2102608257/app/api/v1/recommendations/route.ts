import { NextResponse } from "next/server";
import { getUserAnalyticsReport } from "@/lib/analytics/analytics-service";
import { listAnomalies } from "@/lib/analytics/anomaly-service";
import { generateEnergyRecommendations } from "@/lib/analytics/recommendations";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import { listAllUserBills } from "@/lib/billing/bill-service";
import { listTariffProfiles } from "@/lib/tariffs/tariff-service";

export async function GET() {
  const auth = await getAuthenticatedApiContext();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const [profileRes, allBills, tariffs] = await Promise.all([
      getOwnProfile(auth.supabase, auth.user.id).catch(() => null),
      listAllUserBills(auth.supabase, auth.user.id),
      listTariffProfiles(auth.supabase, auth.user.id).catch(() => []),
    ]);

    const preferredCurrency = profileRes?.preferred_currency ?? "INR";

    const [analyticsRes, anomaliesRes] = await Promise.all([
      getUserAnalyticsReport(
        auth.supabase,
        auth.user.id,
        { preset: "all" },
        preferredCurrency,
        allBills,
      ),
      listAnomalies(
        auth.supabase,
        auth.user.id,
        {
          status: "open",
          page: 1,
          pageSize: 5,
        },
        allBills,
      ).catch(() => ({ anomalies: [] })),
    ]);

    const activeTariff = tariffs.find((t) => t.is_default) ?? tariffs[0] ?? null;
    const recommendations = generateEnergyRecommendations({
      analytics: analyticsRes.report,
      anomalies: anomaliesRes.anomalies,
      activeTariff,
    });

    return NextResponse.json(
      { recommendations },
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
          code: "RECOMMENDATIONS_FAILED",
          message: "Unable to generate recommendations right now.",
        },
      },
      { status: 500 },
    );
  }
}
