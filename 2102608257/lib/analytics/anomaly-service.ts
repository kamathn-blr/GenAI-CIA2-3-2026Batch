import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ANOMALY_ALGORITHM_VERSION,
  detectAnomalies,
  type AnomalyEvidence,
  type AnomalySufficiency,
} from "@/lib/analytics/anomaly-detection";
import { toFiniteNumber } from "@/lib/billing/money";
import { syncAnomalyNotificationsForUser } from "@/lib/notifications/notification-service";
import {
  anomalyListQuerySchema,
  anomalyStatusUpdateSchema,
  type AnomalyListQuery,
} from "@/lib/validation/anomalies";
import type {
  AnomalyEventRow,
  AnomalyStatus,
  BillRow,
  Database,
  Json,
} from "@/types/database";

export class AnomalyNotFoundError extends Error {
  constructor(message = "Anomaly event not found") {
    super(message);
    this.name = "AnomalyNotFoundError";
  }
}

export class AnomalyValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AnomalyValidationError";
  }
}

export interface ParsedAnomalyEvent extends Omit<AnomalyEventRow, "evidence"> {
  evidence: AnomalyEvidence;
}

export interface AnomalyListResult {
  anomalies: ParsedAnomalyEvent[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  openCount: number;
  sufficiency: AnomalySufficiency;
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

function normalizeAnomalyRow(row: AnomalyEventRow): ParsedAnomalyEvent {
  return {
    ...row,
    observed_value: toFiniteNumber(row.observed_value),
    baseline_value: toFiniteNumber(row.baseline_value),
    deviation_percent: toFiniteNumber(row.deviation_percent),
    evidence: row.evidence as unknown as AnomalyEvidence,
  };
}

function findingKey(
  billId: string | null,
  ruleId: string,
  version: string,
): string {
  return `${billId ?? "none"}::${ruleId}::${version}`;
}

/**
 * Deterministically recomputes and persists anomaly_events for all verified bills of userId.
 * Preserves acknowledged/dismissed status when the underlying finding is unchanged.
 */
export async function recomputeAnomaliesForUser(
  supabase: SupabaseClient<Database>,
  userId: string,
  preloadedBills?: readonly BillRow[],
): Promise<{
  findingsCount: number;
  sufficiency: AnomalySufficiency;
}> {
  const [billRes, existingRes] = await Promise.all([
    preloadedBills
      ? Promise.resolve({ data: preloadedBills, error: null })
      : supabase.from("bills").select("*").eq("user_id", userId),
    supabase.from("anomaly_events").select("*").eq("user_id", userId),
  ]);

  if (billRes.error) {
    throw new Error(
      `Failed to fetch bills for anomaly detection: ${billRes.error.message}`,
    );
  }
  if (existingRes.error) {
    throw new Error(
      `Failed to fetch existing anomalies: ${existingRes.error.message}`,
    );
  }

  const normalizedBills = (billRes.data ?? []).map(normalizeBillRow);
  const detection = detectAnomalies(normalizedBills);
  const existingData = existingRes.data;

  const existingByKey = new Map<string, ParsedAnomalyEvent>();
  for (const row of existingData ?? []) {
    const norm = normalizeAnomalyRow(row);
    existingByKey.set(
      findingKey(norm.bill_id, norm.rule_id, norm.algorithm_version),
      norm,
    );
  }

  const activeKeys = new Set<string>();
  const toInsert: Array<Database["public"]["Tables"]["anomaly_events"]["Insert"]> = [];
  const toUpsert: Array<Database["public"]["Tables"]["anomaly_events"]["Insert"]> = [];
  const unchangedOpenRows: AnomalyEventRow[] = [];

  for (const finding of detection.findings) {
    const key = findingKey(
      finding.billId,
      finding.ruleId,
      finding.algorithmVersion,
    );
    activeKeys.add(key);

    const existing = existingByKey.get(key);
    if (!existing) {
      toInsert.push({
        user_id: userId,
        bill_id: finding.billId,
        metric: finding.metric,
        observed_value: finding.observedValue,
        baseline_value: finding.baselineValue,
        deviation_percent: finding.deviationPercent,
        severity: finding.severity,
        rule_id: finding.ruleId,
        algorithm_version: finding.algorithmVersion,
        evidence: finding.evidence as unknown as Json,
        status: "open",
      });
    } else {
      const unchangedMetrics =
        existing.observed_value === finding.observedValue &&
        existing.baseline_value === finding.baselineValue &&
        existing.deviation_percent === finding.deviationPercent &&
        existing.severity === finding.severity;
      const unchangedEvidence =
        JSON.stringify(existing.evidence) === JSON.stringify(finding.evidence);

      if (unchangedMetrics && unchangedEvidence) {
        if (existing.status === "open") {
          unchangedOpenRows.push({
            ...existing,
            evidence: existing.evidence as unknown as Json,
          });
        }
        continue;
      }

      const nextStatus: AnomalyStatus = unchangedMetrics
        ? existing.status
        : "open";
      toUpsert.push({
        id: existing.id,
        user_id: userId,
        bill_id: finding.billId,
        metric: finding.metric,
        observed_value: finding.observedValue,
        baseline_value: finding.baselineValue,
        deviation_percent: finding.deviationPercent,
        severity: finding.severity,
        rule_id: finding.ruleId,
        algorithm_version: finding.algorithmVersion,
        evidence: finding.evidence as unknown as Json,
        status: nextStatus,
      });
    }
  }

  const staleIds = Array.from(existingByKey.entries())
    .filter(([key]) => !activeKeys.has(key))
    .map(([, row]) => row.id);

  if (staleIds.length > 0) {
    const { error: deleteError } = await supabase
      .from("anomaly_events")
      .delete()
      .eq("user_id", userId)
      .in("id", staleIds);

    if (deleteError) {
      throw new Error(`Failed to remove stale anomalies: ${deleteError.message}`);
    }
  }

  if (toInsert.length > 0) {
    const { error: insertError } = await supabase
      .from("anomaly_events")
      .insert(toInsert);

    if (insertError) {
      throw new Error(`Failed to persist anomalies: ${insertError.message}`);
    }
  }

  if (toUpsert.length > 0) {
    const anomalyTable = supabase.from("anomaly_events") as unknown as {
      upsert?: (
        rows: Array<Database["public"]["Tables"]["anomaly_events"]["Insert"]>,
        opts?: { onConflict?: string },
      ) => PromiseLike<{ error: { message: string } | null }>;
    };

    if (typeof anomalyTable.upsert === "function") {
      const { error: upsertError } = await anomalyTable.upsert(toUpsert, {
        onConflict: "id",
      });
      if (upsertError) {
        throw new Error(`Failed to update anomalies: ${upsertError.message}`);
      }
    } else {
      const results = await Promise.all(
        toUpsert.map((item) =>
          supabase
            .from("anomaly_events")
            .update({
              observed_value: item.observed_value,
              baseline_value: item.baseline_value,
              deviation_percent: item.deviation_percent,
              severity: item.severity,
              evidence: item.evidence,
              status: item.status,
            })
            .eq("id", item.id!)
            .eq("user_id", userId),
        ),
      );
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) {
        throw new Error(`Failed to update anomaly: ${firstErr.message}`);
      }
    }
  }

  // Idempotently generate in-app notifications only when anomalies were inserted or changed
  if (toInsert.length > 0 || toUpsert.length > 0) {
    try {
      const { data: currentAnomalies } = await supabase
        .from("anomaly_events")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "open");
      if (currentAnomalies && currentAnomalies.length > 0) {
        await syncAnomalyNotificationsForUser(supabase, userId, currentAnomalies);
      }
    } catch {
      // Non-fatal if notifications migration is not yet applied or mocked out
    }
  } else if (unchangedOpenRows.length > 0) {
    try {
      await syncAnomalyNotificationsForUser(supabase, userId, unchangedOpenRows);
    } catch {
      // Non-fatal if notifications migration is not yet applied or mocked out
    }
  }

