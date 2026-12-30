import { z } from "zod";
import { isoDateSchema } from "@/lib/validation/bills";

export const ANALYTICS_PRESETS = ["all", "3m", "6m", "12m", "custom"] as const;
export type AnalyticsPreset = (typeof ANALYTICS_PRESETS)[number];

const optionalDateParam = z
  .union([z.string(), z.null(), z.undefined()])
  .optional()
  .transform((val) => {
    if (!val) return undefined;
    const trimmed = val.trim();
    return trimmed === "" ? undefined : trimmed;
  })
  .refine(
    (val) => val === undefined || isoDateSchema.safeParse(val).success,
    "Enter a valid date (YYYY-MM-DD)",
  );

export const analyticsQuerySchema = z
  .object({
    preset: z.enum(ANALYTICS_PRESETS).default("all"),
    from: optionalDateParam,
    to: optionalDateParam,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
  })
  .refine((data) => !data.from || !data.to || data.to >= data.from, {
    message: "End date must not precede start date",
    path: ["to"],
  });

export type AnalyticsQueryInput = z.infer<typeof analyticsQuerySchema>;

function formatUtcIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Resolves a date preset (`3m`, `6m`, `12m`, `all`, `custom`) into effective `from`/`to` YYYY-MM-DD bounds.
 */
export function resolveDateRangeFromPreset(
  preset: AnalyticsPreset,
  customFrom?: string,
  customTo?: string,
  referenceDate: Date = new Date(),
): { from?: string; to?: string; label: string } {
  if (preset === "all") {
    return {
      from: customFrom,
      to: customTo,
      label:
        customFrom || customTo
          ? `${customFrom ?? "Start"} to ${customTo ?? "Present"}`
          : "All verified periods",
    };
  }

  if (preset === "custom") {
    return {
      from: customFrom,
      to: customTo,
      label:
        customFrom || customTo
          ? `${customFrom ?? "Start"} to ${customTo ?? "Present"}`
          : "Custom range",
    };
  }

  const months = preset === "3m" ? 3 : preset === "6m" ? 6 : 12;
  const end = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate(),
    ),
  );
  const start = new Date(end);
  start.setUTCMonth(start.getUTCMonth() - months);

  return {
    from: formatUtcIsoDate(start),
    to: formatUtcIsoDate(end),
    label: `Last ${months} months`,
  };
}
