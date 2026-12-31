import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { profileCsvText, validateCsvFile } from "../src/lib/profiler/profiler";

test("exact numeric statistics on known odd-length dataset [10, 20, 30, 40, 50]", () => {
  const csv = "score\n10\n20\n30\n40\n50\n";
  const { profile } = profileCsvText(csv, "known_odd.csv");
  const col = profile.columns[0];

  assert.equal(col.inferredType, "integer");
  assert.equal(col.totalValues, 5);
  assert.equal(col.nonNullCount, 5);
  assert.equal(col.missingCount, 0);
  assert.equal(col.missingPct, 0);
  assert.equal(col.uniqueCount, 5);
  assert.equal(col.duplicateValueCount, 0);
  assert.equal(col.duplicateValuePct, 0);
  assert.equal(col.isConstant, false);
  assert.equal(col.isEmpty, false);
  assert.equal(col.isMixedType, false);
  assert.equal(col.minLength, 2);
  assert.equal(col.maxLength, 2);

  assert.ok(col.numericStats);
  assert.equal(col.numericStats.min, 10);
  assert.equal(col.numericStats.max, 50);
  assert.equal(col.numericStats.sum, 150);
  assert.equal(col.numericStats.mean, 30);
  assert.equal(col.numericStats.median, 30);
  assert.equal(col.numericStats.stdDev, 14.14); // sqrt(200)
});

test("exact numeric statistics on even-length dataset [2, 4, 6, 8]", () => {
  const csv = "val\n8\n2\n6\n4\n";
  const { profile } = profileCsvText(csv, "known_even.csv");
  const col = profile.columns[0];

  assert.equal(col.inferredType, "integer");
  assert.ok(col.numericStats);
  assert.equal(col.numericStats.min, 2);
  assert.equal(col.numericStats.max, 8);
  assert.equal(col.numericStats.mean, 5);
  assert.equal(col.numericStats.median, 5);
  assert.equal(col.numericStats.stdDev, 2.24); // sqrt(5)
});

test("compatible integer + float values infer as float without mixed flag", () => {
  const csv = "price\n1\n2.5\n3\n4.5\n";
  const { profile } = profileCsvText(csv, "floats.csv");
  const col = profile.columns[0];

  assert.equal(col.inferredType, "float");
  assert.equal(col.isMixedType, false);
  assert.equal(col.invalidCount, 0);
  assert.equal(col.numericStats?.mean, 2.75);
});

test("invalid numeric value in mostly numeric column is flagged while stats stay exact", () => {
  const csv = "amount\n10\n20\n30\n40\noops\n";
  const { profile } = profileCsvText(csv, "invalid_num.csv");
  const col = profile.columns[0];

  assert.equal(col.inferredType, "integer");
  assert.equal(col.isMixedType, true);
  assert.equal(col.invalidCount, 1);
  assert.deepEqual(col.invalidExamples, ["oops"]);
  assert.ok(col.numericStats);
  assert.equal(col.numericStats.min, 10);
  assert.equal(col.numericStats.max, 40);
  assert.equal(col.numericStats.mean, 25);
  assert.equal(col.numericStats.median, 25);
});

test("true mixed-type column (50% integer, 50% text) infers as mixed", () => {
  const csv = "code\n10\nhello\n20\nworld\n";
  const { profile } = profileCsvText(csv, "mixed.csv");
  const col = profile.columns[0];

  assert.equal(col.inferredType, "mixed");
  assert.equal(col.isMixedType, true);
  assert.equal(col.mixedTypeBreakdown.length, 2);
  assert.ok(profile.warnings.some((w) => w.includes("mixed data types")));
});

test("empty column handles missing tokens cleanly with no NaN", () => {
  const csv = "id,empty_col\n1,\n2,N/A\n3,null\n4,-\n";
  const { profile } = profileCsvText(csv, "empty_col.csv");
  const col = profile.columns[1];

  assert.equal(col.inferredType, "empty");
  assert.equal(col.isEmpty, true);
  assert.equal(col.isConstant, false);
  assert.equal(col.totalValues, 4);
  assert.equal(col.nonNullCount, 0);
  assert.equal(col.missingCount, 4);
  assert.equal(col.missingPct, 100);
  assert.equal(col.uniqueCount, 0);
  assert.equal(col.duplicateValueCount, 0);
  assert.equal(col.numericStats, null);
  assert.equal(col.dateStats, null);
  assert.equal(col.minLength, null);
  assert.equal(col.maxLength, null);
});

test("constant column flags isConstant and exact duplicate frequency", () => {
  const csv = "id,status\n1,ACTIVE\n2,ACTIVE\n3,ACTIVE\n4,ACTIVE\n";
  const { profile } = profileCsvText(csv, "constant.csv");
  const col = profile.columns[1];

  assert.equal(col.isConstant, true);
  assert.equal(col.uniqueCount, 1);
  assert.equal(col.duplicateValueCount, 3);
  assert.equal(col.duplicateValuePct, 75);
  assert.equal(col.topValues[0]?.value, "ACTIVE");
  assert.equal(col.topValues[0]?.count, 4);
  assert.ok(profile.warnings.some((w) => w.includes("constant")));
});

