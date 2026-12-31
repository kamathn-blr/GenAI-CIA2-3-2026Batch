import test from "node:test";
import assert from "node:assert/strict";
import { profileCsvText } from "../src/lib/profiler/profiler";
import {
  cleanDatasetRows,
  computeCorrelationMatrix,
  generatePandasSnippet,
  generateSqlSchema,
  toSnakeCaseIdentifier,
} from "../src/lib/export/transformers";

test("toSnakeCaseIdentifier normalizes camelCase, spaces, and leading digits", () => {
  assert.equal(toSnakeCaseIdentifier("OrderID"), "order_id");
  assert.equal(toSnakeCaseIdentifier("  Unit Price ($) "), "unit_price");
  assert.equal(toSnakeCaseIdentifier("2026 Sales"), "col_2026_sales");
  assert.equal(toSnakeCaseIdentifier("   "), "column");
});

test("cleanDatasetRows removes duplicates, trims spaces, standardizes NA, and normalizes headers", () => {
  const rows = [
    { "User Name": "  Alice   Smith ", Score: "90", Notes: "N/A" },
    { "User Name": "Alice Smith", Score: "90", Notes: "null" },
    { "User Name": "Bob, Jr.", Score: "80", Notes: "ok" },
  ];
  const res = cleanDatasetRows(rows, ["User Name", "Score", "Notes"], {
    trimWhitespace: true,
    standardizeMissing: true,
    removeDuplicates: true,
    normalizeHeaders: true,
  });

  assert.equal(res.originalRowCount, 3);
  assert.equal(res.cleanedRowCount, 2);
  assert.equal(res.duplicatesRemoved, 1);
  assert.equal(res.cellsTrimmed, 1);
  assert.equal(res.missingStandardized, 2);
  assert.equal(res.headersRenamed, 3);
  assert.deepEqual(res.headers, ["user_name", "score", "notes"]);
  assert.ok(res.csv.startsWith("\uFEFFuser_name,score,notes\r\n"));
  assert.ok(res.csv.includes('"Bob, Jr."'));
});

test("generateSqlSchema emits CREATE TABLE, NOT NULL, PRIMARY KEY, and escaped comments", () => {
  const csv = [
    "user_id,order,price,paid",
    "1,A,10.5,true",
    "2,B,20.0,false",
    "3,C,,true",
  ].join("\n");
  const { profile, dictionary } = profileCsvText(csv, "Sales Data.csv");
  const sql = generateSqlSchema(profile, dictionary);

  assert.ok(sql.includes("CREATE TABLE IF NOT EXISTS sales_data ("));
  assert.ok(sql.includes("user_id BIGINT NOT NULL PRIMARY KEY"));
  assert.ok(sql.includes('"order"')); // reserved keyword quoted
  assert.ok(sql.includes("price DOUBLE PRECISION"));
  assert.ok(!sql.includes("price DOUBLE PRECISION NOT NULL"));
  assert.ok(sql.includes("COMMENT ON COLUMN sales_data.user_id IS"));
});

test("generatePandasSnippet emits typed dtypes, parse_dates, and duplicate hint", () => {
  const csv = [
    "id,order_date,amount",
    "1,2026-01-01,10.5",
    "2,2026-01-02,20.5",
    "2,2026-01-02,20.5",
  ].join("\n");
  const { profile } = profileCsvText(csv, "orders.csv");
  const py = generatePandasSnippet(profile);

  assert.ok(py.includes("import pandas as pd"));
  assert.ok(py.includes('"id": "int64"'));
  assert.ok(py.includes('"amount": "float64"'));
  assert.ok(py.includes('parse_dates=["order_date"]'));
  assert.ok(py.includes("drop_duplicates()"));
});

test("computeCorrelationMatrix calculates exact Pearson r = +1, -1, and handles constant/missing values", () => {
  const csv = [
    "x,pos_y,neg_y,const_col",
    "1,2,10,5",
    "2,4,8,5",
    "3,6,6,5",
    "4,8,4,5",
    "5,NA,2,5",
  ].join("\n");
  const { profile, previewRows } = profileCsvText(csv, "corr.csv");
  const res = computeCorrelationMatrix(previewRows, profile.columns);

  assert.deepEqual(res.columns, ["x", "pos_y", "neg_y", "const_col"]);
  // x vs pos_y => +1 (n=4 skipping NA)
  assert.equal(res.matrix[0][1].r, 1);
  assert.equal(res.matrix[0][1].n, 4);
  // x vs neg_y => -1 (n=5)
  assert.equal(res.matrix[0][2].r, -1);
  assert.equal(res.matrix[0][2].n, 5);
  // x vs constant => null (zero variance)
  assert.equal(res.matrix[0][3].r, null);
});

test("checkSlidingRateLimit enforces per-key window limits and recovers after window elapses", async () => {
  const { checkSlidingRateLimit, resetRateLimiterForTests } = await import(
    "../src/lib/auth/rate-limit"
  );
  resetRateLimiterForTests();
  const t0 = 1_000_000;
  assert.equal(checkSlidingRateLimit("u1", 2, 60_000, t0).allowed, true);
  assert.equal(checkSlidingRateLimit("u1", 2, 60_000, t0 + 1000).allowed, true);
  const blocked = checkSlidingRateLimit("u1", 2, 60_000, t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSec >= 58);
  // After window expires, requests are allowed again
  assert.equal(checkSlidingRateLimit("u1", 2, 60_000, t0 + 61_000).allowed, true);
  resetRateLimiterForTests();
});
