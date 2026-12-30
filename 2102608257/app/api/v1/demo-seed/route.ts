import { NextResponse, type NextRequest } from "next/server";
import { apiErrorResponse } from "@/lib/api/error";
import { recomputeAnomaliesForUser } from "@/lib/analytics/anomaly-service";
import { getAuthenticatedApiContext } from "@/lib/auth/session";
import { createManualBill, listBills } from "@/lib/billing/bill-service";
import {
  SAMPLE_DEMO_BILLS,
  SAMPLE_TARIFF_PRESETS,
} from "@/lib/demo/sample-presets";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  createTariffProfile,
  listTariffProfiles,
} from "@/lib/tariffs/tariff-service";
import { billInputSchema } from "@/lib/validation/bills";
import type { Database } from "@/types/database";

export async function POST(request: NextRequest) {
  const auth = await getAuthenticatedApiContext(request, {
    allowApiKey: false,
  });
  if (!auth.ok) {
    return auth.response;
  }

  const rate = checkRateLimit(`demo-seed:${auth.user.id}`, 10, 60_000);
  if (!rate.allowed) {
    return apiErrorResponse(
      "RATE_LIMITED",
      "Too many sample data requests. Please wait a moment.",
      429,
      {
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      },
    );
  }

  try {
    const [existingBills, existingTariffs] = await Promise.all([
      listBills(auth.supabase, auth.user.id, { page: 1, pageSize: 100 }),
      listTariffProfiles(auth.supabase, auth.user.id),
    ]);

    const existingKeys = new Set(
      existingBills.bills.map(
        (b) =>
          `${b.provider_name}::${b.billing_period_start}::${b.billing_period_end}`,
      ),
    );

    const missingSamples = SAMPLE_DEMO_BILLS.filter((sample) => {
      const key = `${sample.provider_name}::${sample.billing_period_start}::${sample.billing_period_end}`;
      return !existingKeys.has(key);
    });

    let billsInserted = 0;
    if (missingSamples.length > 0) {
      const hasDirectTableClient =
        typeof (auth.supabase as { from?: unknown })?.from === "function";

      if (hasDirectTableClient) {
        const rowsToInsert: Array<
          Database["public"]["Tables"]["bills"]["Insert"]
        > = missingSamples.map((sample) => {
          const parsed = billInputSchema.parse({
            provider_name: sample.provider_name,
            billing_period_start: sample.billing_period_start,
            billing_period_end: sample.billing_period_end,
            units_consumed_kwh: sample.units_consumed_kwh,
            total_amount: sample.total_amount,
            currency: sample.currency,
            previous_meter_reading: sample.previous_meter_reading,
            current_meter_reading: sample.current_meter_reading,
            due_date: sample.due_date,
            notes: sample.notes,
          });
          return {
            user_id: auth.user.id,
            provider_name: parsed.provider_name,
            billing_period_start: parsed.billing_period_start,
            billing_period_end: parsed.billing_period_end,
            units_consumed_kwh: parsed.units_consumed_kwh,
            total_amount: parsed.total_amount,
            currency: parsed.currency,
            previous_meter_reading: parsed.previous_meter_reading,
            current_meter_reading: parsed.current_meter_reading,
            due_date: parsed.due_date,
            source_type: "manual",
            verification_status: "verified",
            notes: parsed.notes,
          };
        });

        const { data: insertedRows, error: insertError } = await auth.supabase
          .from("bills")
          .insert(rowsToInsert)
          .select("*");

        if (insertError) {
          throw new Error(`Failed to insert demo bills: ${insertError.message}`);
        }
        billsInserted = insertedRows?.length ?? rowsToInsert.length;

        const combinedBills = [...existingBills.bills, ...(insertedRows ?? [])];
        await recomputeAnomaliesForUser(
          auth.supabase,
          auth.user.id,
          combinedBills,
        ).catch(() => undefined);
      } else {
        await Promise.all(
          missingSamples.map((sample) =>
            createManualBill(
              auth.supabase,
              auth.user.id,
              {
                provider_name: sample.provider_name,
                billing_period_start: sample.billing_period_start,
                billing_period_end: sample.billing_period_end,
                units_consumed_kwh: sample.units_consumed_kwh,
                total_amount: sample.total_amount,
                currency: sample.currency,
                previous_meter_reading: sample.previous_meter_reading,
                current_meter_reading: sample.current_meter_reading,
                due_date: sample.due_date,
                notes: sample.notes,
              },
              { skipDuplicateCheck: true, skipAnomalyRecompute: true },
            ),
          ),
        );
        billsInserted = missingSamples.length;
        await recomputeAnomaliesForUser(auth.supabase, auth.user.id).catch(
          () => undefined,
        );
      }
    }

    let tariffCreated = false;
    if (existingTariffs.length === 0) {
      const firstTariff = SAMPLE_TARIFF_PRESETS[0];
      await createTariffProfile(auth.supabase, auth.user.id, {
        name: firstTariff.name,
        currency: firstTariff.currency,
        slab_mode: firstTariff.slab_mode,
        fixed_charge: Number(firstTariff.fixed_charge),
        additional_charge_flat: Number(firstTariff.additional_charge_flat),
        additional_charge_percent: Number(firstTariff.additional_charge_percent),
        is_default: true,
        slabs: firstTariff.slabs.map((s) => ({
          min_kwh: Number(s.min_kwh),
          max_kwh: s.max_kwh === "" ? null : Number(s.max_kwh),
          rate_per_kwh: Number(s.rate_per_kwh),
        })),
      });
      tariffCreated = true;
    }

    return NextResponse.json(
      {
        billsInserted,
        tariffCreated,
        message:
          billsInserted === 0 && !tariffCreated
            ? "Sample demo bills and tariff are already present in your account."
            : `Loaded ${billsInserted} sample bill(s)${tariffCreated ? " and 1 sample tariff profile" : ""}.`,
      },
      { status: 201 },
    );
  } catch {
    return apiErrorResponse(
      "DEMO_SEED_FAILED",
      "Unable to load sample data right now.",
      500,
    );
  }
}
