import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import { getAndPersistUserForecast } from "@/lib/forecasting/forecast-service";
import { uuidSchema } from "@/lib/validation/bills";

const forecastQuerySchema = z.object({
  targetDays: z.coerce.number().int().min(7).max(90).default(30),
  tariffId: uuidSchema.optional(),
  persist: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v !== "false"),
});

export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: true,
    requiredScope: "forecast:read",
  });
  if (!auth.ok) {
    return auth.response;
  }

  const sp = request.nextUrl.searchParams;
  const parsed = forecastQuerySchema.safeParse({
    targetDays: sp.get("targetDays") ?? undefined,
    tariffId: sp.get("tariffId") ?? undefined,
    persist: sp.get("persist") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid forecast query parameters.",
          details: parsed.error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        },
      },
      { status: 400 },
    );
  }

  try {
    const result = await getAndPersistUserForecast({
      supabase: auth.supabase,
      userId: auth.user.id,
      targetDays: parsed.data.targetDays,
      tariffId: parsed.data.tariffId,
      persist: parsed.data.persist,
    });
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "FORECAST_FAILED",
          message: "Unable to compute consumption forecast right now.",
        },
      },
      { status: 500 },
    );
  }
}
