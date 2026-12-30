import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import {
  askAssistant,
  AssistantServiceError,
} from "@/lib/ai/assistant-service";
import { GroqAIProvider } from "@/lib/ai/groq-provider";
import { buildAuthorizedAssistantContext } from "@/lib/ai/prompts";
import type { AIProvider } from "@/lib/ai/provider";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import type { BillRow, Database } from "@/types/database";

function createMinimalSupabaseMock(bills: BillRow[]): SupabaseClient<Database> {
  return {
    from(table: string) {
      if (table === "profiles") {
        return {
          select() {
            return {
              eq() {
                return {
                  async maybeSingle() {
                    return {
                      data: {
                        id: "user-1",
                        display_name: "Priya",
                        preferred_currency: "INR",
                        timezone: "Asia/Kolkata",
                        created_at: "2026-01-01T00:00:00Z",
                        updated_at: "2026-01-01T00:00:00Z",
                      },
                      error: null,
                    };
                  },
                };
              },
            };
          },
        };
      }

      if (table === "bills") {
        return {
          select() {
            const builder = {
              eq() {
                return builder;
              },
              gte() {
                return builder;
              },
              lte() {
                return builder;
              },
              order() {
                return builder;
              },
              then(resolve: (res: { data: BillRow[]; error: null }) => void) {
                resolve({ data: bills, error: null });
              },
            };
            return builder;
          },
        };
      }

      if (table === "anomaly_events") {
        return {
          select(_c?: string, opts?: { count?: string; head?: boolean }) {
            const builder = {
              eq() {
                return builder;
              },
              order() {
                return builder;
              },
              range() {
                return builder;
              },
              then(
                resolve: (res: {
                  data: unknown[] | null;
                  count: number | null;
                  error: null;
                }) => void,
              ) {
                if (opts?.head) {
                  resolve({ data: null, count: 0, error: null });
                } else {
                  resolve({ data: [], count: 0, error: null });
                }
              },
            };
            return builder;
          },
        };
      }

      if (table === "assistant_messages") {
        return {
          insert() {
            return {
              select() {
                return Promise.resolve({
                  data: [
                    { id: "m1", role: "user" },
                    { id: "m2", role: "assistant" },
                  ],
                  error: null,
                });
              },
            };
          },
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    },
  } as unknown as SupabaseClient<Database>;
}

describe("assistant grounding, provider failure handling, and security", () => {
  it("builds minimum authorized context excluding PII, storage paths, and unverified drafts", () => {
    const bills: BillRow[] = [
      {
        id: "b1",
        user_id: "user-secret-uuid",
        provider_name: "BESCOM",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 300,
        total_amount: 2100,
        currency: "INR",
        previous_meter_reading: null,
        current_meter_reading: null,
        due_date: null,
        source_type: "upload",
        verification_status: "verified",
        source_file_path: "user-secret-uuid/bills/private.pdf",
        notes: "Private user note",
        created_at: "2026-01-31T00:00:00Z",
        updated_at: "2026-01-31T00:00:00Z",
      },
      {
        id: "b2",
        user_id: "user-secret-uuid",
        provider_name: "Draft Utility",
        billing_period_start: "2026-02-01",
        billing_period_end: "2026-02-28",
        units_consumed_kwh: 9999,
        total_amount: 99999,
        currency: "INR",
        previous_meter_reading: null,
        current_meter_reading: null,
        due_date: null,
        source_type: "upload",
        verification_status: "needs_review",
        source_file_path: "user-secret-uuid/bills/draft.pdf",
        notes: null,
        created_at: "2026-03-01T00:00:00Z",
        updated_at: "2026-03-01T00:00:00Z",
      },
    ];

    const analytics = calculateAnalyticsReport(bills, {
      preferredCurrency: "INR",
    });
    const ctx = buildAuthorizedAssistantContext({
      preferredCurrency: "INR",
      timezone: "Asia/Kolkata",
      analytics,
      anomalies: [],
      anomalySufficiency: {
        verifiedBillCount: 1,
        periodComparisonReady: false,
        historicalBaselineReady: false,
        notes: ["Need 2+ bills"],
      },
    });

    const serialized = JSON.stringify(ctx);
    expect(serialized).not.toContain("user-secret-uuid");
    expect(serialized).not.toContain("private.pdf");
    expect(serialized).not.toContain("Draft Utility");
    expect(ctx.verifiedSummary.verifiedBillCount).toBe(1);
    expect(ctx.verifiedSummary.excludedUnverifiedCount).toBe(1);
    expect(ctx.recentVerifiedBills[0]?.totalKwh).toBe(300);
  });

  it("passes authorized context to AIProvider and maps timeouts/outages cleanly", async () => {
    const supabase = createMinimalSupabaseMock([
      {
        id: "b1",
        user_id: "user-1",
        provider_name: "BESCOM",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-30",
        units_consumed_kwh: 300,
        total_amount: 2100,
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
    ]);

    const generateSpy = vi.fn().mockResolvedValue({
      ok: true,
      answer: "Your January bill recorded **300 kWh** (10 kWh/day) for INR 2,100.",
      caveats: ["Only 1 verified bill is available for comparison."],
      referencedPeriods: ["2026-01-01 to 2026-01-30"],
      model: "llama-3.3-70b-versatile",
      provider: "groq",
    });

    const okProvider: AIProvider = {
      name: "groq",
      isConfigured: () => true,
      supportsVision: () => false,
      generateAnswer: generateSpy,
    };

    const res = await askAssistant({
      supabase,
      userId: "user-1",
      question: "How much electricity did I use?",
      aiProvider: okProvider,
    });

    expect(res.reply.answer).toContain("300 kWh");
    expect(generateSpy).toHaveBeenCalledTimes(1);
    const passedInput = generateSpy.mock.calls[0][0];
    expect(passedInput.authorizedContextJson).toContain('"totalKwh":300');

    const timeoutProvider: AIProvider = {
      name: "groq",
      isConfigured: () => true,
      supportsVision: () => false,
      generateAnswer: async () => ({
        ok: false,
        reasonCode: "AI_TIMEOUT",
        message: "Timed out",
      }),
    };

    await expect(
      askAssistant({
        supabase,
        userId: "user-1",
        question: "Why did it spike?",
        aiProvider: timeoutProvider,
      }),
    ).rejects.toMatchObject({ status: 504, code: "AI_TIMEOUT" });

    const unconfigured = new GroqAIProvider({ apiKey: undefined, model: undefined });
    const unconfiguredRes = await unconfigured.generateAnswer({
      question: "Hi",
      systemPrompt: "sys",
      authorizedContextJson: "{}",
    });
    expect(unconfiguredRes.ok).toBe(false);
    if (!unconfiguredRes.ok) {
      expect(unconfiguredRes.reasonCode).toBe("AI_NOT_CONFIGURED");
    }

    await expect(
      askAssistant({
        supabase,
        userId: "user-1",
        question: "Hi",
        aiProvider: unconfigured,
      }),
    ).rejects.toBeInstanceOf(AssistantServiceError);
  });

  it("enforces assistant_messages RLS and keeps groq-sdk out of client components", () => {
    const sqlPath = path.resolve(
      import.meta.dirname,
      "../supabase/migrations/202612260005_assistant_messages.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON public.assistant_messages FROM anon");
    expect(sql).toContain("USING (auth.uid() = user_id)");

    const componentsDir = path.resolve(import.meta.dirname, "../components");
    const stack = [componentsDir];
    while (stack.length > 0) {
      const dir = stack.pop()!;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
          const content = fs.readFileSync(full, "utf8");
          expect(content).not.toContain("groq-sdk");
          expect(content).not.toContain("process.env.GROQ");
          expect(content).not.toContain("NEXT_PUBLIC_GROQ");
          expect(content).not.toContain("process.env.SUPABASE_SERVICE_ROLE_KEY");
        }
      }
    }
  });
});
