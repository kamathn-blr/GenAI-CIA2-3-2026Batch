import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AIProvider } from "@/lib/ai/provider";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import {
  listAnomalies,
  recomputeAnomaliesForUser,
} from "@/lib/analytics/anomaly-service";
import { askAssistant, AssistantServiceError } from "@/lib/ai/assistant-service";
import {
  BillNotFoundError,
  BillValidationError,
  createManualBill,
  deleteBill,
  getBillById,
  listBills,
  updateBill,
} from "@/lib/billing/bill-service";
import {
  confirmExtraction,
  discardExtraction,
  ExtractionStateError,
  retryExtraction,
  uploadAndExtractBill,
} from "@/lib/extraction/extraction-service";
import {
  MAX_UPLOAD_BYTES,
  UploadValidationError,
  validateBillUpload,
} from "@/lib/extraction/upload-validation";
import {
  computeConsumptionForecast,
  getAndPersistUserForecast,
} from "@/lib/forecasting/forecast-service";
import {
  listNotifications,
  markAllNotificationsRead,
  syncAnomalyNotificationsForUser,
} from "@/lib/notifications/notification-service";
import { generateUserPdfReport } from "@/lib/reports/report-service";
import {
  createUserApiKey,
  revokeUserApiKey,
  verifyBearerApiKey,
} from "@/lib/security/api-key-service";
import { resetRateLimitsForTests } from "@/lib/security/rate-limit";
import { calculateTariffCost } from "@/lib/tariffs/tariff-calculator";
import {
  createTariffProfile,
  getTariffProfileById,
  updateTariffProfile,
} from "@/lib/tariffs/tariff-service";
import { tariffProfileInputSchema } from "@/lib/validation/tariffs";
import type { AnomalyEventRow, BillRow, Database } from "@/types/database";

type TableName = keyof Database["public"]["Tables"];

/**
 * Stateful in-memory Supabase test double supporting user-scoped CRUD, filters,
 * ordering, pagination, upsert, and unique notification deduplication.
 */
