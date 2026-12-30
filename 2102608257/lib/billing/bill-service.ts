import type { SupabaseClient } from "@supabase/supabase-js";
import { safeRecomputeAnomaliesOnBillChange } from "@/lib/analytics/anomaly-service";
import { toFiniteNumber } from "@/lib/billing/money";
import {
  billInputSchema,
  billListQuerySchema,
  billUpdateSchema,
  type BillInput,
  type BillListQuery,
  type BillPatchInput,
} from "@/lib/validation/bills";
import type { BillRow, Database } from "@/types/database";

export interface DuplicateBillWarning {
  existingBillId: string;
  providerName: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  unitsConsumedKwh: number;
  totalAmount: number;
  currency: string;
  reason: string;
}

export interface BillMutationResult {
  bill: BillRow;
  warnings: DuplicateBillWarning[];
}

export interface BillListResult {
  bills: BillRow[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export class BillNotFoundError extends Error {
  constructor(message = "Bill not found") {
    super(message);
    this.name = "BillNotFoundError";
  }
}

export class BillValidationError extends Error {
  details: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    details: Array<{ field: string; message: string }> = [],
  ) {
    super(message);
    this.name = "BillValidationError";
    this.details = details;
  }
}

function normalizeBillRow(row: BillRow): BillRow {
  return {
    ...row,
    units_consumed_kwh: toFiniteNumber(row.units_consumed_kwh),
    total_amount: toFiniteNumber(row.total_amount),
    previous_meter_reading:
      row.previous_meter_reading === null
        ? null
        : toFiniteNumber(row.previous_meter_reading),
    current_meter_reading:
      row.current_meter_reading === null
        ? null
        : toFiniteNumber(row.current_meter_reading),
  };
}

function periodsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart <= bEnd && aEnd >= bStart;
}

/**
 * Checks whether an existing verified/review bill for the same user looks like a potential duplicate.
 */
export async function findDuplicateBillWarnings(
  supabase: SupabaseClient<Database>,
  userId: string,
  candidate: Pick<
    BillInput,
    | "provider_name"
    | "billing_period_start"
    | "billing_period_end"
    | "units_consumed_kwh"
    | "total_amount"
  >,
  excludeBillId?: string,
): Promise<DuplicateBillWarning[]> {
  const { data, error } = await supabase
    .from("bills")
    .select("*")
    .eq("user_id", userId)
    .lte("billing_period_start", candidate.billing_period_end)
    .gte("billing_period_end", candidate.billing_period_start);

  if (error || !data) {
    return [];
  }

  const candidateProvider = candidate.provider_name.trim().toLowerCase();
  const warnings: DuplicateBillWarning[] = [];

  for (const raw of data) {
    if (excludeBillId && raw.id === excludeBillId) continue;
    const row = normalizeBillRow(raw);

    if (
      !periodsOverlap(
        row.billing_period_start,
        row.billing_period_end,
        candidate.billing_period_start,
        candidate.billing_period_end,
      )
    ) {
      continue;
    }

    const sameExactPeriod =
      row.billing_period_start === candidate.billing_period_start &&
      row.billing_period_end === candidate.billing_period_end;
    const sameProvider =
      row.provider_name.trim().toLowerCase() === candidateProvider;
    const sameMetrics =
      row.units_consumed_kwh === candidate.units_consumed_kwh &&
      row.total_amount === candidate.total_amount;

    if (sameProvider || sameMetrics || sameExactPeriod) {
      const reason =
        sameExactPeriod && sameProvider
          ? "Same provider and identical billing period dates already exist."
          : sameProvider
            ? "Overlapping billing period for the same electricity provider."
            : sameMetrics
              ? "Overlapping period with identical consumption and billed amount."
              : "A bill with identical billing period dates already exists.";

      warnings.push({
        existingBillId: row.id,
        providerName: row.provider_name,
        billingPeriodStart: row.billing_period_start,
        billingPeriodEnd: row.billing_period_end,
        unitsConsumedKwh: row.units_consumed_kwh,
        totalAmount: row.total_amount,
        currency: row.currency,
        reason,
      });
    }
  }

  return warnings;
}

/**
 * Loads all bills owned by the user in a single query ordered newest-first.
 * Used by composed views/services (Dashboard, Reports, Assistant) to avoid repeated table scans.
 */
export async function listAllUserBills(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<BillRow[]> {
  const { data, error } = await supabase
    .from("bills")
    .select("*")
    .eq("user_id", userId)
    .order("billing_period_end", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to load bills: ${error.message}`);
  }

  return (data ?? []).map(normalizeBillRow);
}

/**
 * Lists bills owned by the authenticated user with filters and pagination.
 */
export async function listBills(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawQuery: Partial<BillListQuery> = {},
): Promise<BillListResult> {
  const parsed = billListQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new BillValidationError(
      "Invalid bill filter parameters",
      parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  const { page, pageSize, status, provider, from, to } = parsed.data;
  const rangeStart = (page - 1) * pageSize;
  const rangeEnd = rangeStart + pageSize - 1;

  let query = supabase
    .from("bills")
    .select("*", { count: "exact" })
    .eq("user_id", userId);

  if (status !== "all") {
    query = query.eq("verification_status", status);
  }

  if (provider) {
    query = query.ilike("provider_name", `%${provider}%`);
  }

  if (from) {
    query = query.gte("billing_period_end", from);
  }

  if (to) {
    query = query.lte("billing_period_start", to);
  }

  const { data, error, count } = await query
    .order("billing_period_end", { ascending: false })
    .order("created_at", { ascending: false })
    .range(rangeStart, rangeEnd);

  if (error) {
    throw new Error(`Failed to load bills: ${error.message}`);
  }

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    bills: (data ?? []).map(normalizeBillRow),
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
    },
  };
}

/**
 * Fetches a single bill owned by userId, or returns null when absent or unauthorized.
 */
export async function getBillById(
  supabase: SupabaseClient<Database>,
  userId: string,
  billId: string,
): Promise<BillRow | null> {
  const { data, error } = await supabase
    .from("bills")
    .select("*")
    .eq("id", billId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch bill: ${error.message}`);
  }

  return data ? normalizeBillRow(data) : null;
}

