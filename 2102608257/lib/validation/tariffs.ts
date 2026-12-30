import { z } from "zod";
import { roundDecimal } from "@/lib/billing/money";
import { isoDateSchema } from "@/lib/validation/bills";

const optionalIsoDate = z
  .union([z.string(), z.null(), z.undefined()])
  .optional()
  .transform((val) => {
    if (!val) return null;
    const trimmed = val.trim();
    return trimmed === "" ? null : trimmed;
  })
  .refine(
    (val) => val === null || isoDateSchema.safeParse(val).success,
    "Enter a valid date (YYYY-MM-DD)",
  );

const nonNegativeNumber = (decimals: number, label: string, max?: number) =>
  z
    .union([z.number(), z.string()])
    .transform((val, ctx) => {
      const n =
        typeof val === "string" ? (val.trim() === "" ? NaN : Number(val)) : val;
      if (!Number.isFinite(n)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} must be a valid number`,
        });
        return z.NEVER;
      }
      return n;
    })
    .refine((n) => n >= 0, {
      message: `${label} must be zero or greater`,
    })
    .refine((n) => max === undefined || n <= max, {
      message: `${label} must be ${max} or less`,
    })
    .transform((n) => roundDecimal(n, decimals));

export const tariffSlabInputSchema = z
  .object({
    min_kwh: nonNegativeNumber(3, "Slab lower bound (kWh)"),
    max_kwh: z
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
              message: "Slab upper bound must be a valid number",
            });
            return z.NEVER;
          }
          return roundDecimal(parsed, 3);
        }
        if (!Number.isFinite(val)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Slab upper bound must be a valid number",
          });
          return z.NEVER;
        }
        return roundDecimal(val, 3);
      }),
    rate_per_kwh: nonNegativeNumber(4, "Rate per kWh"),
  })
  .refine((s) => s.max_kwh === null || s.max_kwh > s.min_kwh, {
    message: "Slab upper bound must be greater than lower bound",
    path: ["max_kwh"],
  });

export const tariffProfileInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Tariff name is required")
      .max(120, "Tariff name must be 120 characters or fewer"),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code (e.g. INR)"),
    fixed_charge: nonNegativeNumber(2, "Fixed charge").default(0),
    additional_charge_flat: nonNegativeNumber(
      2,
      "Additional flat charge",
    ).default(0),
    additional_charge_percent: nonNegativeNumber(
      3,
      "Additional percentage charge",
      100,
    ).default(0),
    slab_mode: z.enum(["progressive", "flat"]),
    effective_from: optionalIsoDate,
    effective_to: optionalIsoDate,
    is_default: z.boolean().optional().default(false),
    slabs: z
      .array(tariffSlabInputSchema)
      .min(1, "At least one slab is required")
      .max(20, "At most 20 slabs are supported"),
  })
  .refine(
    (data) =>
      !data.effective_from ||
      !data.effective_to ||
      data.effective_to >= data.effective_from,
    {
      message: "Effective end date must not precede start date",
      path: ["effective_to"],
    },
  )
  .superRefine((data, ctx) => {
    const slabs = data.slabs;
    if (slabs.length === 0) return;

    if (slabs[0].min_kwh !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "The first slab must start at 0 kWh",
        path: ["slabs", 0, "min_kwh"],
      });
    }

    for (let i = 0; i < slabs.length; i++) {
      const slab = slabs[i];
      const isLast = i === slabs.length - 1;

      if (!isLast && slab.max_kwh === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Only the final slab may be open-ended",
          path: ["slabs", i, "max_kwh"],
        });
      }

      if (isLast && slab.max_kwh !== null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "The final slab must be open-ended (leave upper bound blank)",
          path: ["slabs", i, "max_kwh"],
        });
      }

      if (i > 0) {
        const prev = slabs[i - 1];
        if (prev.max_kwh !== null && slab.min_kwh !== prev.max_kwh) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Slab ${i + 1} must start at ${prev.max_kwh} kWh with no gaps or overlaps`,
            path: ["slabs", i, "min_kwh"],
          });
        }
      }
    }
  });

export type TariffSlabInput = z.infer<typeof tariffSlabInputSchema>;
export type TariffProfileInput = z.infer<typeof tariffProfileInputSchema>;