test("date column calculates minDate, maxDate, and spanDays", () => {
  const csv = "event_date\n2026-01-11\n2026-01-01\n2026-01-06\n";
  const { profile } = profileCsvText(csv, "dates.csv");
  const col = profile.columns[0];

  assert.equal(col.inferredType, "date");
  assert.ok(col.dateStats);
  assert.equal(col.dateStats.minDate, "2026-01-01");
  assert.equal(col.dateStats.maxDate, "2026-01-11");
  assert.equal(col.dateStats.spanDays, 10);
  assert.equal(col.dateStats.validCount, 3);
});

test("text length calculates exact minLength and maxLength", () => {
  const csv = "word\nhi\nhello\nsupercalifragilistic\n";
  const { profile } = profileCsvText(csv, "lengths.csv");
  const col = profile.columns[0];

  assert.equal(col.minLength, 2);
  assert.equal(col.maxLength, 20);
});

test("dataset-level duplicate rows and most frequent values", () => {
  const csv =
    "name,city\nAsha,Pune\nDev,Delhi\nAsha,Pune\nMira,Pune\n";
  const { profile } = profileCsvText(csv, "dupes.csv");

  assert.equal(profile.rowCount, 4);
  assert.equal(profile.duplicateRowCount, 1);
  assert.equal(profile.duplicateRowPct, 25);
  assert.equal(profile.duplicateSamples[0]?.rowNumber, 3);
  assert.equal(profile.duplicateSamples[0]?.duplicateOfRow, 1);
  assert.equal(profile.columns[1].topValues[0]?.value, "Pune");
  assert.equal(profile.columns[1].topValues[0]?.count, 3);
  assert.equal(profile.columns[1].duplicateValueCount, 2);
});

test("CSV parser handles quoted commas, escaped quotes, CRLF, CR, and BOM", () => {
  const crlf =
    '\uFEFFid,name,notes\r\n1,"Sharma, Aarav","Said ""Hi, there"""\r\n2,"Patel, Priya","Ok"\r\n';
  const res1 = profileCsvText(crlf, "quoted.csv");
  assert.equal(res1.previewRows[0].name, "Sharma, Aarav");
  assert.equal(res1.previewRows[0].notes, 'Said "Hi, there"');
  assert.equal(res1.parseMeta.hadBom, true);
  assert.equal(res1.parseMeta.detectedLineEnding, "CRLF (Windows)");

  const cr = "a,b\r1,x\r2,y\r";
  const res2 = profileCsvText(cr, "cr.csv");
  assert.equal(res2.profile.rowCount, 2);
  assert.equal(res2.parseMeta.detectedLineEnding, "CR (Classic)");
});

test("CSV validation rejects empty, blank header, header-only, unclosed quote, mismatch, and bad extensions", () => {
  assert.ok(validateCsvFile("data.pdf", "application/pdf", 100, 10));
  assert.ok(validateCsvFile("empty.csv", "text/csv", 0, 10));
  assert.ok(validateCsvFile("huge.csv", "text/csv", 2 * 1024 * 1024, 1));
  assert.equal(validateCsvFile("ok.csv", "text/csv", 1024, 10), null);

  assert.throws(() => profileCsvText(""), /empty/i);
  assert.throws(() => profileCsvText("   \r\n "), /empty/i);
  assert.throws(() => profileCsvText(",,\n1,2,3\n"), /blank/i);
  assert.throws(() => profileCsvText("a,b,c\n"), /header row/i);
  assert.throws(() => profileCsvText('a,b\n1,"unclosed\n2,ok'), /quote/i);
  assert.throws(() => profileCsvText("a,b,c\n1,2,3,4\n"), /expected 3 column/i);
  assert.throws(() => profileCsvText("a,b\n1,A\u0000B"), /binary/i);
});

test("built-in sample datasets profile cleanly with expected dimensions", () => {
  const ecomPath = path.resolve(
    process.cwd(),
    "public/samples/ecommerce_sales.csv"
  );
  const stuPath = path.resolve(
    process.cwd(),
    "public/samples/student_records.csv"
  );

  const ecom = profileCsvText(fs.readFileSync(ecomPath, "utf8"), "ecommerce_sales.csv");
  assert.equal(ecom.profile.rowCount, 20);
  assert.equal(ecom.profile.columnCount, 11);
  assert.equal(ecom.profile.missingCells, 12);
  assert.equal(ecom.profile.duplicateRowCount, 2);
  assert.equal(ecom.profile.columns.find((c) => c.name === "order_date")?.dateStats?.minDate, "2026-10-01");
  assert.equal(ecom.profile.columns.find((c) => c.name === "order_date")?.dateStats?.maxDate, "2026-10-18");

  const stu = profileCsvText(fs.readFileSync(stuPath, "utf8"), "student_records.csv");
  assert.equal(stu.profile.rowCount, 16);
  assert.equal(stu.profile.columnCount, 10);
  assert.equal(stu.profile.missingCells, 10);
  assert.equal(stu.profile.duplicateRowCount, 1);
});
