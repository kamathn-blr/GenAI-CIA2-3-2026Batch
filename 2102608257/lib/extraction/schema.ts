import { z } from "zod";
import { roundDecimal } from "@/lib/billing/money";

const nullableIsoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((val) => {
    const [y, m, d] = val.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  })
  .nullable()
  .catch(null);

const nullableNonNegativeNumber = (decimals: number) =>
  z
    .number()
    .finite()
    .nonnegative()
    .transform((n) => roundDecimal(n, decimals))
    .nullable()
    .catch(null);

export const extractedBillFieldsSchema = z.object({
  provider_name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .nullable()
    .catch(null),
  billing_period_start: nullableIsoDate,
  billing_period_end: nullableIsoDate,
  units_consumed_kwh: nullableNonNegativeNumber(3),
  total_amount: nullableNonNegativeNumber(2),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/)
    .nullable()
    .catch(null),
  previous_meter_reading: nullableNonNegativeNumber(3),
  current_meter_reading: nullableNonNegativeNumber(3),
  due_date: nullableIsoDate,
  notes: z.string().trim().max(500).nullable().catch(null),
});

export type ExtractedBillFields = z.infer<typeof extractedBillFieldsSchema>;

export type ExtractedFieldKey = keyof ExtractedBillFields;

export const CORE_REQUIRED_EXTRACTION_FIELDS: readonly ExtractedFieldKey[] = [
  "provider_name",
  "billing_period_start",
  "billing_period_end",
  "units_consumed_kwh",
  "total_amount",
  "currency",
];

export type FieldConfidenceMap = Record<ExtractedFieldKey, number>;

export const fieldConfidenceSchema = z.object({
  provider_name: z.number().min(0).max(1),
  billing_period_start: z.number().min(0).max(1),
  billing_period_end: z.number().min(0).max(1),
  units_consumed_kwh: z.number().min(0).max(1),
  total_amount: z.number().min(0).max(1),
  currency: z.number().min(0).max(1),
  previous_meter_reading: z.number().min(0).max(1),
  current_meter_reading: z.number().min(0).max(1),
  due_date: z.number().min(0).max(1),
  notes: z.number().min(0).max(1),
});

export interface NormalizedExtractionResult {
  fields: ExtractedBillFields;
  confidence: FieldConfidenceMap;
  overallConfidence: number;
  parserName: string;
  parserVersion: string;
  warnings: string[];
}

export function createEmptyExtractedFields(): ExtractedBillFields {
  return {
    provider_name: null,
    billing_period_start: null,
    billing_period_end: null,
    units_consumed_kwh: null,
    total_amount: null,
    currency: null,
    previous_meter_reading: null,
    current_meter_reading: null,
    due_date: null,
    notes: null,
  };
}

export function createZeroConfidenceMap(): FieldConfidenceMap {
  return {
    provider_name: 0,
    billing_period_start: 0,
    billing_period_end: 0,
    units_consumed_kwh: 0,
    total_amount: 0,
    currency: 0,
    previous_meter_reading: 0,
    current_meter_reading: 0,
    due_date: 0,
    notes: 0,
  };
}

export function computeOverallConfidence(confidence: FieldConfidenceMap): number {
  const sum = CORE_REQUIRED_EXTRACTION_FIELDS.reduce(
    (acc, key) => acc + confidence[key],
    0,
  );
  return roundDecimal(sum / CORE_REQUIRED_EXTRACTION_FIELDS.length, 2);
}

/**
 * Checks whether all core required bill fields are present with sufficient confidence
 * and satisfy date/reading ordering invariants.
 */
export function isExtractionSufficientlyComplete(
  result: NormalizedExtractionResult,
  minFieldConfidence = 0.65,
): boolean {
  const { fields, confidence } = result;
  for (const key of CORE_REQUIRED_EXTRACTION_FIELDS) {
    if (fields[key] === null || confidence[key] < minFieldConfidence) {
      return false;
    }
  }

  if (
    fields.billing_period_start &&
    fields.billing_period_end &&
    fields.billing_period_end < fields.billing_period_start
  ) {
    return false;
  }

  return true;
}

export function getFieldConfidenceBadge(
  value: unknown,
  score: number,
): "high" | "uncertain" | "missing" {
  if (value === null || value === undefined || value === "") {
    return "missing";
  }
  return score >= 0.75 ? "high" : "uncertain";
}
