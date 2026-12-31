import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { generateApiKey, hashApiKey } from "../src/lib/auth/api-keys";
import { buildOpenApiSpec } from "../src/lib/openapi/spec";
import {
  enrichRequestSchema,
  profileApiJsonSchema,
} from "../src/lib/validation/schemas";

function discoverApiV1Routes(dir: string, prefix = "/api/v1"): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const segment = entry.name.startsWith("[") && entry.name.endsWith("]")
        ? `{${entry.name.slice(1, -1)}}`
        : entry.name;
      results.push(...discoverApiV1Routes(full, `${prefix}/${segment}`));
    } else if (entry.name === "route.ts") {
      results.push(prefix);
    }
  }
  return results;
}

test("OpenAPI 3.1 spec stays synchronized with EVERY implemented /api/v1 route on disk", () => {
  const spec = buildOpenApiSpec("http://localhost:3000");

  assert.equal(spec.openapi, "3.1.0");
  assert.equal(spec["x-submission-status"], "pending_faculty_review");
  assert.ok(spec.info.description.includes("API_CHECKPOINT.md"));

  const v1Dir = path.resolve(process.cwd(), "src/app/api/v1");
  const implementedRoutes = discoverApiV1Routes(v1Dir).sort();
  const documentedRoutes = Object.keys(spec.paths).sort();

  assert.deepEqual(documentedRoutes, implementedRoutes);
});

test("profileApiJsonSchema validates CSV and JSON row payloads cleanly", () => {
  const validCsv = profileApiJsonSchema.safeParse({
    datasetName: "demo.csv",
    csvText: "a,b\n1,2\n",
  });
  assert.equal(validCsv.success, true);

  const validRows = profileApiJsonSchema.safeParse({
    datasetName: "rows.csv",
    rows: [{ id: 1, name: "A" }],
  });
  assert.equal(validRows.success, true);

  const invalidName = profileApiJsonSchema.safeParse({
    datasetName: "",
    csvText: "a,b\n1,2",
  });
  assert.equal(invalidName.success, false);
});

test("enrichRequestSchema validates privacy-redacted metadata payload", () => {
  const parsed = enrichRequestSchema.safeParse({
    datasetName: "sales.csv",
    rowCount: 20,
    columnCount: 2,
    columns: [
      {
        name: "customer_email",
        inferredType: "email",
        nullable: true,
        missingPct: 10,
        uniqueCount: 16,
        redactedForPrivacy: true,
        sampleValues: [],
      },
      {
        name: "quantity",
        inferredType: "integer",
        nullable: false,
        missingPct: 0,
        uniqueCount: 6,
        redactedForPrivacy: false,
        sampleValues: ["1", "2"],
      },
    ],
  });
  assert.equal(parsed.success, true);
});

test("generateApiKey produces prefixed raw key and deterministic SHA-256 hash", () => {
  const { rawKey, keyPrefix, keyHash } = generateApiKey();
  assert.ok(rawKey.startsWith("dda_live_"));
  assert.equal(keyPrefix, rawKey.slice(0, 14));
  assert.notEqual(keyHash, rawKey);
  assert.equal(keyHash.length, 64); // SHA-256 hex
  assert.equal(hashApiKey(rawKey), keyHash);
});