/**
 * Creates a verified manual bill record for userId and checks for potential duplicates.
 */
export async function createManualBill(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawInput: unknown,
  options?: {
    skipDuplicateCheck?: boolean;
    skipAnomalyRecompute?: boolean;
  },
): Promise<BillMutationResult> {
  const parsed = billInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new BillValidationError(
      "Invalid bill data",
      parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  const input = parsed.data;
  const warnings = options?.skipDuplicateCheck
    ? []
    : await findDuplicateBillWarnings(supabase, userId, input);

  const { data, error } = await supabase
    .from("bills")
    .insert({
      user_id: userId,
      provider_name: input.provider_name,
      billing_period_start: input.billing_period_start,
      billing_period_end: input.billing_period_end,
      units_consumed_kwh: input.units_consumed_kwh,
      total_amount: input.total_amount,
      currency: input.currency,
      previous_meter_reading: input.previous_meter_reading,
      current_meter_reading: input.current_meter_reading,
      due_date: input.due_date,
      source_type: "manual",
      verification_status: "verified",
      notes: input.notes,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(`Failed to create bill: ${error?.message ?? "unknown error"}`);
  }

  if (!options?.skipAnomalyRecompute) {
    await safeRecomputeAnomaliesOnBillChange(supabase, userId);
  }

  return {
    bill: normalizeBillRow(data),
    warnings,
  };
}

/**
 * Updates an owned bill after validating merged cross-field constraints and checking duplicates.
 */
export async function updateBill(
  supabase: SupabaseClient<Database>,
  userId: string,
  billId: string,
  rawPatch: unknown,
): Promise<BillMutationResult> {
  const parsedPatch = billUpdateSchema.safeParse(rawPatch);
  if (!parsedPatch.success) {
    throw new BillValidationError(
      "Invalid bill update payload",
      parsedPatch.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  const existing = await getBillById(supabase, userId, billId);
  if (!existing) {
    throw new BillNotFoundError();
  }

  const patch: BillPatchInput = parsedPatch.data;
  const mergedCandidate = {
    provider_name: patch.provider_name ?? existing.provider_name,
    billing_period_start:
      patch.billing_period_start ?? existing.billing_period_start,
    billing_period_end: patch.billing_period_end ?? existing.billing_period_end,
    units_consumed_kwh: patch.units_consumed_kwh ?? existing.units_consumed_kwh,
    total_amount: patch.total_amount ?? existing.total_amount,
    currency: patch.currency ?? existing.currency,
    previous_meter_reading:
      patch.previous_meter_reading !== undefined
        ? patch.previous_meter_reading
        : existing.previous_meter_reading,
    current_meter_reading:
      patch.current_meter_reading !== undefined
        ? patch.current_meter_reading
        : existing.current_meter_reading,
    due_date: patch.due_date !== undefined ? patch.due_date : existing.due_date,
    notes: patch.notes !== undefined ? patch.notes : existing.notes,
  };

  const validatedMerged = billInputSchema.safeParse(mergedCandidate);
  if (!validatedMerged.success) {
    throw new BillValidationError(
      "Invalid merged bill state",
      validatedMerged.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  const valid = validatedMerged.data;
  const warnings = await findDuplicateBillWarnings(
    supabase,
    userId,
    valid,
    billId,
  );

  const { data, error } = await supabase
    .from("bills")
    .update({
      provider_name: valid.provider_name,
      billing_period_start: valid.billing_period_start,
      billing_period_end: valid.billing_period_end,
      units_consumed_kwh: valid.units_consumed_kwh,
      total_amount: valid.total_amount,
      currency: valid.currency,
      previous_meter_reading: valid.previous_meter_reading,
      current_meter_reading: valid.current_meter_reading,
      due_date: valid.due_date,
      notes: valid.notes,
    })
    .eq("id", billId)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to update bill: ${error.message}`);
  }

  if (!data) {
    throw new BillNotFoundError();
  }

  await safeRecomputeAnomaliesOnBillChange(supabase, userId);

  return {
    bill: normalizeBillRow(data),
    warnings,
  };
}

/**
 * Deletes an owned bill record. Throws BillNotFoundError when missing or owned by another user.
 */
export async function deleteBill(
  supabase: SupabaseClient<Database>,
  userId: string,
  billId: string,
): Promise<{ deleted: true; id: string }> {
  const { data, error } = await supabase
    .from("bills")
    .delete()
    .eq("id", billId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to delete bill: ${error.message}`);
  }

  if (!data) {
    throw new BillNotFoundError();
  }

  await safeRecomputeAnomaliesOnBillChange(supabase, userId);

  return { deleted: true, id: data.id };
}
