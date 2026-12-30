import { z } from "zod";
import { ANALYTICS_PRESETS, analyticsQuerySchema } from "@/lib/validation/analytics";
import { uuidSchema } from "@/lib/validation/bills";

export const REPORT_SECTIONS = [
  "summary",
  "charts",
  "bills",
  "anomalies",
  "forecast",
  "recommendations",
  "ai_commentary",
] as const;

export type ReportSection = (typeof REPORT_SECTIONS)[number];

export const DEFAULT_REPORT_SECTIONS: readonly ReportSection[] = [
  "summary",
  "charts",
  "bills",
  "anomalies",
  "forecast",
  "recommendations",
] as const;

export const REPORT_SECTION_LABELS: Record<
  ReportSection,
  { label: string; description: string }
> = {
  summary: {
    label: "Executive Summary",
    description: "Total kWh, daily average, period comparison, and currency totals.",
  },
  charts: {
    label: "Consumption Chart",
    description: "Visual bar chart of verified consumption across billing periods.",
  },
  bills: {
    label: "Verified Bills Table",
    description: "Period dates, provider, kWh, billed amount, and verification status.",
  },
  anomalies: {
    label: "Detected Anomalies",
    description: "Statistical deviation findings, rule IDs, and deterministic evidence.",
  },
  forecast: {
    label: "Consumption & Cost Forecast (Estimate)",
    description: "Projected usage band and estimated tariff cost (clearly labeled as estimates).",
  },
  recommendations: {
    label: "Recommendations",
    description: "Data-informed and general actions with explicit assumptions.",
  },
  ai_commentary: {
    label: "AI Summary Commentary (Optional)",
    description: "Plain-language overview clearly labeled as AI-generated and informational.",
  },
};

const sectionSet = new Set<string>(REPORT_SECTIONS);

function parseSectionsInput(raw: unknown): ReportSection[] {
  if (raw === undefined || raw === null || raw === "") {
    return [...DEFAULT_REPORT_SECTIONS];
  }

  const tokens = Array.isArray(raw)
    ? raw.flatMap((v) => String(v).split(","))
    : String(raw).split(",");

  const cleaned = tokens
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  if (cleaned.length === 0) {
    return [...DEFAULT_REPORT_SECTIONS];
  }

  const deduped: ReportSection[] = [];
  for (const item of cleaned) {
    if (!sectionSet.has(item)) {
      // Let Zod reject invalid tokens downstream
      return cleaned as ReportSection[];
    }
    if (!deduped.includes(item as ReportSection)) {
      deduped.push(item as ReportSection);
    }
  }
  return deduped;
}

export const reportQuerySchema = z
  .object({
    preset: z.enum(ANALYTICS_PRESETS).default("all"),
    from: analyticsQuerySchema.shape.from,
    to: analyticsQuerySchema.shape.to,
    currency: analyticsQuerySchema.shape.currency,
    sections: z
      .unknown()
      .optional()
      .transform(parseSectionsInput)
      .pipe(
        z
          .array(z.enum(REPORT_SECTIONS))
          .min(1, "Select at least one report section"),
      ),
    tariffId: uuidSchema.optional(),
    targetDays: z.coerce.number().int().min(7).max(90).default(30),
    format: z.enum(["pdf", "json"]).default("pdf"),
  })
  .refine((data) => !data.from || !data.to || data.to >= data.from, {
    message: "End date must not precede start date",
    path: ["to"],
  });

export type ReportQueryInput = z.infer<typeof reportQuerySchema>;
