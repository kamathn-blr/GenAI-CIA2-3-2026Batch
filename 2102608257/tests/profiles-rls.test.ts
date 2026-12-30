import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { getOwnProfile, updateOwnProfile } from "@/lib/auth/profile-service";
import type { Database, Profile } from "@/types/database";

/**
 * In-memory Supabase query simulator that enforces the exact RLS predicates
 * defined in supabase/migrations/202612260001_profiles.sql (`auth.uid() = id`).
 */
function createRlsSimulatingSupabaseClient(
  store: Map<string, Profile>,
  actingUserId: string | null,
): SupabaseClient<Database> {
  const client = {
    from(table: string) {
      if (table !== "profiles") {
        throw new Error(`Unexpected table: ${table}`);
      }

      return {
        select() {
          return {
            eq(_col: string, targetId: string) {
              return {
                async maybeSingle() {
                  if (!actingUserId) {
                    return {
                      data: null,
                      error: { message: "permission denied for table profiles" },
                    };
                  }
                  const row = store.get(targetId);
                  // RLS SELECT USING (auth.uid() = id): rows of other users are invisible
                  if (!row || row.id !== actingUserId) {
                    return { data: null, error: null };
                  }
                  return { data: row, error: null };
                },
              };
            },
          };
        },
        insert(values: {
          id: string;
          display_name?: string | null;
          preferred_currency?: string;
          timezone?: string;
        }) {
          return {
            select() {
              return {
                async single() {
                  // RLS INSERT WITH CHECK (auth.uid() = id)
                  if (!actingUserId || values.id !== actingUserId) {
                    return {
                      data: null,
                      error: {
                        message:
                          "new row violates row-level security policy for table \"profiles\"",
                      },
                    };
                  }
                  const now = new Date().toISOString();
                  const row: Profile = {
                    id: values.id,
                    display_name: values.display_name ?? null,
                    preferred_currency: values.preferred_currency ?? "INR",
                    timezone: values.timezone ?? "UTC",
                    created_at: now,
                    updated_at: now,
                  };
                  store.set(row.id, row);
                  return { data: row, error: null };
                },
              };
            },
          };
        },
        update(values: {
          display_name?: string | null;
          preferred_currency?: string;
          timezone?: string;
        }) {
          return {
            eq(_col: string, targetId: string) {
              return {
                select() {
                  return {
                    async single() {
                      if (!actingUserId) {
                        return {
                          data: null,
                          error: { message: "permission denied for table profiles" },
                        };
                      }
                      const existing = store.get(targetId);
                      // RLS UPDATE USING (auth.uid() = id)
                      if (!existing || existing.id !== actingUserId) {
                        return {
                          data: null,
                          error: {
                            message: "JSON object requested, multiple (or no) rows returned",
                          },
                        };
                      }
                      const updated: Profile = {
                        ...existing,
                        display_name:
                          values.display_name !== undefined
                            ? values.display_name
                            : existing.display_name,
                        preferred_currency:
                          values.preferred_currency ?? existing.preferred_currency,
                        timezone: values.timezone ?? existing.timezone,
                        updated_at: new Date().toISOString(),
                      };
                      store.set(updated.id, updated);
                      return { data: updated, error: null };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  return client as unknown as SupabaseClient<Database>;
}

describe("profiles migration and RLS isolation", () => {
  it("defines profiles table, triggers, constraints, and strict RLS policies in SQL migration", () => {
    const migrationPath = path.resolve(
      import.meta.dirname,
      "../supabase/migrations/202612260001_profiles.sql",
    );
    const sql = fs.readFileSync(migrationPath, "utf8");

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.profiles");
    expect(sql).toContain("REFERENCES auth.users(id) ON DELETE CASCADE");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON public.profiles FROM anon");
    expect(sql).toContain("GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated");
    expect(sql).toContain("CREATE POLICY profiles_select_own");
    expect(sql).toContain("CREATE POLICY profiles_insert_own");
    expect(sql).toContain("CREATE POLICY profiles_update_own");
    expect(sql).toContain("USING (auth.uid() = id)");
    expect(sql).toContain("WITH CHECK (auth.uid() = id)");
    expect(sql).toContain("CREATE TRIGGER on_auth_user_created");
  });

  it("isolates profile reads and updates between authenticated users and blocks anon access", async () => {
    const store = new Map<string, Profile>([
      [
        "user-a",
        {
          id: "user-a",
          display_name: "User A",
          preferred_currency: "INR",
          timezone: "Asia/Kolkata",
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        },
      ],
      [
        "user-b",
        {
          id: "user-b",
          display_name: "User B",
          preferred_currency: "USD",
          timezone: "UTC",
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        },
      ],
    ]);

    const userAClient = createRlsSimulatingSupabaseClient(store, "user-a");
    const anonClient = createRlsSimulatingSupabaseClient(store, null);

    // User A can read and update User A's profile
    const profileA = await getOwnProfile(userAClient, "user-a");
    expect(profileA.display_name).toBe("User A");

    const updatedA = await updateOwnProfile(userAClient, "user-a", {
      display_name: "User A Updated",
      preferred_currency: "EUR",
      timezone: "Europe/Berlin",
    });
    expect(updatedA.preferred_currency).toBe("EUR");

    // User A cannot read or insert User B's profile under RLS
    await expect(getOwnProfile(userAClient, "user-b")).rejects.toThrow(
      /row-level security/i,
    );

    // User A cannot update User B's profile under RLS
    await expect(
      updateOwnProfile(userAClient, "user-b", {
        display_name: "Tampered",
        preferred_currency: "USD",
        timezone: "UTC",
      }),
    ).rejects.toThrow(/Failed to update profile/);
    expect(store.get("user-b")?.display_name).toBe("User B");

    // Unauthenticated client cannot read or update any profile
    await expect(getOwnProfile(anonClient, "user-a")).rejects.toThrow(
      /permission denied/i,
    );
    await expect(
      updateOwnProfile(anonClient, "user-a", {
        display_name: "Anon Tamper",
        preferred_currency: "USD",
        timezone: "UTC",
      }),
    ).rejects.toThrow(/permission denied/i);
  });
});
