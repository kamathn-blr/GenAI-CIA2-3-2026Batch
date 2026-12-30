import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationReadState,
  NotificationNotFoundError,
  syncAnomalyNotificationsForUser,
} from "@/lib/notifications/notification-service";
import type { AnomalyEventRow, Database, NotificationRow } from "@/types/database";

function createNotificationsRlsClient(
  store: Map<string, NotificationRow>,
  actingUserId: string | null,
): SupabaseClient<Database> {
  return {
    from(table: string) {
      if (table !== "notifications") {
        throw new Error(`Unexpected table: ${table}`);
      }

      return {
        select(_cols?: string, opts?: { count?: string; head?: boolean }) {
          const filters: Array<(r: NotificationRow) => boolean> = [];
          let maxRows = Number.MAX_SAFE_INTEGER;

          const apply = () =>
            Array.from(store.values())
              .filter((r) => r.user_id === actingUserId)
              .filter((r) => filters.every((f) => f(r)));

          const builder = {
            eq(col: keyof NotificationRow, val: unknown) {
              filters.push((r) => r[col] === val);
              return builder;
            },
            is(col: keyof NotificationRow, val: null) {
              filters.push((r) => r[col] === val);
              return builder;
            },
            order() {
              return builder;
            },
            limit(n: number) {
              maxRows = n;
              return builder;
            },
            then(
              resolve: (res: {
                data: NotificationRow[] | null;
                count: number | null;
                error: null;
              }) => void,
            ) {
              const rows = apply();
              if (opts?.head) {
                resolve({ data: null, count: rows.length, error: null });
                return;
              }
              resolve({
                data: rows.slice(0, maxRows),
                count: rows.length,
                error: null,
              });
            },
          };
          return builder;
        },
        insert(
          payload:
            | Array<Partial<NotificationRow>>
            | Partial<NotificationRow>,
        ) {
          const rows = Array.isArray(payload) ? payload : [payload];
          for (const p of rows) {
            const exists = Array.from(store.values()).some(
              (r) =>
                r.user_id === actingUserId &&
                r.deduplication_key === p.deduplication_key,
            );
            if (exists) {
              return Promise.resolve({
                error: { message: "duplicate key value violates unique constraint" },
              });
            }
            const row: NotificationRow = {
              id: crypto.randomUUID(),
              user_id: actingUserId!,
              event_type: p.event_type!,
              title: p.title!,
              message: p.message!,
              related_entity_type: p.related_entity_type ?? null,
              related_entity_id: p.related_entity_id ?? null,
              deduplication_key: p.deduplication_key!,
              read_at: null,
              created_at: new Date().toISOString(),
            };
            store.set(row.id, row);
          }
          return Promise.resolve({ error: null });
        },
        update(patch: Partial<NotificationRow>) {
          const filters: Array<(r: NotificationRow) => boolean> = [];
          const builder = {
            eq(col: keyof NotificationRow, val: unknown) {
              filters.push((r) => r[col] === val);
              return builder;
            },
            is(col: keyof NotificationRow, val: null) {
              filters.push((r) => r[col] === val);
              return builder;
            },
            select() {
              const matches = Array.from(store.values())
                .filter((r) => r.user_id === actingUserId)
                .filter((r) => filters.every((f) => f(r)));

              const updatedList: NotificationRow[] = [];
              for (const m of matches) {
                const updated: NotificationRow = { ...m, ...patch };
                store.set(m.id, updated);
                updatedList.push(updated);
              }

              return {
                async maybeSingle() {
                  return { data: updatedList[0] ?? null, error: null };
                },
                then(
                  resolve: (res: {
                    data: NotificationRow[];
                    error: null;
                  }) => void,
                ) {
                  resolve({ data: updatedList, error: null });
                },
              };
            },
          };
          return builder;
        },
      };
    },
  } as unknown as SupabaseClient<Database>;
}

describe("notifications migration, idempotency, and user isolation", () => {
  it("defines unique deduplication index and strict RLS in SQL migration", () => {
    const sqlPath = path.resolve(
      import.meta.dirname,
      "../supabase/migrations/202612260007_notifications.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.notifications");
    expect(sql).toContain("idx_notifications_user_dedup");
    expect(sql).toContain("ON public.notifications (user_id, deduplication_key)");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON public.notifications FROM anon");
    expect(sql).toContain("USING (auth.uid() = user_id)");
  });

  it("creates notifications idempotently, supports read/unread transitions, and isolates users", async () => {
    const store = new Map<string, NotificationRow>();
    const userAClient = createNotificationsRlsClient(store, "user-a");
    const userBClient = createNotificationsRlsClient(store, "user-b");

    const openAnomaly: AnomalyEventRow = {
      id: "anom-1",
      user_id: "user-a",
      bill_id: "bill-2",
      metric: "daily_kwh",
      observed_value: 20,
      baseline_value: 10,
      deviation_percent: 100,
      severity: "high",
      rule_id: "period_over_period_daily_spike_v1",
      algorithm_version: "1.0.0",
      evidence: {
        providerName: "BESCOM",
        billPeriodStart: "2026-02-01",
        billPeriodEnd: "2026-03-02",
      },
      status: "open",
      created_at: "2026-03-03T00:00:00Z",
      updated_at: "2026-03-03T00:00:00Z",
    };

    // First sync creates 1 notification
    const firstSync = await syncAnomalyNotificationsForUser(
      userAClient,
      "user-a",
      [openAnomaly],
    );
    expect(firstSync.createdCount).toBe(1);

    // Duplicate sync creates 0 notifications
    const secondSync = await syncAnomalyNotificationsForUser(
      userAClient,
      "user-a",
      [openAnomaly],
    );
    expect(secondSync.createdCount).toBe(0);

    let listA = await listNotifications(userAClient, "user-a");
    expect(listA.notifications).toHaveLength(1);
    expect(listA.unreadCount).toBe(1);

    const notifId = listA.notifications[0].id;

    // User B cannot see or mutate User A's notification
    const listB = await listNotifications(userBClient, "user-b");
    expect(listB.notifications).toHaveLength(0);
    await expect(
      markNotificationReadState(userBClient, "user-b", notifId, true),
    ).rejects.toBeInstanceOf(NotificationNotFoundError);

    // User A marks read then unread, then marks all read
    await markNotificationReadState(userAClient, "user-a", notifId, true);
    listA = await listNotifications(userAClient, "user-a");
    expect(listA.unreadCount).toBe(0);

    await markNotificationReadState(userAClient, "user-a", notifId, false);
    listA = await listNotifications(userAClient, "user-a");
    expect(listA.unreadCount).toBe(1);

    const allRead = await markAllNotificationsRead(userAClient, "user-a");
    expect(allRead.updatedCount).toBe(1);
    expect((await listNotifications(userAClient, "user-a")).unreadCount).toBe(0);
  });
});