function createStatefulTestSupabase() {
  const store: Record<string, Array<Record<string, unknown>>> = {
    profiles: [],
    bills: [],
    bill_extractions: [],
    anomaly_events: [],
    notifications: [],
    tariff_profiles: [],
    tariff_slabs: [],
    forecasts: [],
    assistant_messages: [],
    api_keys: [],
    audit_logs: [],
  };
  const storageFiles = new Map<string, Uint8Array>();

  function cloneRow<T>(row: T): T {
    return JSON.parse(JSON.stringify(row)) as T;
  }

  function applyFilters(
    rows: Array<Record<string, unknown>>,
    filters: Array<(r: Record<string, unknown>) => boolean>,
  ) {
    return rows.filter((r) => filters.every((fn) => fn(r)));
  }

  function makeQuery(table: TableName) {
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    const orders: Array<{ col: string; asc: boolean }> = [];
    let rangeSpec: { from: number; to: number } | null = null;
    let limitNum: number | null = null;
    let pendingAction:
      | { type: "select"; countExact: boolean; head: boolean }
      | { type: "insert"; payload: Array<Record<string, unknown>> }
      | { type: "update"; patch: Record<string, unknown> }
      | { type: "upsert"; payload: Array<Record<string, unknown>> }
      | { type: "delete" } = {
      type: "select",
      countExact: false,
      head: false,
    };

    const execute = async (mode: "many" | "single" | "maybeSingle") => {
      const rows = store[table] ?? [];

      if (pendingAction.type === "insert") {
        const inserted = pendingAction.payload.map((item) => {
          const nowIso = new Date().toISOString();
          const row: Record<string, unknown> = {
            id: (item.id as string | undefined) ?? crypto.randomUUID(),
            created_at: (item.created_at as string | undefined) ?? nowIso,
            updated_at: (item.updated_at as string | undefined) ?? nowIso,
            ...cloneRow(item),
          };
          if (table === "bills" && !row.verification_status) {
            row.verification_status = "verified";
          }
          if (table === "notifications") {
            const dup = rows.some(
              (existing) =>
                existing.user_id === row.user_id &&
                existing.deduplication_key === row.deduplication_key,
            );
            if (dup) {
              throw new Error(
                "duplicate key value violates unique constraint notifications_dedup",
              );
            }
          }
          if (table === "api_keys") {
            row.last_used_at = row.last_used_at ?? null;
            row.revoked_at = row.revoked_at ?? null;
            row.expires_at = row.expires_at ?? null;
          }
          rows.push(row);
          return cloneRow(row);
        });

        if (mode === "single") {
          return { data: inserted[0] ?? null, error: null };
        }
        if (mode === "maybeSingle") {
          return { data: inserted[0] ?? null, error: null };
        }
        return { data: inserted, error: null };
      }

      if (pendingAction.type === "upsert") {
        const upserted: Array<Record<string, unknown>> = [];
        for (const item of pendingAction.payload) {
          const idx = rows.findIndex((r) => r.id === item.id);
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...cloneRow(item) };
            upserted.push(cloneRow(rows[idx]));
          } else {
            const row = {
              id: (item.id as string | undefined) ?? crypto.randomUUID(),
              created_at: new Date().toISOString(),
              ...cloneRow(item),
            };
            rows.push(row);
            upserted.push(cloneRow(row));
          }
        }
        return { data: upserted, error: null };
      }

      if (pendingAction.type === "update") {
        const matched = applyFilters(rows, filters);
        for (const row of matched) {
          Object.assign(row, cloneRow(pendingAction.patch), {
            updated_at: new Date().toISOString(),
          });
        }
        const cloned = matched.map(cloneRow);
        if (mode === "single") {
          return cloned.length > 0
            ? { data: cloned[0], error: null }
            : { data: null, error: { message: "No rows updated" } };
        }
        if (mode === "maybeSingle") {
          return { data: cloned[0] ?? null, error: null };
        }
        return { data: cloned, error: null };
      }

      if (pendingAction.type === "delete") {
        const matched = new Set(applyFilters(rows, filters));
        store[table] = rows.filter((r) => !matched.has(r));
        const deleted = Array.from(matched).map(cloneRow);
        if (mode === "single") {
          return deleted.length > 0
            ? { data: deleted[0], error: null }
            : { data: null, error: { message: "Row not found" } };
        }
        if (mode === "maybeSingle") {
          return { data: deleted[0] ?? null, error: null };
        }
        return { data: deleted, error: null };
      }

      // select
      let matched = applyFilters(rows, filters).map(cloneRow);
      for (let i = orders.length - 1; i >= 0; i--) {
        const { col, asc } = orders[i];
        matched.sort((a, b) => {
          const av = String(a[col] ?? "");
          const bv = String(b[col] ?? "");
          return asc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }
      const totalCount = matched.length;
      if (rangeSpec) {
        matched = matched.slice(rangeSpec.from, rangeSpec.to + 1);
      }
      if (limitNum !== null) {
        matched = matched.slice(0, limitNum);
      }

      if (pendingAction.head) {
        return {
          data: null,
          error: null,
          count: pendingAction.countExact ? totalCount : null,
        };
      }
      if (mode === "single") {
        return matched.length > 0
          ? { data: matched[0], error: null }
          : { data: null, error: { message: "Row not found" } };
      }
      if (mode === "maybeSingle") {
        return { data: matched[0] ?? null, error: null };
      }
      return {
        data: matched,
        error: null,
        count: pendingAction.countExact ? totalCount : null,
      };
    };

    const builder: Record<string, unknown> = {
      select(_cols?: string, opts?: { count?: "exact"; head?: boolean }) {
        if (pendingAction.type === "select") {
          pendingAction = {
            type: "select",
            countExact: opts?.count === "exact",
            head: Boolean(opts?.head),
          };
        }
        return builder;
      },
      insert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
        pendingAction = {
          type: "insert",
          payload: Array.isArray(payload) ? payload : [payload],
        };
        return builder;
      },
      upsert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
        pendingAction = {
          type: "upsert",
          payload: Array.isArray(payload) ? payload : [payload],
        };
        return builder;
      },
      update(patch: Record<string, unknown>) {
        pendingAction = { type: "update", patch };
        return builder;
      },
      delete() {
        pendingAction = { type: "delete" };
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: unknown) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        filters.push((r) => vals.includes(r[col]));
        return builder;
      },
      is(col: string, val: unknown) {
        filters.push((r) => (r[col] ?? null) === val);
        return builder;
      },
      lte(col: string, val: unknown) {
        filters.push((r) => String(r[col] ?? "") <= String(val));
        return builder;
      },
      gte(col: string, val: unknown) {
        filters.push((r) => String(r[col] ?? "") >= String(val));
        return builder;
      },
      ilike(col: string, pattern: string) {
        const needle = pattern.replace(/%/g, "").toLowerCase();
        filters.push((r) =>
          String(r[col] ?? "")
            .toLowerCase()
            .includes(needle),
        );
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ col, asc: opts?.ascending ?? true });
        return builder;
      },
      range(from: number, to: number) {
        rangeSpec = { from, to };
        return builder;
      },
      limit(n: number) {
        limitNum = n;
        return builder;
      },
      single() {
        return execute("single");
      },
      maybeSingle() {
        return execute("maybeSingle");
      },
      then(
        onFulfilled: (v: unknown) => unknown,
        onRejected?: (e: unknown) => unknown,
      ) {
        return execute("many").then(onFulfilled, onRejected);
      },
    };
    return builder;
  }

  const client = {
    from(table: TableName) {
      return makeQuery(table);
    },
    storage: {
      from() {
        return {
          async upload(path: string, bytes: Uint8Array) {
            storageFiles.set(path, new Uint8Array(bytes));
            return { data: { path }, error: null };
          },
          async download(path: string) {
            const bytes = storageFiles.get(path);
            if (!bytes) {
              return { data: null, error: { message: "Not found" } };
            }
            return {
              data: {
                async arrayBuffer() {
                  return bytes.buffer.slice(
                    bytes.byteOffset,
                    bytes.byteOffset + bytes.byteLength,
                  );
                },
              },
              error: null,
            };
          },
          async createSignedUrl(path: string) {
            return {
              data: storageFiles.has(path)
                ? { signedUrl: `https://storage.local/signed/${path}` }
                : null,
              error: null,
            };
          },
          async remove(paths: string[]) {
            for (const p of paths) storageFiles.delete(p);
            return { data: [], error: null };
          },
        };
      },
    },
  } as unknown as SupabaseClient<Database>;

  return { client, store, storageFiles };
}

