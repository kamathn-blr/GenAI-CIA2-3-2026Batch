import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import {
  BillNotFoundError,
  BillValidationError,
  createManualBill,
  deleteBill,
  getBillById,
  listBills,
  updateBill,
} from "@/lib/billing/bill-service";
import type { BillRow, Database } from "@/types/database";

/**
 * In-memory Supabase bills simulator enforcing Postgres RLS (`auth.uid() = user_id`).
 */
function createBillsRlsSupabaseClient(
  store: Map<string, BillRow>,
  actingUserId: string | null,
): SupabaseClient<Database> {
  const client = {
    from(table: string) {
      if (table !== "bills") {
        throw new Error(`Unexpected table: ${table}`);
      }

      return {
        select(_cols?: string, selectOpts?: { count?: string }) {
          const filters: Array<(row: BillRow) => boolean> = [];
          const orders: Array<{ col: keyof BillRow; ascending: boolean }> = [];

          const apply = () => {
            if (!actingUserId) {
              return {
                rows: null as BillRow[] | null,
                error: { message: "permission denied for table bills" },
              };
            }
            const rows = Array.from(store.values())
              .filter((r) => r.user_id === actingUserId)
              .filter((r) => filters.every((fn) => fn(r)))
              .sort((a, b) => {
                for (const ord of orders) {
                  const av = String(a[ord.col] ?? "");
                  const bv = String(b[ord.col] ?? "");
                  if (av !== bv) {
                    return ord.ascending
                      ? av.localeCompare(bv)
                      : bv.localeCompare(av);
                  }
                }
                return 0;
              });
            return { rows, error: null };
          };

          const builder = {
            eq(col: keyof BillRow, val: unknown) {
              filters.push((r) => r[col] === val);
              return builder;
            },
            ilike(col: keyof BillRow, pattern: string) {
              const needle = pattern.replace(/%/g, "").toLowerCase();
              filters.push((r) =>
                String(r[col] ?? "")
                  .toLowerCase()
                  .includes(needle),
              );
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
            order(col: keyof BillRow, opts?: { ascending?: boolean }) {
              orders.push({ col, ascending: opts?.ascending ?? true });
              return builder;
            },
            async range(start: number, end: number) {
              const { rows, error } = apply();
              if (error || !rows) {
                return { data: null, error, count: null };
              }
              return {
                data: rows.slice(start, end + 1),
                error: null,
                count: selectOpts?.count === "exact" ? rows.length : null,
              };
            },
            async maybeSingle() {
              const { rows, error } = apply();
              if (error || !rows) {
                return { data: null, error };
              }
              return { data: rows[0] ?? null, error: null };
            },
            then(
              resolve: (val: { data: BillRow[] | null; error: unknown }) => void,
            ) {
              const { rows, error } = apply();
              resolve({ data: rows, error });
            },
          };

          return builder;
        },
        insert(payload: Omit<BillRow, "id" | "created_at" | "updated_at">) {
          return {
            select() {
              return {
                async single() {
                  if (!actingUserId || payload.user_id !== actingUserId) {
                    return {
                      data: null,
                      error: {
                        message:
                          "new row violates row-level security policy for table \"bills\"",
                      },
                    };
                  }
                  const now = new Date().toISOString();
                  const id = crypto.randomUUID();
                  const row: BillRow = {
                    ...payload,
                    id,
                    created_at: now,
                    updated_at: now,
                  };
                  store.set(id, row);
                  return { data: row, error: null };
                },
              };
            },
          };
        },
        update(patch: Partial<BillRow>) {
          const filters: Array<(row: BillRow) => boolean> = [];
          const builder = {
            eq(col: keyof BillRow, val: unknown) {
              filters.push((r) => r[col] === val);
              return builder;
            },
            select() {
              return {
                async maybeSingle() {
                  if (!actingUserId) {
                    return {
                      data: null,
                      error: { message: "permission denied for table bills" },
                    };
                  }
                  const match = Array.from(store.values())
                    .filter((r) => r.user_id === actingUserId)
                    .find((r) => filters.every((fn) => fn(r)));
                  if (!match) {
                    return { data: null, error: null };
                  }
                  const updated: BillRow = {
                    ...match,
                    ...patch,
                    updated_at: new Date().toISOString(),
                  };
                  store.set(updated.id, updated);
                  return { data: updated, error: null };
                },
              };
            },
          };
          return builder;
        },
        delete() {
          const filters: Array<(row: BillRow) => boolean> = [];
          const builder = {
            eq(col: keyof BillRow, val: unknown) {
              filters.push((r) => r[col] === val);
              return builder;
            },
            select() {
              return {
                async maybeSingle() {
                  if (!actingUserId) {
                    return {
                      data: null,
                      error: { message: "permission denied for table bills" },
                    };
                  }
                  const match = Array.from(store.values())
                    .filter((r) => r.user_id === actingUserId)
                    .find((r) => filters.every((fn) => fn(r)));
                  if (!match) {
                    return { data: null, error: null };
                  }
                  store.delete(match.id);
                  return { data: { id: match.id }, error: null };
                },
              };
            },
          };
          return builder;
        },
      };
    },
  };

  return client as unknown as SupabaseClient<Database>;
}

describe("bills migration and RLS isolation", () => {
  it("defines bills constraints, indexes, and strict RLS in SQL migration", () => {
    const sqlPath = path.resolve(
      import.meta.dirname,
      "../supabase/migrations/202612260002_bills.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.bills");
    expect(sql).toContain("bills_period_order_chk");
    expect(sql).toContain("bills_meter_reading_order_chk");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON public.bills FROM anon");
    expect(sql).toContain("CREATE POLICY bills_select_own");
    expect(sql).toContain("CREATE POLICY bills_insert_own");
    expect(sql).toContain("CREATE POLICY bills_update_own");
    expect(sql).toContain("CREATE POLICY bills_delete_own");
    expect(sql).toContain("USING (auth.uid() = user_id)");
    expect(sql).toContain("WITH CHECK (auth.uid() = user_id)");
  });

  it("handles CRUD, filtering, duplicate warnings, and cross-user isolation", async () => {
    const store = new Map<string, BillRow>();
    const userAClient = createBillsRlsSupabaseClient(store, "user-a");
    const userBClient = createBillsRlsSupabaseClient(store, "user-b");
    const anonClient = createBillsRlsSupabaseClient(store, null);

    // User A creates first bill
    const first = await createManualBill(userAClient, "user-a", {
      provider_name: "BESCOM",
      billing_period_start: "2026-01-01",
      billing_period_end: "2026-01-31",
      units_consumed_kwh: 320,
      total_amount: 2450,
      currency: "INR",
    });
    expect(first.warnings).toHaveLength(0);
    expect(first.bill.verification_status).toBe("verified");
    expect(first.bill.source_type).toBe("manual");

    // User A creates an overlapping bill for the same provider -> saved with warning (never silent deletion)
    const duplicate = await createManualBill(userAClient, "user-a", {
      provider_name: "bescom",
      billing_period_start: "2026-01-15",
      billing_period_end: "2026-02-14",
      units_consumed_kwh: 350,
      total_amount: 2600,
      currency: "INR",
    });
    expect(duplicate.warnings).toHaveLength(1);
    expect(duplicate.warnings[0]?.existingBillId).toBe(first.bill.id);
    expect(store.size).toBe(2);

    // User B creates their own bill
    const userBBill = await createManualBill(userBClient, "user-b", {
      provider_name: "Tata Power",
      billing_period_start: "2026-01-01",
      billing_period_end: "2026-01-31",
      units_consumed_kwh: 200,
      total_amount: 1500,
      currency: "INR",
    });

    // Listing & filtering for User A never sees User B's bill
    const listA = await listBills(userAClient, "user-a", {
      provider: "BESCOM",
      page: 1,
      pageSize: 10,
    });
    expect(listA.pagination.total).toBe(2);
    expect(listA.bills.every((b) => b.user_id === "user-a")).toBe(true);

    // User A cannot read, update, or delete User B's bill
    expect(await getBillById(userAClient, "user-a", userBBill.bill.id)).toBeNull();
    await expect(
      updateBill(userAClient, "user-a", userBBill.bill.id, { notes: "Hack" }),
    ).rejects.toBeInstanceOf(BillNotFoundError);
    await expect(
      deleteBill(userAClient, "user-a", userBBill.bill.id),
    ).rejects.toBeInstanceOf(BillNotFoundError);

    // Merged update validation catches period inversion against existing start date
    await expect(
      updateBill(userAClient, "user-a", first.bill.id, {
        billing_period_end: "2025-12-01",
      }),
    ).rejects.toBeInstanceOf(BillValidationError);

    // Valid update succeeds
    const updated = await updateBill(userAClient, "user-a", first.bill.id, {
      notes: "Verified against paper bill",
    });
    expect(updated.bill.notes).toBe("Verified against paper bill");

    // Anon cannot list or delete
    await expect(listBills(anonClient, "user-a")).rejects.toThrow(
      /permission denied/i,
    );

    // User A deletes own bill cleanly
    const deleted = await deleteBill(userAClient, "user-a", duplicate.bill.id);
    expect(deleted.deleted).toBe(true);
    expect(await getBillById(userAClient, "user-a", duplicate.bill.id)).toBeNull();
  });
});
