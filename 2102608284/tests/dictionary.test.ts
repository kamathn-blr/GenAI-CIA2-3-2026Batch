import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  buildEnrichmentRequestPayload,
  profileCsvText,
  suggestReadableFieldName,
} from "../src/lib/profiler/profiler";

test("suggestReadableFieldName handles snake_case, kebab-case, camelCase, and abbreviations", () => {
  assert.equal(suggestReadableFieldName("order_date"), "Order Date");
  assert.equal(suggestReadableFieldName("discount_pct"), "Discount Percent");
  assert.equal(suggestReadableFieldName("customerEmail"), "Customer Email");
  assert.equal(suggestReadableFieldName("student_id"), "Student ID");
  assert.equal(suggestReadableFieldName("store-url"), "Store URL");
  assert.equal(suggestReadableFieldName("gpa"), "GPA");
});

test("Dataset type 1 (E-Commerce Sales): deterministic dictionary entries and observations", () => {
  const csv = fs.readFileSync(
    path.resolve(process.cwd(), "public/samples/ecommerce_sales.csv"),
    "utf8"
  );
  const { profile, dictionary } = profileCsvText(csv, "ecommerce_sales.csv");

  assert.equal(dictionary.entries.length, profile.columnCount);
  assert.equal(dictionary.aiEnriched, false);

  const orderId = dictionary.entries.find((e) => e.columnName === "order_id")!;
  assert.equal(orderId.readableName, "Order ID");
  assert.equal(orderId.isIdentifierCandidate, true);
  assert.equal(orderId.descriptionSource, "deterministic");

  const email = dictionary.entries.find((e) => e.columnName === "customer_email")!;
  assert.equal(email.dataType, "email");
  assert.equal(email.piiSensitivity, "high");
  assert.ok(
    email.validationObservations.some((o) => o.includes("invalid-email"))
  );

  const orderDate = dictionary.entries.find((e) => e.columnName === "order_date")!;
  assert.ok(
    orderDate.validationObservations.some((o) => o.includes("2026-10-01"))
  );
});

test("Dataset type 2 (Student Records): works deterministically with zero AI", () => {
  const csv = fs.readFileSync(
    path.resolve(process.cwd(), "public/samples/student_records.csv"),
    "utf8"
  );
  const { dictionary } = profileCsvText(csv, "student_records.csv");

  assert.equal(dictionary.entries.length, 10);
  const studentId = dictionary.entries.find((e) => e.columnName === "student_id")!;
  assert.equal(studentId.readableName, "Student ID");
  assert.equal(studentId.isIdentifierCandidate, true);

  const gpa = dictionary.entries.find((e) => e.columnName === "gpa")!;
  assert.equal(gpa.readableName, "GPA");
  assert.equal(gpa.dataType, "float");
  assert.equal(gpa.nullable, true);
  assert.ok(gpa.validationObservations.some((o) => o.includes("Numeric range")));
});

test("Dataset type 3 (IoT Sensor Telemetry): constant, empty, unique ID, float, timestamp", () => {
  const csv = [
    "reading_id,recorded_at,device_code,temperature_c,backup_note",
    "1001,2026-11-01,SENS-A,22.4,",
    "1002,2026-11-02,SENS-A,23.1,N/A",
    "1003,2026-11-03,SENS-A,21.8,null",
    "1004,2026-11-04,SENS-A,24.0,-",
  ].join("\n");

  const { dictionary } = profileCsvText(csv, "iot_sensors.csv");
  assert.equal(dictionary.entries.length, 5);

  const readingId = dictionary.entries.find((e) => e.columnName === "reading_id")!;
  assert.equal(readingId.isIdentifierCandidate, true);
  assert.equal(readingId.readableName, "Reading ID");

  const deviceCode = dictionary.entries.find((e) => e.columnName === "device_code")!;
  assert.ok(
    deviceCode.validationObservations.some((o) => o.includes("Constant value"))
  );

  const backup = dictionary.entries.find((e) => e.columnName === "backup_note")!;
  assert.equal(backup.dataType, "empty");
  assert.deepEqual(backup.sampleValues, []);
  assert.ok(
    backup.validationObservations.some((o) => o.includes("completely empty"))
  );
});

test("Dataset type 4 (Messy HR Records): camelCase headers, mixed types, identifier check", () => {
  const csv = [
    "employeeId,departmentName,badgeCode,hourlyRate,workStatus",
    "E101,Engineering,B-01,55,active",
    "E102,Sales,42,60,active",
    "E103,Engineering,hello,oops,leave",
    "E104,HR,99,70,active",
  ].join("\n");

  const { dictionary } = profileCsvText(csv, "hr_records.csv");
  assert.equal(dictionary.entries.length, 5);

  const empId = dictionary.entries.find((e) => e.columnName === "employeeId")!;
  assert.equal(empId.readableName, "Employee ID");
  assert.equal(empId.isIdentifierCandidate, true);

  const dept = dictionary.entries.find((e) => e.columnName === "departmentName")!;
  assert.equal(dept.readableName, "Department Name");
  assert.equal(dept.isIdentifierCandidate, false);

  const badge = dictionary.entries.find((e) => e.columnName === "badgeCode")!;
  assert.equal(badge.dataType, "mixed");
  assert.ok(
    badge.validationObservations.some((o) => o.includes("Mixed data types"))
  );

  const rate = dictionary.entries.find((e) => e.columnName === "hourlyRate")!;
  assert.equal(rate.dataType, "integer");
  assert.ok(rate.validationObservations.some((o) => o.includes("oops")));
});

test("buildEnrichmentRequestPayload redacts personal/sensitive values before sending to Gemini", () => {
  const csv = fs.readFileSync(
    path.resolve(process.cwd(), "public/samples/ecommerce_sales.csv"),
    "utf8"
  );
  const { profile } = profileCsvText(csv, "ecommerce_sales.csv");
  const payload = buildEnrichmentRequestPayload(profile);

  const emailCol = payload.columns.find((c) => c.name === "customer_email")!;
  const nameCol = payload.columns.find((c) => c.name === "customer_name")!;
  const categoryCol = payload.columns.find((c) => c.name === "product_category")!;

  assert.equal(emailCol.redactedForPrivacy, true);
  assert.deepEqual(emailCol.sampleValues, []);
  assert.equal(nameCol.redactedForPrivacy, true);
  assert.deepEqual(nameCol.sampleValues, []);
  assert.equal(categoryCol.redactedForPrivacy, false);
  assert.ok(categoryCol.sampleValues.length > 0 && categoryCol.sampleValues.length <= 3);

  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes("aarav.sharma@example.com"), false);
  assert.equal(serialized.includes("Aarav Sharma"), false);
});