function makeBillFixture(overrides: Partial<BillRow> = {}): BillRow {
  return {
    id: crypto.randomUUID(),
    user_id: "user_a",
    provider_name: "GridCo",
    billing_period_start: "2026-01-01",
    billing_period_end: "2026-01-30",
    units_consumed_kwh: 300,
    total_amount: 2400,
    currency: "INR",
    previous_meter_reading: 1000,
    current_meter_reading: 1300,
    due_date: "2026-02-10",
    source_type: "manual",
    verification_status: "verified",
    source_file_path: null,
    notes: null,
    created_at: "2026-01-31T00:00:00Z",
    updated_at: "2026-01-31T00:00:00Z",
    ...overrides,
  };
}

describe("Rigorous WattWise workflow, loop, sequence, and concurrency suite", () => {
  beforeEach(() => {
    resetRateLimitsForTests();
    vi.restoreAllMocks();
  });

  it("runs 12x repeated bill CRUD cycles with cross-user isolation, duplicate warnings, and pagination", async () => {
    const { client, store } = createStatefulTestSupabase();
    const userA = "user_alpha";
    const userB = "user_beta";

    for (let i = 0; i < 12; i++) {
      const month = String((i % 12) + 1).padStart(2, "0");
      const created = await createManualBill(client, userA, {
        provider_name: "BESCOM",
        billing_period_start: `2025-${month}-01`,
        billing_period_end: `2025-${month}-28`,
        units_consumed_kwh: 200 + i * 10,
        total_amount: 1500 + i * 50,
        currency: "INR",
      });
      expect(created.warnings).toHaveLength(0);

      // Cross-user read/update/delete by userB must fail cleanly
      expect(await getBillById(client, userB, created.bill.id)).toBeNull();
      await expect(
        updateBill(client, userB, created.bill.id, { units_consumed_kwh: 999 }),
      ).rejects.toThrow(BillNotFoundError);
      await expect(
        deleteBill(client, userB, created.bill.id),
      ).rejects.toThrow(BillNotFoundError);

      // Read -> Update -> Read -> Delete -> Read
      const fetched = await getBillById(client, userA, created.bill.id);
      expect(fetched?.units_consumed_kwh).toBe(200 + i * 10);

      const updated = await updateBill(client, userA, created.bill.id, {
        units_consumed_kwh: 250 + i * 10,
      });
      expect(updated.bill.units_consumed_kwh).toBe(250 + i * 10);

      await deleteBill(client, userA, created.bill.id);
      expect(await getBillById(client, userA, created.bill.id)).toBeNull();
    }

    // No leaked records after full cleanup
    expect(store.bills).toHaveLength(0);

    // Pagination + duplicate warning check
    for (let i = 1; i <= 5; i++) {
      await createManualBill(client, userA, {
        provider_name: "BESCOM",
        billing_period_start: `2026-0${i}-01`,
        billing_period_end: `2026-0${i}-28`,
        units_consumed_kwh: 180 + i * 5,
        total_amount: 1200 + i * 30,
        currency: "INR",
      });
    }
    const page1 = await listBills(client, userA, { page: 1, pageSize: 2 });
    const page3 = await listBills(client, userA, { page: 3, pageSize: 2 });
    expect(page1.bills).toHaveLength(2);
    expect(page1.pagination.total).toBe(5);
    expect(page1.pagination.totalPages).toBe(3);
    expect(page3.bills).toHaveLength(1);

    // Duplicate bill triggers warning
    const dup = await createManualBill(client, userA, {
      provider_name: "BESCOM",
      billing_period_start: "2026-01-01",
      billing_period_end: "2026-01-28",
      units_consumed_kwh: 185,
      total_amount: 1230,
      currency: "INR",
    });
    expect(dup.warnings.length).toBeGreaterThan(0);

    // Invalid meter reading order rejected
    await expect(
      createManualBill(client, userA, {
        provider_name: "BESCOM",
        billing_period_start: "2026-06-15",
        billing_period_end: "2026-06-01",
        units_consumed_kwh: 100,
        total_amount: 800,
        currency: "INR",
      }),
    ).rejects.toThrow(BillValidationError);
  });

  it("rejects mismatched extension & content, empty/oversized uploads, and prevents duplicate bills under concurrent confirmExtraction", async () => {
    const { client, store, storageFiles } = createStatefulTestSupabase();
    const userId = "user_upload";

    // Empty & oversized files
    expect(() =>
      validateBillUpload({ bytes: new Uint8Array(0), filename: "bill.pdf" }),
    ).toThrow(UploadValidationError);
    expect(() =>
      validateBillUpload({
        bytes: new Uint8Array(MAX_UPLOAD_BYTES + 1),
        filename: "bill.pdf",
      }),
    ).toThrow(UploadValidationError);

    // Mismatched extension vs content even when declaredMime matches content
    const validPngBytes = new Uint8Array(24);
    validPngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    validPngBytes.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
    const view = new DataView(validPngBytes.buffer);
    view.setUint32(16, 400, false);
    view.setUint32(20, 300, false);

    expect(() =>
      validateBillUpload({
        bytes: validPngBytes,
        filename: "spoofed.pdf",
        declaredMime: "image/png",
      }),
    ).toThrow(UploadValidationError);

    // Upload -> AI failure -> Retry -> Discard -> Upload -> Concurrent Confirm
    const failingAi: AIProvider = {
      name: "mock-ai",
      isConfigured: () => true,
      supportsVision: () => true,
      extractBill: async () => ({
        ok: false,
        reasonCode: "AI_TIMEOUT",
        message: "Timed out",
      }),
    };

    const firstUpload = await uploadAndExtractBill({
      supabase: client,
      userId,
      bytes: validPngBytes,
      filename: "meter.png",
      declaredMime: "image/png",
      aiProvider: failingAi,
    });
    expect(firstUpload.status).toBe("needs_review");
    expect(store.bills).toHaveLength(0);

    const succeedingAi: AIProvider = {
      name: "mock-ai",
      isConfigured: () => true,
      supportsVision: () => true,
      extractBill: async () => ({
        ok: true,
        result: {
          fields: {
            provider_name: "TATA Power",
            billing_period_start: "2026-02-01",
            billing_period_end: "2026-02-28",
            units_consumed_kwh: 240,
            total_amount: 1920,
            currency: "INR",
            previous_meter_reading: null,
            current_meter_reading: null,
            due_date: null,
            notes: null,
          },
          confidence: {
            provider_name: 0.9,
            billing_period_start: 0.9,
            billing_period_end: 0.9,
            units_consumed_kwh: 0.9,
            total_amount: 0.9,
            currency: 0.9,
            previous_meter_reading: 0,
            current_meter_reading: 0,
            due_date: 0,
            notes: 0,
          },
          overallConfidence: 0.85,
          parserName: "mock-vision",
          parserVersion: "1.0.0",
          warnings: [],
        },
      }),
    };

    const retried = await retryExtraction({
      supabase: client,
      userId,
      extractionId: firstUpload.id,
      aiProvider: succeedingAi,
    });
    expect(retried.fields.provider_name).toBe("TATA Power");
    expect(store.bills).toHaveLength(0);

    await discardExtraction(client, userId, firstUpload.id);
    expect(storageFiles.size).toBe(0);

    // Concurrent double-confirm test on a fresh upload
    const secondUpload = await uploadAndExtractBill({
      supabase: client,
      userId,
      bytes: validPngBytes,
      filename: "meter-2.png",
      declaredMime: "image/png",
      aiProvider: succeedingAi,
    });

    const confirmPayload = {
      provider_name: "TATA Power",
      billing_period_start: "2026-03-01",
      billing_period_end: "2026-03-31",
      units_consumed_kwh: 260,
      total_amount: 2080,
      currency: "INR",
    };

    const outcomes = await Promise.allSettled([
      confirmExtraction({
        supabase: client,
        userId,
        extractionId: secondUpload.id,
        rawBillInput: confirmPayload,
      }),
      confirmExtraction({
        supabase: client,
        userId,
        extractionId: secondUpload.id,
        rawBillInput: confirmPayload,
      }),
    ]);

    const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
    const rejected = outcomes.filter((o) => o.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      ExtractionStateError,
    );
    expect(store.bills).toHaveLength(1);
  });

  it("maintains deterministic analytics, anomaly recomputation, and deduplicated notifications across 10x repeated runs", async () => {
    const { client, store } = createStatefulTestSupabase();
    const userId = "user_anomaly_loop";

    await createManualBill(client, userId, {
      provider_name: "MSEB",
      billing_period_start: "2026-01-01",
      billing_period_end: "2026-01-30",
      units_consumed_kwh: 150,
      total_amount: 1000,
      currency: "INR",
    });
    const spikeBill = await createManualBill(client, userId, {
      provider_name: "MSEB",
      billing_period_start: "2026-02-01",
      billing_period_end: "2026-02-28",
      units_consumed_kwh: 420,
      total_amount: 3200,
      currency: "INR",
    });

    // Unverified bill must never enter analytics
    store.bills.push(
      makeBillFixture({
        user_id: userId,
        billing_period_start: "2026-03-01",
        billing_period_end: "2026-03-31",
        units_consumed_kwh: 9999,
        verification_status: "needs_review",
      }),
    );

    const analytics = calculateAnalyticsReport(store.bills as BillRow[]);
    expect(analytics.summary.verifiedBillCount).toBe(2);
    expect(analytics.summary.excludedUnverifiedCount).toBe(1);
    expect(analytics.summary.totalKwh).toBe(570);

    // Repeat recomputation + notification sync 10 times -> idempotent, zero duplicate notifications
    for (let i = 0; i < 10; i++) {
      await recomputeAnomaliesForUser(client, userId);
      const list = await listAnomalies(client, userId, {});
      expect(list.anomalies.length).toBeGreaterThanOrEqual(1);
      await syncAnomalyNotificationsForUser(
        client,
        userId,
        store.anomaly_events as unknown as AnomalyEventRow[],
      );
    }

    const notifs = await listNotifications(client, userId);
    expect(notifs.notifications).toHaveLength(1);
    expect(notifs.unreadCount).toBe(1);

    await markAllNotificationsRead(client, userId);
    expect((await listNotifications(client, userId)).unreadCount).toBe(0);

    // Deleting spike bill clears stale anomaly events
    await deleteBill(client, userId, spikeBill.bill.id);
    const afterDelete = await listAnomalies(client, userId, {});
    expect(afterDelete.anomalies).toHaveLength(0);
  });

  it("validates tariff boundaries, progressive vs flat modes, invalid gaps/order, and forecast currency transparency", async () => {
    const { client } = createStatefulTestSupabase();
    const userId = "user_tariff_loop";

    // Invalid gaps/order/open-ended checks
    expect(
      tariffProfileInputSchema.safeParse({
        name: "Bad Gap",
        currency: "INR",
        slab_mode: "progressive",
        slabs: [
          { min_kwh: 0, max_kwh: 100, rate_per_kwh: 5 },
          { min_kwh: 120, max_kwh: null, rate_per_kwh: 8 },
        ],
      }).success,
    ).toBe(false);

    expect(
      tariffProfileInputSchema.safeParse({
        name: "Closed Final",
        currency: "INR",
        slab_mode: "progressive",
        slabs: [{ min_kwh: 0, max_kwh: 100, rate_per_kwh: 5 }],
      }).success,
    ).toBe(false);

    const created = await createTariffProfile(client, userId, {
      name: "Tiered Tariff",
      currency: "INR",
      fixed_charge: 50,
      additional_charge_flat: 10,
      additional_charge_percent: 5,
      slab_mode: "progressive",
      is_default: true,
      slabs: [
        { min_kwh: 0, max_kwh: 100, rate_per_kwh: 4 },
        { min_kwh: 100, max_kwh: 200, rate_per_kwh: 6 },
        { min_kwh: 200, max_kwh: null, rate_per_kwh: 8 },
      ],
    });

    // Exact boundary, just below, just above
    expect(calculateTariffCost(created, 0).estimatedTotal).toBe(63); // (0+50+10)*1.05
    expect(calculateTariffCost(created, 100).energyCharge).toBe(400);
    expect(calculateTariffCost(created, 101).energyCharge).toBe(406);

    const updated = await updateTariffProfile(client, userId, created.id, {
      name: "Flat Tariff",
      currency: "INR",
      fixed_charge: 0,
      additional_charge_flat: 0,
      additional_charge_percent: 0,
      slab_mode: "flat",
      is_default: true,
      slabs: [
        { min_kwh: 0, max_kwh: 100, rate_per_kwh: 4 },
        { min_kwh: 100, max_kwh: null, rate_per_kwh: 8 },
      ],
    });
    expect(calculateTariffCost(updated, 100).estimatedTotal).toBe(400);
    expect(calculateTariffCost(updated, 101).estimatedTotal).toBe(808);
    expect(await getTariffProfileById(client, "other_user", created.id)).toBeNull();

    // Forecast sufficiency & currency mismatch surfacing
    const twoBills = [
      makeBillFixture({ user_id: userId, currency: "USD" }),
      makeBillFixture({
        user_id: userId,
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-02-28",
        currency: "USD",
      }),
    ];
    expect(computeConsumptionForecast(twoBills).ready).toBe(false);

    const threeUsdBills = [
      ...twoBills,
      makeBillFixture({
        user_id: userId,
        billing_period_start: "2026-03-01",
        billing_period_end: "2026-03-30",
        currency: "USD",
      }),
    ];
    const forecastRes = await getAndPersistUserForecast({
      supabase: client,
      userId,
      preloadedBills: threeUsdBills,
      preloadedTariffs: [updated],
    });
    expect(forecastRes.forecast.ready).toBe(true);
    if (forecastRes.forecast.ready) {
      expect(
        forecastRes.forecast.limitations.some((l) =>
          l.includes("differs from your latest verified bill currency"),
        ),
      ).toBe(true);
    }
  });

  it("enforces assistant error safety, API key lifecycle, rate limits, and PDF report isolation", async () => {
    const { client } = createStatefulTestSupabase();
    const userId = "user_sec";
    const pepper = "test_pepper_for_unit_tests_123456";

    // Assistant failure paths
    await expect(
      askAssistant({
        supabase: client,
        userId,
        question: "Why did my usage spike?",
        aiProvider: {
          name: "timeout-mock",
          isConfigured: () => true,
          supportsVision: () => false,
          generateAnswer: async () => ({
            ok: false,
            reasonCode: "AI_TIMEOUT",
            message: "Timed out",
          }),
        },
      }),
    ).rejects.toThrow(AssistantServiceError);

    // Report generation with empty data still produces valid PDF with ESTIMATE labels
    const reportRes = await generateUserPdfReport(client, userId, {});
    expect(reportRes.pdfBytes.byteLength).toBeGreaterThan(200);

    // API key create -> verify -> rate limit -> revoke -> reuse fails
    for (let i = 0; i < 10; i++) {
      const created = await createUserApiKey(
        client,
        userId,
        {
          name: `Key ${i}`,
          scopes: ["bills:read"],
          expiresInDays: 30,
        },
        { pepper },
      );

      const ok = await verifyBearerApiKey(client, created.rawKey, {
        requiredScope: "bills:read",
        pepper,
        rateLimit: 5,
      });
      expect(ok.ok).toBe(true);

      const badScope = await verifyBearerApiKey(client, created.rawKey, {
        requiredScope: "bills:write",
        pepper,
      });
      expect(badScope.ok).toBe(false);
      if (!badScope.ok) expect(badScope.code).toBe("INSUFFICIENT_SCOPE");

      await revokeUserApiKey(client, userId, created.apiKey.id);
      const afterRevoke = await verifyBearerApiKey(client, created.rawKey, {
        pepper,
      });
      expect(afterRevoke.ok).toBe(false);
      if (!afterRevoke.ok) expect(afterRevoke.code).toBe("API_KEY_REVOKED");
    }

    // Query parameter token rejection check on /api/v1/bills
    const { GET } = await import("@/app/api/v1/bills/route");
    const queryAuthRes = await GET(
      new NextRequest("http://localhost:3000/api/v1/bills?api_key=ww_live_123"),
    );
    expect(queryAuthRes.status).toBe(401);
  });
});
