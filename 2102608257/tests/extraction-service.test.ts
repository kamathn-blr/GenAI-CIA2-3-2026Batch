import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { AIProvider } from "@/lib/ai/provider";
import {
  confirmExtraction,
  discardExtraction,
  ExtractionNotFoundError,
  ExtractionStateError,
  getExtractionWithSignedUrl,
  uploadAndExtractBill,
} from "@/lib/extraction/extraction-service";
import type { BillExtractionRow, BillRow, Database } from "@/types/database";

function createExtractionRlsClient(
  extractionsStore: Map<string, BillExtractionRow>,
  billsStore: Map<string, BillRow>,
  storageStore: Map<string, Uint8Array>,
  actingUserId: string | null,
): SupabaseClient<Database> {
  const client = {
    storage: {
      from() {
        return {
          async upload(filePath: string, bytes: Uint8Array) {
            if (!actingUserId || !filePath.startsWith(`${actingUserId}/`)) {
              return { error: { message: "new row violates row-level security policy" } };
            }
            storageStore.set(filePath, bytes);
            return { data: { path: filePath }, error: null };
          },
          async createSignedUrl(filePath: string) {
            if (!actingUserId || !filePath.startsWith(`${actingUserId}/`)) {
              return { data: null, error: { message: "not authorized" } };
            }
            return {
              data: { signedUrl: `https://signed.example/${filePath}?token=short` },
              error: null,
            };
          },
          async remove(paths: string[]) {
            for (const p of paths) {
              if (actingUserId && p.startsWith(`${actingUserId}/`)) {
                storageStore.delete(p);
              }
            }
            return { data: [], error: null };
          },
        };
      },
    },
    from(table: string) {
      if (table === "bill_extractions") {
        return {
          select() {
            const filters: Array<(r: BillExtractionRow) => boolean> = [];
            const builder = {
              eq(col: keyof BillExtractionRow, val: unknown) {
                filters.push((r) => r[col] === val);
                return builder;
              },
              order() {
                return builder;
              },
              limit() {
                return {
                  data: Array.from(extractionsStore.values()).filter(
                    (r) => r.user_id === actingUserId,
                  ),
                  error: null,
                };
              },
              async maybeSingle() {
                if (!actingUserId) {
                  return { data: null, error: { message: "permission denied" } };
                }
                const match = Array.from(extractionsStore.values())
                  .filter((r) => r.user_id === actingUserId)
                  .find((r) => filters.every((f) => f(r)));
                return { data: match ?? null, error: null };
              },
            };
            return builder;
          },
          insert(payload: Partial<BillExtractionRow>) {
            return {
              select() {
                return {
                  async single() {
                    if (!actingUserId || payload.user_id !== actingUserId) {
                      return { data: null, error: { message: "RLS violation" } };
                    }
                    const now = new Date().toISOString();
                    const row: BillExtractionRow = {
                      id: crypto.randomUUID(),
                      user_id: actingUserId,
                      bill_id: null,
                      file_path: payload.file_path!,
                      original_filename: payload.original_filename!,
                      mime_type: payload.mime_type!,
                      file_size_bytes: payload.file_size_bytes!,
                      status: payload.status ?? "queued",
                      extracted_payload: payload.extracted_payload ?? null,
                      field_confidence: payload.field_confidence ?? null,
                      parser_name: payload.parser_name ?? null,
                      parser_version: payload.parser_version ?? null,
                      safe_error_code: payload.safe_error_code ?? null,
                      safe_error_message: payload.safe_error_message ?? null,
                      created_at: now,
                      updated_at: now,
                    };
                    extractionsStore.set(row.id, row);
                    return { data: row, error: null };
                  },
                };
              },
            };
          },
          update(patch: Partial<BillExtractionRow>) {
            const filters: Array<(r: BillExtractionRow) => boolean> = [];
            const builder = {
              eq(col: keyof BillExtractionRow, val: unknown) {
                filters.push((r) => r[col] === val);
                return builder;
              },
              select() {
                return {
                  async single() {
                    const match = Array.from(extractionsStore.values())
                      .filter((r) => r.user_id === actingUserId)
                      .find((r) => filters.every((f) => f(r)));
                    if (!match) {
                      return { data: null, error: { message: "not found" } };
                    }
                    const updated: BillExtractionRow = {
                      ...match,
                      ...patch,
                      updated_at: new Date().toISOString(),
                    };
                    extractionsStore.set(updated.id, updated);
                    return { data: updated, error: null };
                  },
                };
              },
            };
            return builder;
          },
          delete() {
            const filters: Array<(r: BillExtractionRow) => boolean> = [];
            const builder = {
              eq(col: keyof BillExtractionRow, val: unknown) {
                filters.push((r) => r[col] === val);
                return builder;
              },
              then(resolve: (res: { error: unknown }) => void) {
                const match = Array.from(extractionsStore.values())
                  .filter((r) => r.user_id === actingUserId)
                  .find((r) => filters.every((f) => f(r)));
                if (match) extractionsStore.delete(match.id);
                resolve({ error: null });
              },
            };
            return builder;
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
              lte() {
                return builder;
              },
              gte() {
                return builder;
              },
              then(resolve: (res: { data: BillRow[]; error: null }) => void) {
                resolve({
                  data: Array.from(billsStore.values()).filter(
                    (b) => b.user_id === actingUserId,
                  ),
                  error: null,
                });
              },
            };
            return builder;
          },
          insert(payload: Partial<BillRow>) {
            return {
              select() {
                return {
                  async single() {
                    if (!actingUserId || payload.user_id !== actingUserId) {
                      return { data: null, error: { message: "RLS violation" } };
                    }
                    const now = new Date().toISOString();
                    const row: BillRow = {
                      id: crypto.randomUUID(),
                      user_id: actingUserId,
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
                      source_type: payload.source_type ?? "upload",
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
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return client as unknown as SupabaseClient<Database>;
}

describe("extractions migration, RLS isolation, and review confirmation", () => {
  it("defines private storage bucket and bill_extractions RLS policies", () => {
    const sqlPath = path.resolve(
      import.meta.dirname,
      "../supabase/migrations/202612260003_bill_extractions_and_storage.sql",
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("'bill-documents'");
    expect(sql).toContain("public = false");
    expect(sql).toContain("(storage.foldername(name))[1] = auth.uid()::text");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.bill_extractions");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("FORCE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON public.bill_extractions FROM anon");
    expect(sql).toContain("CREATE POLICY bill_extractions_select_own");
  });

  it("never marks unreviewed extraction verified, isolates users, and confirms on user action", async () => {
    const extractionsStore = new Map<string, BillExtractionRow>();
    const billsStore = new Map<string, BillRow>();
    const storageStore = new Map<string, Uint8Array>();

    const userAClient = createExtractionRlsClient(
      extractionsStore,
      billsStore,
      storageStore,
      "user-a",
    );
    const userBClient = createExtractionRlsClient(
      extractionsStore,
      billsStore,
      storageStore,
      "user-b",
    );

    const noAi: AIProvider = {
      name: "disabled",
      isConfigured: () => false,
      supportsVision: () => false,
    };

    const validPng = new Uint8Array(24);
    validPng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    validPng.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
    new DataView(validPng.buffer).setUint32(16, 400, false);
    new DataView(validPng.buffer).setUint32(20, 400, false);

    // 1. Upload creates draft extraction (`needs_review`) and NO verified bill
    const extraction = await uploadAndExtractBill({
      supabase: userAClient,
      userId: "user-a",
      bytes: validPng,
      filename: "jan-bill.png",
      declaredMime: "image/png",
      defaultCurrency: "INR",
      aiProvider: noAi,
    });

    expect(extraction.status).toBe("needs_review");
    expect(extraction.file_path.startsWith("user-a/bills/")).toBe(true);
    expect(billsStore.size).toBe(0);
    expect(storageStore.has(extraction.file_path)).toBe(true);

    // 2. User B cannot access, confirm, or discard User A's extraction
    expect(
      await getExtractionWithSignedUrl(userBClient, "user-b", extraction.id),
    ).toBeNull();
    await expect(
      confirmExtraction({
        supabase: userBClient,
        userId: "user-b",
        extractionId: extraction.id,
        rawBillInput: {
          provider_name: "BESCOM",
          billing_period_start: "2026-01-01",
          billing_period_end: "2026-01-31",
          units_consumed_kwh: 300,
          total_amount: 2100,
          currency: "INR",
        },
      }),
    ).rejects.toBeInstanceOf(ExtractionNotFoundError);
    await expect(
      discardExtraction(userBClient, "user-b", extraction.id),
    ).rejects.toBeInstanceOf(ExtractionNotFoundError);

    // 3. User A confirms edited bill -> creates verified bill (`source_type: 'upload'`) and marks extraction confirmed
    const confirmed = await confirmExtraction({
      supabase: userAClient,
      userId: "user-a",
      extractionId: extraction.id,
      rawBillInput: {
        provider_name: "BESCOM",
        billing_period_start: "2026-01-01",
        billing_period_end: "2026-01-31",
        units_consumed_kwh: 300,
        total_amount: 2100,
        currency: "INR",
      },
    });

    expect(confirmed.bill.source_type).toBe("upload");
    expect(confirmed.bill.verification_status).toBe("verified");
    expect(confirmed.bill.source_file_path).toBe(extraction.file_path);
    expect(confirmed.extraction.status).toBe("confirmed");
    expect(confirmed.extraction.bill_id).toBe(confirmed.bill.id);

    // 4. Double confirm or discard confirmed extraction is blocked
    await expect(
      confirmExtraction({
        supabase: userAClient,
        userId: "user-a",
        extractionId: extraction.id,
        rawBillInput: {
          provider_name: "BESCOM",
          billing_period_start: "2026-01-01",
          billing_period_end: "2026-01-31",
          units_consumed_kwh: 300,
          total_amount: 2100,
          currency: "INR",
        },
      }),
    ).rejects.toBeInstanceOf(ExtractionStateError);

    await expect(
      discardExtraction(userAClient, "user-a", extraction.id),
    ).rejects.toBeInstanceOf(ExtractionStateError);
  });
});
