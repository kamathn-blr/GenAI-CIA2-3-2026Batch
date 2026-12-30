// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";
import {
  MAX_UPLOAD_BYTES,
  UploadValidationError,
  validateBillUpload,
} from "@/lib/extraction/upload-validation";
import { ASSISTANT_SYSTEM_PROMPT } from "@/lib/ai/prompts";

const ROOT = process.cwd();

function collectFiles(dir: string, exts: readonly string[]): string[] {
  const fullDir = path.join(ROOT, dir);
  if (!fs.existsSync(fullDir)) return [];
  const results: string[] = [];

  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(rel, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(rel);
    }
  }
  return results;
}

describe("Phase 13 Security & QA Audit", () => {
  it("enforces FORCE ROW LEVEL SECURITY and anon revocation across all migrations", () => {
    const migrationsDir = path.join(ROOT, "supabase/migrations");
    const sqlFiles = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    expect(sqlFiles.length).toBeGreaterThanOrEqual(8);

    const combinedSql = sqlFiles
      .map((f) => fs.readFileSync(path.join(migrationsDir, f), "utf8"))
      .join("\n");

    const tables = [
      "public.profiles",
      "public.bills",
      "public.bill_extractions",
      "public.anomaly_events",
      "public.assistant_messages",
      "public.tariff_profiles",
      "public.tariff_slabs",
      "public.forecasts",
      "public.notifications",
      "public.api_keys",
      "public.audit_logs",
    ];

    for (const table of tables) {
      expect(combinedSql).toContain(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
      expect(combinedSql).toContain(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`);
      expect(combinedSql).toContain(`REVOKE ALL ON ${table} FROM anon`);
    }

    // Storage bucket must stay private with ownership policy
    expect(combinedSql).toContain("bill-documents");
    expect(combinedSql).toMatch(/public\s*=\s*false/i);
  });

  it("enforces authentication on every protected /api/v1 route handler", () => {
    const routeFiles = collectFiles("app/api/v1", ["route.ts"]);
    expect(routeFiles.length).toBeGreaterThanOrEqual(15);

    for (const file of routeFiles) {
      const content = fs.readFileSync(path.join(ROOT, file), "utf8");
      if (file.endsWith(path.join("openapi.json", "route.ts"))) {
        continue;
      }
      expect(content).toContain("getAuthenticatedApiContext");
    }
  });

  it("keeps server secrets out of client bundles and forbids unsafe HTML/eval execution", () => {
    const sourceFiles = [
      ...collectFiles("app", [".ts", ".tsx"]),
      ...collectFiles("components", [".ts", ".tsx"]),
      ...collectFiles("lib", [".ts", ".tsx"]),
    ];

    const forbiddenPublicSecrets = [
      "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY",
      "NEXT_PUBLIC_CLERK_SECRET_KEY",
      "NEXT_PUBLIC_GROQ_API_KEY",
      "NEXT_PUBLIC_API_KEY_PEPPER",
    ];

    for (const file of sourceFiles) {
      const content = fs.readFileSync(path.join(ROOT, file), "utf8");
      for (const secretVar of forbiddenPublicSecrets) {
        expect(content).not.toContain(secretVar);
      }
      expect(content).not.toMatch(/dangerouslySetInnerHTML\s*=/);
      expect(content).not.toMatch(/\beval\s*\(/);
      expect(content).not.toContain("new Function(");

      const isClientComponent = /^["']use client["'];/.test(content.trimStart());
      if (isClientComponent) {
        expect(content).not.toContain("process.env.SUPABASE_SERVICE_ROLE_KEY");
        expect(content).not.toContain("process.env.CLERK_SECRET_KEY");
        expect(content).not.toContain("process.env.GROQ_API_KEY");
        expect(content).not.toContain("process.env.API_KEY_PEPPER");
        expect(content).not.toContain("getServerEnv");
        expect(content).not.toContain("createServiceRoleSupabaseClient");
      }
    }
  });

  it("blocks disguised uploads, empty payloads, and oversized files", () => {
    expect(() =>
      validateBillUpload({
        filename: "huge.pdf",
        declaredMime: "application/pdf",
        bytes: new Uint8Array(MAX_UPLOAD_BYTES + 1),
      }),
    ).toThrow(UploadValidationError);

    expect(() =>
      validateBillUpload({
        filename: "evil.pdf",
        declaredMime: "application/pdf",
        bytes: Buffer.from("<html><script>alert(1)</script></html>"),
      }),
    ).toThrow(UploadValidationError);

    expect(() =>
      validateBillUpload({
        filename: "empty.png",
        declaredMime: "image/png",
        bytes: new Uint8Array(0),
      }),
    ).toThrow(UploadValidationError);
  });

  it("configures baseline security headers and strict AI prompt guardrails", async () => {
    const headerRules = await nextConfig.headers?.();
    expect(headerRules).toBeDefined();
    const allHeaders = headerRules?.[0]?.headers ?? [];
    const headerMap = new Map(allHeaders.map((h) => [h.key, h.value]));

    expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headerMap.get("X-Frame-Options")).toBe("DENY");
    expect(headerMap.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(headerMap.get("Permissions-Policy")).toContain("microphone=(self)");

    expect(ASSISTANT_SYSTEM_PROMPT.toLowerCase()).toContain("never");
  });
});