  return {
    findingsCount: detection.findings.length,
    sufficiency: detection.sufficiency,
  };
}

/**
 * Safely triggers anomaly recomputation after bill mutations without blocking
 * if the anomaly_events table is not yet migrated or mocked in isolated tests.
 */
export async function safeRecomputeAnomaliesOnBillChange(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  try {
    await recomputeAnomaliesForUser(supabase, userId);
  } catch {
    // Do not break bill creation/editing if anomaly table migration is pending
  }
}

export async function listAnomalies(
  supabase: SupabaseClient<Database>,
  userId: string,
  rawQuery: Partial<AnomalyListQuery> = {},
  preloadedBills?: readonly BillRow[],
): Promise<AnomalyListResult> {
  const parsed = anomalyListQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new AnomalyValidationError(
      parsed.error.issues.map((i) => i.message).join("; "),
    );
  }

  const { status, severity, page, pageSize } = parsed.data;
  const rangeStart = (page - 1) * pageSize;
  const rangeEnd = rangeStart + pageSize - 1;

  let query = supabase
    .from("anomaly_events")
    .select("*", { count: "exact" })
    .eq("user_id", userId);

  if (status !== "all") {
    query = query.eq("status", status);
  }
  if (severity !== "all") {
    query = query.eq("severity", severity);
  }

  const [{ data: billData }, { count: openCountRaw }, { data, error, count }] =
    await Promise.all([
      preloadedBills
        ? Promise.resolve({ data: preloadedBills })
        : supabase.from("bills").select("*").eq("user_id", userId),
      supabase
        .from("anomaly_events")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("status", "open"),
      query.order("created_at", { ascending: false }).range(rangeStart, rangeEnd),
    ]);

  const sufficiency = detectAnomalies(
    (billData ?? []).map(normalizeBillRow),
  ).sufficiency;

  if (error) {
    throw new Error(`Failed to fetch anomaly events: ${error.message}`);
  }

  const total = count ?? 0;
  return {
    anomalies: (data ?? []).map(normalizeAnomalyRow),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
    openCount: openCountRaw ?? 0,
    sufficiency: {
      ...sufficiency,
      notes:
        sufficiency.notes.length > 0
          ? sufficiency.notes
          : [
              `Anomaly engine v${ANOMALY_ALGORITHM_VERSION} active across ${sufficiency.verifiedBillCount} verified bills.`,
            ],
    },
  };
}

export async function getAnomalyById(
  supabase: SupabaseClient<Database>,
  userId: string,
  anomalyId: string,
): Promise<ParsedAnomalyEvent | null> {
  const { data, error } = await supabase
    .from("anomaly_events")
    .select("*")
    .eq("id", anomalyId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch anomaly event: ${error.message}`);
  }

  return data ? normalizeAnomalyRow(data) : null;
}

export async function updateAnomalyStatus(
  supabase: SupabaseClient<Database>,
  userId: string,
  anomalyId: string,
  rawStatus: unknown,
): Promise<ParsedAnomalyEvent> {
  const parsed = anomalyStatusUpdateSchema.safeParse({ status: rawStatus });
  if (!parsed.success) {
    throw new AnomalyValidationError("Invalid anomaly status.");
  }

  const nextStatus: AnomalyStatus = parsed.data.status;
  const { data, error } = await supabase
    .from("anomaly_events")
    .update({ status: nextStatus })
    .eq("id", anomalyId)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to update anomaly status: ${error.message}`);
  }

  if (!data) {
    throw new AnomalyNotFoundError();
  }

  return normalizeAnomalyRow(data);
}
