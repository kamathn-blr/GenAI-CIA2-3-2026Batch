import type { SupabaseClient } from "@supabase/supabase-js";
import type { AnomalyEvidence } from "@/lib/analytics/anomaly-detection";
import type { AnomalyEventRow, Database, NotificationRow } from "@/types/database";

export class NotificationNotFoundError extends Error {
  constructor(message = "Notification not found") {
    super(message);
    this.name = "NotificationNotFoundError";
  }
}

export interface NotificationListResult {
  notifications: NotificationRow[];
  unreadCount: number;
}

export function buildAnomalyNotificationDedupKey(input: {
  billId: string | null;
  ruleId: string;
  algorithmVersion: string;
  severity: string;
}): string {
  return `anomaly:${input.billId ?? "none"}:${input.ruleId}:${input.algorithmVersion}:${input.severity}`;
}

/**
 * Idempotently creates in-app notifications for open anomaly events without duplicating existing alerts.
 */
export async function syncAnomalyNotificationsForUser(
  supabase: SupabaseClient<Database>,
  userId: string,
  anomalies: readonly AnomalyEventRow[],
): Promise<{ createdCount: number }> {
  const openAnomalies = anomalies.filter((a) => a.status === "open");
  if (openAnomalies.length === 0) {
    return { createdCount: 0 };
  }

  const { data: existingRows, error: fetchError } = await supabase
    .from("notifications")
    .select("deduplication_key")
    .eq("user_id", userId);

  if (fetchError) {
    throw new Error(`Failed to inspect existing notifications: ${fetchError.message}`);
  }

  const existingKeys = new Set(
    (existingRows ?? []).map((r) => r.deduplication_key),
  );

  const toInsert: Array<Database["public"]["Tables"]["notifications"]["Insert"]> = [];
  for (const anomaly of openAnomalies) {
    const dedupKey = buildAnomalyNotificationDedupKey({
      billId: anomaly.bill_id,
      ruleId: anomaly.rule_id,
      algorithmVersion: anomaly.algorithm_version,
      severity: anomaly.severity,
    });

    if (existingKeys.has(dedupKey)) {
      continue;
    }
    existingKeys.add(dedupKey);

    const evidence = anomaly.evidence as unknown as Partial<AnomalyEvidence>;
    const provider = evidence.providerName ?? "Electricity bill";
    const period =
      evidence.billPeriodStart && evidence.billPeriodEnd
        ? `${evidence.billPeriodStart} to ${evidence.billPeriodEnd}`
        : "recent period";

    toInsert.push({
      user_id: userId,
      event_type: "anomaly_detected",
      title: `Unusual usage (${anomaly.severity} severity) — ${provider}`,
      message: `${period}: daily average ${anomaly.observed_value} kWh/day (+${anomaly.deviation_percent}% vs baseline ${anomaly.baseline_value} kWh/day).`,
      related_entity_type: "anomaly_event",
      related_entity_id: anomaly.id,
      deduplication_key: dedupKey,
    });
  }

  if (toInsert.length === 0) {
    return { createdCount: 0 };
  }

  const { error: insertError } = await supabase
    .from("notifications")
    .insert(toInsert);

  if (insertError) {
    // Handle race condition gracefully on unique (user_id, deduplication_key)
    if (!insertError.message.toLowerCase().includes("duplicate")) {
      throw new Error(`Failed to create notifications: ${insertError.message}`);
    }
    return { createdCount: 0 };
  }

  return { createdCount: toInsert.length };
}

export async function listNotifications(
  supabase: SupabaseClient<Database>,
  userId: string,
  options: { unreadOnly?: boolean; limit?: number } = {},
): Promise<NotificationListResult> {
  const limit = Math.min(100, Math.max(1, options.limit ?? 25));

  const { count: unreadCountRaw } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);

  let query = supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId);

  if (options.unreadOnly) {
    query = query.is("read_at", null);
  }

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Failed to load notifications: ${error.message}`);
  }

  return {
    notifications: data ?? [],
    unreadCount: unreadCountRaw ?? 0,
  };
}

export async function markNotificationReadState(
  supabase: SupabaseClient<Database>,
  userId: string,
  notificationId: string,
  read: boolean,
): Promise<NotificationRow> {
  const nextReadAt = read ? new Date().toISOString() : null;
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: nextReadAt })
    .eq("id", notificationId)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to update notification: ${error.message}`);
  }

  if (!data) {
    throw new NotificationNotFoundError();
  }

  return data;
}

export async function markAllNotificationsRead(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<{ updatedCount: number }> {
  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("read_at", null)
    .select("id");

  if (error) {
    throw new Error(`Failed to mark notifications read: ${error.message}`);
  }

  return { updatedCount: data?.length ?? 0 };
}
