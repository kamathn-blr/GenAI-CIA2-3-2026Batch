import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  AnomalyNotFoundError,
  listAnomalies,
  recomputeAnomaliesForUser,
  updateAnomalyStatus,
} from "@/lib/analytics/anomaly-service";
import {
  createManualBill,
  deleteBill,
  updateBill,
} from "@/lib/billing/bill-service";
import type { AnomalyEventRow, BillRow, Database } from "@/types/database";

function createBillsAndAnomaliesClient(
  billsStore: Map<string, BillRow>,
  anomaliesStore: Map<string, AnomalyEventRow>,
  actingUserId: string | null,
): SupabaseClient<Database> {
  const client = {
    from(table: string) {
      if (table === "bills") {
        return {
          select() {
            const filters: Array<(r: BillRow) => boolean> = [];
            const builder = {
              eq(col: keyof BillRow, val: unknown) {
                filters.push((r) => r[col] === val);
                return builder;
              },
              lte(col: keyof BillRow, val: string) {
                filters.push((r) => String(r[col] ?? "") <= val);
                return builder;
              },
              gte(col: keyof BillRow, val: string) {
                filters.push((r) => String(r[col] ?? "") >= val);
                return builder;
              },
              async maybeSingle() {
                const match = Array.from(billsStore.values())
                  .filter((r) => r.user_id === actingUserId)
                  .find((r) => filters.every((f) => f(r)));
                return { data: match ?? null, error: null };
              },
              then(
                resolve: (res: { data: BillRow[]; error: null }) => void,
              ) {
                const data = Array.from(billsStore.values())
                  .filter((r) => r.user_id === actingUserId)
                  .filter((r) => filters.every((f) => f(r)));
                resolve({ data, error: null });
              },
            };
            return builder;
          },
          insert(payload: Partial<BillRow>) {
            return {
              select() {
                return {
                  async single() {
                    const now = new Date().toISOString();
                    const row: BillRow = {
                      id: crypto.randomUUID(),
                      user_id: actingUserId!,
                      provider_name: payload.provider_name!,
                      billing_period_start: payload.billing_period_start!,
                      billing_period_end: payload.billing_period_end!,
                      units_consumed_kwh: payload.units_consumed_kwh!,
                      total_amount: payload.total_amount!,
                      currency: payload.currency!,
                      previous_meter_reading:
                        payload.previous_meter_reading ?? null,
                      current_meter_reading:
                        payload.current_meter_reading ?? null,
                      due_date: payload.due_date ?? null,
                      source_type: payload.source_type ?? "manual",
                      verification_status:
                        payload.verification_status ?? "verified",
                      source_file_path: payload.source_file_path ?? null,
                      notes: payload.notes ?? null,
                      created_at: now,
                      updated_at: now,
                    };
                    billsStore.set(row.id, row);
                    return { data: row, error: null };
                  },
                };
              },
            };
          },
          update(patch: Partial<BillRow>) {
            const filters: Array<(r: BillRow) => boolean> = [];
            const builder = {
              eq(col: keyof BillRow, val: unknown) {
                filters.push((r) => r[col] === val);
                return builder;
              },
              select() {
                return {
                  async maybeSingle() {
                    const match = Array.from(billsStore.values())
                      .filter((r) => r.user_id === actingUserId)
                      .find((r) => filters.every((f) => f(r)));
                    if (!match) return { data: null, error: null };
                    const updated: BillRow = {
                      ...match,
                      ...patch,
                      updated_at: new Date().toISOString(),
                    };
                    billsStore.set(updated.id, updated);
                    return { data: updated, error: null };
                  },
                };
              },
            };
            return builder;
          },
          delete() {
            const filters: Array<(r: BillRow) => boolean> = [];
            const builder = {
              eq(col: keyof BillRow, val: unknown) {
                filters.push((r) => r[col] === val);
                return builder;
              },
              select() {
                return {
                  async maybeSingle() {
                    const match = Array.from(billsStore.values())
                      .filter((r) => r.user_id === actingUserId)
                      .find((r) => filters.every((f) => f(r)));
                    if (!match) return { data: null, error: null };
                    billsStore.delete(match.id);
                    return { data: { id: match.id }, error: null };
                  },
                };
              },
            };
            return builder;
          },
        };
      }

      if (table === "anomaly_events") {
        return {
          select(_cols?: string, opts?: { count?: string; head?: boolean }) {
            const filters: Array<(r: AnomalyEventRow) => boolean> = [];
            let rangeStart = 0;
            let rangeEnd = Number.MAX_SAFE_INTEGER;
            let ranged = false;

            const apply = () =>
              Array.from(anomaliesStore.values())
                .filter((r) => r.user_id === actingUserId)
                .filter((r) => filters.every((f) => f(r)));

            const builder = {
              eq(col: keyof AnomalyEventRow, val: unknown) {
                filters.push((r) => r[col] === val);
                return builder;
              },
              order() {
                return builder;
              },
              range(start: number, end: number) {
                rangeStart = start;
                rangeEnd = end;
                ranged = true;
                return builder;
              },
              async maybeSingle() {
                const rows = apply();
                return { data: rows[0] ?? null, error: null };
              },
              then(
                resolve: (res: {
                  data: AnomalyEventRow[] | null;
                  count: number | null;
                  error: null;
                }) => void,
              ) {
                const rows = apply();
                if (opts?.head) {
                  resolve({ data: null, count: rows.length, error: null });
                  return;
                }
                const sliced = ranged
                  ? rows.slice(rangeStart, rangeEnd + 1)
                  : rows;
                resolve({
                  data: sliced,
                  count: opts?.count === "exact" ? rows.length : null,
                  error: null,
                });
              },
            };
            return builder;
          },
          insert(
            payload:
              | Array<Partial<AnomalyEventRow>>
              | Partial<AnomalyEventRow>,
          ) {
            const rows = Array.isArray(payload) ? payload : [payload];
            for (const p of rows) {
              const now = new Date().toISOString();
              const row: AnomalyEventRow = {
                id: crypto.randomUUID(),
                user_id: actingUserId!,
                bill_id: p.bill_id ?? null,
                metric: p.metric!,
                observed_value: p.observed_value!,
                baseline_value: p.baseline_value!,
                deviation_percent: p.deviation_percent!,
                severity: p.severity!,
                rule_id: p.rule_id!,
                algorithm_version: p.algorithm_version!,
                evidence: p.evidence!,
                status: p.status ?? "open",
                created_at: now,
                updated_at: now,
              };
              anomaliesStore.set(row.id, row);
            }
            return Promise.resolve({ error: null });
          },
          update(patch: Partial<AnomalyEventRow>) {
            const filters: Array<(r: AnomalyEventRow) => boolean> = [];
            const builder = {
              eq(col: keyof AnomalyEventRow, val: unknown) {
                filters.push((r) => r[col] === val);
                return builder;
              },
              select() {
                return {
                  async maybeSingle() {
                    const match = Array.from(anomaliesStore.values())
                      .filter((r) => r.user_id === actingUserId)
                      .find((r) => filters.every((f) => f(r)));
                    if (!match) return { data: null, error: null };
                    const updated: AnomalyEventRow = {
                      ...match,
                      ...patch,
                      updated_at: new Date().toISOString(),
                    };
                    anomaliesStore.set(updated.id, updated);
                    return { data: updated, error: null };
                  },
                };
              },
              then(resolve: (res: { error: null }) => void) {
                const match = Array.from(anomaliesStore.values())
                  .filter((r) => r.user_id === actingUserId)
                  .find((r) => filters.every((f) => f(r)));
                if (match) {
                  anomaliesStore.set(match.id, {
                    ...match,
                    ...patch,
                    updated_at: new Date().toISOString(),
                  });
                }
                resolve({ error: null });
              },
            };
            return builder;
          },
          delete() {
            const filters: Array<(r: AnomalyEventRow) => boolean> = [];
            const builder = {
              eq(col: keyof AnomalyEventRow, val: unknown) {
                filters.push((r) => r[col] === val);
                return builder;
              },
              in(col: keyof AnomalyEventRow, vals: unknown[]) {
                filters.push((r) => vals.includes(r[col]));
                return builder;
              },
              then(resolve: (res: { error: null }) => void) {
                for (const [id, row] of Array.from(anomaliesStore.entries())) {
                  if (
                    row.user_id === actingUserId &&
                    filters.every((f) => f(row))
                  ) {
                    anomaliesStore.delete(id);
                  }
                }
                resolve({ error: null });
              },
            };
            return builder;
          },
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return client as unknown as SupabaseClient<Database>;
}

describe("anomaly_events migration, recomputation hooks, and RLS isolation", () => {
  it("defines anomaly_events table and strict RLS policies in SQL migration", () => {
    const sqlPath = path.resolve(
      import.meta.dirname,
      "../supabase/migrations/202612260004_anomaly_events.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.anomaly_events");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON public.anomaly_events FROM anon");
    expect(sql).toContain("CREATE POLICY anomaly_events_select_own");
    expect(sql).toContain("CREATE POLICY anomaly_events_update_own");
    expect(sql).toContain("USING (auth.uid() = user_id)");
  });

  it("recomputes anomalies on bill create/update/delete, preserves user status, and isolates users", async () => {
    const billsStore = new Map<string, BillRow>();
    const anomaliesStore = new Map<string, AnomalyEventRow>();
    const userAClient = createBillsAndAnomaliesClient(
      billsStore,
      anomaliesStore,
      "user-a",
    );
    const userBClient = createBillsAndAnomaliesClient(
      billsStore,
      anomaliesStore,
      "user-b",
    );

    // 1. Baseline bill (10 kWh/day)
    await createManualBill(userAClient, "user-a", {
      provider_name: "BESCOM",
      billing_period_start: "2026-01-01",
      billing_period_end: "2026-01-30",
      units_consumed_kwh: 300,
      total_amount: 2100,
      currency: "INR",
    });

    // 2. Spike bill (20 kWh/day -> +100% spike -> auto-triggers recomputation!)
    const spikeBill = await createManualBill(userAClient, "user-a", {
      provider_name: "BESCOM",
      billing_period_start: "2026-02-01",
      billing_period_end: "2026-03-02",
      units_consumed_kwh: 600,
      total_amount: 4500,
      currency: "INR",
    });

    let listA = await listAnomalies(userAClient, "user-a");
    expect(listA.anomalies).toHaveLength(1);
    expect(listA.openCount).toBe(1);
    const anomalyId = listA.anomalies[0].id;

    // 3. User B cannot access or acknowledge User A's anomaly
    await expect(
      updateAnomalyStatus(userBClient, "user-b", anomalyId, "acknowledged"),
    ).rejects.toBeInstanceOf(AnomalyNotFoundError);

    // 4. User A acknowledges anomaly; recompute preserves acknowledged status
    await updateAnomalyStatus(userAClient, "user-a", anomalyId, "acknowledged");
    await recomputeAnomaliesForUser(userAClient, "user-a");
    listA = await listAnomalies(userAClient, "user-a");
    expect(listA.anomalies[0].status).toBe("acknowledged");
    expect(listA.openCount).toBe(0);

    // 5. Updating the spike bill back to normal removes the anomaly automatically
    await updateBill(userAClient, "user-a", spikeBill.bill.id, {
      units_consumed_kwh: 300,
    });
    listA = await listAnomalies(userAClient, "user-a");
    expect(listA.anomalies).toHaveLength(0);

    // 6. Create spike again then delete bill -> anomaly removed
    const spikeAgain = await createManualBill(userAClient, "user-a", {
      provider_name: "BESCOM",
      billing_period_start: "2026-03-03",
      billing_period_end: "2026-04-01",
      units_consumed_kwh: 600,
      total_amount: 4500,
      currency: "INR",
    });
    expect((await listAnomalies(userAClient, "user-a")).anomalies).toHaveLength(
      1,
    );
    await deleteBill(userAClient, "user-a", spikeAgain.bill.id);
    expect((await listAnomalies(userAClient, "user-a")).anomalies).toHaveLength(
      0,
    );
  });
});
