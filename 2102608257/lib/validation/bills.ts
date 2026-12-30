import { z } from "zod";
import { roundDecimal } from "@/lib/billing/money";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export const isoDateSchema = z
  .string()
  .trim()
  .refine(isValidIsoDate, "Enter a valid date (YYYY-MM-DD)");

const optionalIsoDateSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .optional()
  .transform((val) => {
    if (val === undefined || val === null) return null;
    const trimmed = val.trim();
    return trimmed === "" ? null : trimmed;
  })
  .refine(
    (val) => val === null || isValidIsoDate(val),
    "Enter a valid date (YYYY-MM-DD)",
  );

const optionalNonNegativeDecimal = (decimals: number, label: string) =>
  z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === null) return null;
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed === "") return null;
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${label} must be a valid number`,
          });
          return z.NEVER;
        }
        return parsed;
      }
      if (!Number.isFinite(val)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} must be a valid number`,
        });
        return z.NEVER;
      }
      return val;
    })
    .refine((val) => val === null || val >= 0, {
      message: `${label} must be zero or greater`,
    })
    .transform((val) => (val === null ? null : roundDecimal(val, decimals)));

const requiredNonNegativeDecimal = (decimals: number, label: string) =>
  z
    .union([z.number(), z.string()])
    .transform((val, ctx) => {
      const num =
        typeof val === "string" ? (val.trim() === "" ? NaN : Number(val)) : val;
      if (!Number.isFinite(num)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} must be a valid number`,
        });
        return z.NEVER;
      }
      return num;
    })
    .refine((val) => val >= 0, {
      message: `${label} must be zero or greater`,
    })
    .transform((val) => roundDecimal(val, decimals));

export const billInputSchema = z
  .object({
    provider_name: z
      .string()
      .trim()
      .min(1, "Electricity provider name is required")
      .max(120, "Provider name must be 120 characters or fewer"),
    billing_period_start: isoDateSchema,
    billing_period_end: isoDateSchema,
    units_consumed_kwh: requiredNonNegativeDecimal(3, "Consumption (kWh)"),
    total_amount: requiredNonNegativeDecimal(2, "Total amount"),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code (e.g. INR)"),
    previous_meter_reading: optionalNonNegativeDecimal(
      3,
      "Previous meter reading",
    ),
    current_meter_reading: optionalNonNegativeDecimal(
      3,
      "Current meter reading",
    ),
    due_date: optionalIsoDateSchema,
    notes: z
      .union([z.string(), z.null(), z.undefined()])
      .optional()
      .transform((val) => {
        if (val === undefined || val === null) return null;
        const trimmed = val.trim();
        return trimmed === "" ? null : trimmed;
      })
      .refine(
        (val) => val === null || val.length <= 500,
        "Notes must be 500 characters or fewer",
      ),
  })
  .refine((data) => data.billing_period_end >= data.billing_period_start, {
    message: "Billing period end date must not precede start date",
    path: ["billing_period_end"],
  })
  .refine(
    (data) =>
      data.previous_meter_reading === null ||
      data.current_meter_reading === null ||
      data.current_meter_reading >= data.previous_meter_reading,
    {
      message:
        "Current meter reading must be greater than or equal to previous reading",
      path: ["current_meter_reading"],
    },
  );

export const billUpdateSchema = z
  .object({
    provider_name: z
      .string()
      .trim()
      .min(1, "Electricity provider name is required")
      .max(120, "Provider name must be 120 characters or fewer")
      .optional(),
    billing_period_start: isoDateSchema.optional(),
    billing_period_end: isoDateSchema.optional(),
    units_consumed_kwh: requiredNonNegativeDecimal(3, "Consumption (kWh)").optional(),
    total_amount: requiredNonNegativeDecimal(2, "Total amount").optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code (e.g. INR)")
      .optional(),
    previous_meter_reading: optionalNonNegativeDecimal(
      3,
      "Previous meter reading",
    ).optional(),
    current_meter_reading: optionalNonNegativeDecimal(
      3,
      "Current meter reading",
    ).optional(),
    due_date: optionalIsoDateSchema.optional(),
    notes: z
      .union([z.string(), z.null()])
      .transform((val) => {
        if (val === null) return null;
        const trimmed = val.trim();
        return trimmed === "" ? null : trimmed;
      })
      .refine(
        (val) => val === null || val.length <= 500,
        "Notes must be 500 characters or fewer",
      )
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const billListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["all", "verified", "needs_review"]).default("all"),
  provider: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((val) => (val === "" ? undefined : val)),
  from: optionalIsoDateSchema.optional(),
  to: optionalIsoDateSchema.optional(),
});

export const uuidSchema = z.string().uuid("Invalid bill identifier");

export type BillInput = z.infer<typeof billInputSchema>;
export type BillPatchInput = z.infer<typeof billUpdateSchema>;
export type BillListQuery = z.infer<typeof billListQuerySchema>;
