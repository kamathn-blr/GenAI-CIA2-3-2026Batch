import "@testing-library/jest-dom/vitest";
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnomaliesWorkspace } from "@/components/anomalies/anomalies-workspace";
import { AssistantWorkspace } from "@/components/assistant/assistant-workspace";
import { NotificationsPanel } from "@/components/notifications/notifications-panel";
import { LazyImage } from "@/components/shared/lazy-image";
import { ToastProvider } from "@/components/ui/toast";
import {
  RULE_HISTORICAL_BASELINE,
  RULE_PERIOD_OVER_PERIOD,
} from "@/lib/analytics/anomaly-detection";
import { recomputeAnomaliesForUser } from "@/lib/analytics/anomaly-service";
import { getOpenApiSpecification } from "@/lib/api/openapi";
import { getOwnProfile, updateOwnProfile } from "@/lib/auth/profile-service";
import {
  clearAllReferenceCaches,
  registerVerifiedClientUser,
} from "@/lib/cache/reference-cache";
import type { AnomalyEventRow, BillRow, Database, Profile } from "@/types/database";

afterEach(() => {
  cleanup();
  clearAllReferenceCaches();
  vi.restoreAllMocks();
});

describe("Performance optimizations (N+1 elimination, indexes, caching, lazy images, optimistic UI)", () => {
  beforeEach(() => {
    clearAllReferenceCaches();
  });

  it("1. avoids N+1 UPDATE queries in recomputeAnomaliesForUser using a single batch upsert", async () => {
    const upsertCalls: number[] = [];
    const updateCalls: number[] = [];

    const bills: BillRow[] = [
      {
        id: "b0",
        user_id: "u1",
        provider_name: "BESCOM",
        billing_period_start: "2025-12-01",
        billing_period_end: "2025-12-30",
        units_consumed_kwh: 100,
        total_amount: 800,
        currency: "INR",
        previous_meter_reading: null,
        current_meter_reading: null,
        due_date: null,
        source_type: "manual",
        verification_status: "verified",
        source_file_path: null,
        notes: null,
        created_at: "2025-12-31T00:00:00Z",
        updated_at: "2025-12-31T00:00:00Z",
      },
      {
        id: "b1",
        user_id: "u1",
        provider_name: "BESCOM",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 105,
        total_amount: 840,
        currency: "INR",
        previous_meter_reading: null,
        current_meter_reading: null,
        due_date: null,
        source_type: "manual",
        verification_status: "verified",
        source_file_path: null,
        notes: null,
        created_at: "2026-01-31T00:00:00Z",
        updated_at: "2026-01-31T00:00:00Z",
      },
      {
        id: "b2",
        user_id: "u1",
        provider_name: "BESCOM",
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-03-02",
        units_consumed_kwh: 95,
        total_amount: 760,
        currency: "INR",
        previous_meter_reading: null,
        current_meter_reading: null,
        due_date: null,
        source_type: "manual",
        verification_status: "verified",
        source_file_path: null,
        notes: null,
        created_at: "2026-03-03T00:00:00Z",
        updated_at: "2026-03-03T00:00:00Z",
      },
      {
        id: "b3",
        user_id: "u1",
        provider_name: "BESCOM",
        billing_period_start: "2026-03-03",
        billing_period_end: "2026-04-01",
        units_consumed_kwh: 500,
        total_amount: 4500,
        currency: "INR",
        previous_meter_reading: null,
        current_meter_reading: null,
        due_date: null,
        source_type: "manual",
        verification_status: "verified",
        source_file_path: null,
        notes: null,
        created_at: "2026-04-02T00:00:00Z",
        updated_at: "2026-04-02T00:00:00Z",
      },
    ];

    const staleExisting: AnomalyEventRow[] = [
      {
        id: "a-pop",
        user_id: "u1",
        bill_id: "b3",
        metric: "daily_average_kwh",
        observed_value: 99,
        baseline_value: 1,
        deviation_percent: 90,
        severity: "low",
        rule_id: RULE_PERIOD_OVER_PERIOD,
        algorithm_version: "1.0.0",
        evidence: { stale: true },
        status: "open",
        created_at: "2026-04-02T00:00:00Z",
        updated_at: "2026-04-02T00:00:00Z",
      },
      {
        id: "a-base",
        user_id: "u1",
        bill_id: "b3",
        metric: "daily_average_kwh",
        observed_value: 99,
        baseline_value: 1,
        deviation_percent: 90,
        severity: "low",
        rule_id: RULE_HISTORICAL_BASELINE,
        algorithm_version: "1.0.0",
        evidence: { stale: true },
        status: "open",
        created_at: "2026-04-02T00:00:00Z",
        updated_at: "2026-04-02T00:00:00Z",
      },
    ];

    const supabaseStub = {
      from(table: string) {
        if (table === "bills") {
          return {
            select: () => ({
              eq: () => Promise.resolve({ data: bills, error: null }),
            }),
          };
        }
        if (table === "anomaly_events") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => Promise.resolve({ data: staleExisting, error: null }),
                then: (
                  resolve: (res: {
                    data: AnomalyEventRow[];
                    error: null;
                  }) => void,
                ) => resolve({ data: staleExisting, error: null }),
              }),
            }),
            upsert(rows: unknown[]) {
              upsertCalls.push(rows.length);
              return Promise.resolve({ error: null });
            },
            update() {
              updateCalls.push(1);
              return {
                eq: () => ({
                  eq: () => Promise.resolve({ error: null }),
                }),
              };
            },
            insert: () => Promise.resolve({ error: null }),
            delete: () => ({
              eq: () => ({
                in: () => Promise.resolve({ error: null }),
              }),
            }),
          };
        }
        if (table === "notifications") {
          return {
            select: () => ({
              eq: () => Promise.resolve({ data: [], error: null }),
            }),
            insert: () => Promise.resolve({ error: null }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
    } as unknown as SupabaseClient<Database>;

    const result = await recomputeAnomaliesForUser(supabaseStub, "u1");
    expect(result.findingsCount).toBe(2);
    expect(upsertCalls).toEqual([2]);
    expect(updateCalls).toHaveLength(0);
  });

  it("2. defines trigram and composite search/filter indexes in SQL migration", () => {
    const sqlPath = path.resolve(
      import.meta.dirname,
      "../supabase/migrations/202612270001_search_performance_indexes.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("CREATE EXTENSION IF NOT EXISTS pg_trgm");
    expect(sql).toContain("idx_bills_provider_name_trgm");
    expect(sql).toContain("idx_bills_user_verification_period");
    expect(sql).toContain("idx_bills_user_currency_period");
    expect(sql).toContain("idx_anomaly_events_user_status_severity");
    expect(sql).toContain("idx_bill_extractions_user_status_created");
    expect(sql).toContain("idx_api_keys_active_user_created");
  });

  it("3. caches profile, tariff, and OpenAPI reference data, invalidates on write, and preserves RLS isolation", async () => {
    let profileReads = 0;
    const store = new Map<string, Profile>([
      [
        "user-a",
        {
          id: "user-a",
          display_name: "Alice",
          preferred_currency: "INR",
          timezone: "Asia/Kolkata",
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        },
      ],
    ]);

    const makeClient = (actingUserId: string) =>
      ({
        from() {
          return {
            select: () => ({
              eq: (_col: string, id: string) => ({
                maybeSingle: async () => {
                  profileReads += 1;
                  const row = store.get(id);
                  if (!row || row.id !== actingUserId) {
                    return { data: null, error: null };
                  }
                  return { data: row, error: null };
                },
              }),
            }),
            insert: (payload: { id: string }) => ({
              select: () => ({
                single: async () => {
                  if (payload.id !== actingUserId) {
                    return {
                      data: null,
                      error: { message: "rls denied" },
                    };
                  }
                  return { data: store.get(payload.id) ?? null, error: null };
                },
              }),
            }),
            update: (patch: Partial<Profile>) => ({
              eq: (_col: string, id: string) => ({
                select: () => ({
                  single: async () => {
                    const row = store.get(id)!;
                    const updated = { ...row, ...patch };
                    store.set(id, updated);
                    return { data: updated, error: null };
                  },
                }),
              }),
            }),
          };
        },
      }) as unknown as SupabaseClient<Database>;

    const clientA1 = makeClient("user-a");
    registerVerifiedClientUser(clientA1, "user-a");
    const first = await getOwnProfile(clientA1, "user-a");
    expect(first.display_name).toBe("Alice");
    expect(profileReads).toBe(1);

    // Different client verified for same user-a hits shared TTL cache (0 extra DB reads)
    const clientA2 = makeClient("user-a");
    registerVerifiedClientUser(clientA2, "user-a");
    const second = await getOwnProfile(clientA2, "user-a");
    expect(second.display_name).toBe("Alice");
    expect(profileReads).toBe(1);

    // Unverified / other user client attempting to read user-a bypasses shared cache & hits RLS denial
    const clientB = makeClient("user-b");
    await expect(getOwnProfile(clientB, "user-a")).rejects.toThrow(
      /rls denied/i,
    );

    // Updating user-a's profile invalidates cache cleanly
    await updateOwnProfile(clientA2, "user-a", {
      display_name: "Alice Updated",
      preferred_currency: "USD",
      timezone: "UTC",
    });
    const clientA3 = makeClient("user-a");
    registerVerifiedClientUser(clientA3, "user-a");
    const afterUpdate = await getOwnProfile(clientA3, "user-a");
    expect(afterUpdate.display_name).toBe("Alice Updated");
    expect(afterUpdate.preferred_currency).toBe("USD");

    // Static OpenAPI spec memoization returns identical cached object reference
    const spec1 = getOpenApiSpecification("https://wattwise.app");
    const spec2 = getOpenApiSpecification("https://wattwise.app");
    expect(spec1).toBe(spec2);
  });

  it("4. enforces loading='lazy' and decoding='async' on below-the-fold LazyImage components", () => {
    render(
      <LazyImage
        src="/telemetry-pipeline.svg"
        alt="Telemetry pipeline diagram"
      />,
    );
    const img = screen.getByRole("img", { name: "Telemetry pipeline diagram" });
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img).toHaveAttribute("decoding", "async");
  });

  it("5. applies optimistic UI immediately before server answers and rolls back on failure", async () => {
    // 5a. NotificationsPanel updates unread count immediately before PATCH resolves, and rolls back on failure
    let rejectFetch!: () => void;
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(
        () =>
          new Promise<Response>((_resolve, reject) => {
            rejectFetch = () => reject(new Error("network down"));
          }),
      );

    render(
      <ToastProvider>
        <NotificationsPanel
          initialResult={{
            unreadCount: 1,
            notifications: [
              {
                id: "n1",
                user_id: "u1",
                event_type: "anomaly_detected",
                title: "Spike alert",
                message: "Usage up 40%",
                related_entity_type: "anomaly_event",
                related_entity_id: "a1",
                deduplication_key: "k1",
                read_at: null,
                created_at: "2026-04-01T00:00:00Z",
              },
            ],
          }}
        />
      </ToastProvider>,
    );

    expect(screen.getByText("1 unread")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Mark read/i }));

    // Updated immediately before server responds!
    expect(screen.getByText("0 unread")).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Server fails -> rolls back cleanly to 1 unread
    await act(async () => {
      rejectFetch();
    });
    await waitFor(() => {
      expect(screen.getByText("1 unread")).toBeInTheDocument();
    });

    cleanup();

    // 5b. AnomaliesWorkspace flips status immediately before PATCH resolves
    let resolveAnomalyPatch!: (res: Response) => void;
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveAnomalyPatch = resolve;
        }),
    );

    render(
      <ToastProvider>
        <AnomaliesWorkspace
          initialResult={{
            openCount: 1,
            pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
            sufficiency: {
              verifiedBillCount: 3,
              periodComparisonReady: true,
              historicalBaselineReady: false,
              notes: [],
            },
            anomalies: [
              {
                id: "anom-1",
                user_id: "u1",
                bill_id: "b3",
                metric: "daily_average_kwh",
                observed_value: 25,
                baseline_value: 10,
                deviation_percent: 150,
                severity: "high",
                rule_id: "period_over_period_spike",
                algorithm_version: "1.0.0",
                status: "open",
                created_at: "2026-04-01T00:00:00Z",
                updated_at: "2026-04-01T00:00:00Z",
                evidence: {
                  billPeriodStart: "2026-03-01",
                  billPeriodEnd: "2026-03-31",
                  billDays: 31,
                  providerName: "BESCOM",
                  totalKwh: 775,
                  dailyAvgKwh: 25,
                  baselineMethod: "prior_period_daily",
                  sampleCount: 1,
                  explanation: "Daily usage spiked +150%",
                },
              },
            ],
          }}
        />
      </ToastProvider>,
    );

    expect(screen.getByText("1 open")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Acknowledge$/i }));

    // Screen updated immediately before server resolves
    expect(screen.getByText("0 open")).toBeInTheDocument();
    await act(async () => {
      resolveAnomalyPatch(
        new Response(
          JSON.stringify({
            anomaly: {
              id: "anom-1",
              user_id: "u1",
              bill_id: "b3",
              metric: "daily_average_kwh",
              observed_value: 25,
              baseline_value: 10,
              deviation_percent: 150,
              severity: "high",
              rule_id: "period_over_period_spike",
              algorithm_version: "1.0.0",
              status: "acknowledged",
              created_at: "2026-04-01T00:00:00Z",
              updated_at: "2026-04-01T00:00:00Z",
              evidence: {
                billPeriodStart: "2026-03-01",
                billPeriodEnd: "2026-03-31",
                billDays: 31,
                providerName: "BESCOM",
                totalKwh: 775,
                dailyAvgKwh: 25,
                baselineMethod: "prior_period_daily",
                sampleCount: 1,
                explanation: "Daily usage spiked +150%",
              },
            },
          }),
          { status: 200 },
        ),
      );
    });

    cleanup();

    // 5c. AssistantWorkspace renders user's message immediately before Groq responds
    let resolveChat!: (res: Response) => void;
    vi.spyOn(globalThis, "fetch").mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveChat = resolve;
        }),
    );

    render(
      <ToastProvider>
        <AssistantWorkspace initialMessages={[]} aiConfigured />
      </ToastProvider>,
    );

    fireEvent.change(screen.getByLabelText(/ask a question/i), {
      target: { value: "Why did February jump?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /ask assistant/i }));

    // User's question bubble appears immediately while Groq request is in flight!
    expect(screen.getByText("Why did February jump?")).toBeInTheDocument();

    await act(async () => {
      resolveChat(
        new Response(
          JSON.stringify({
            reply: {
              answer: "February averaged 25 kWh/day.",
              caveats: [],
              referencedPeriods: [],
              model: "llama-3.3-70b-versatile",
              provider: "groq",
            },
            userMessageId: "u-server-1",
            assistantMessageId: "a-server-1",
          }),
          { status: 200 },
        ),
      );
    });

    await waitFor(() => {
      expect(
        screen.getByText("February averaged 25 kWh/day."),
      ).toBeInTheDocument();
    });
  });
});
