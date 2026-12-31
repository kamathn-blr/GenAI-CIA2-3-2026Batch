import Papa from "papaparse";
import type {
  ColumnProfile,
  CsvParseMetadata,
  DataDictionaryDocument,
  DataDictionaryEntry,
  DatasetProfile,
  DateStats,
  DuplicateRowSample,
  InferredDataType,
  NumericStats,
  QualityBreakdown,
  SemanticRole,
  TypeBreakdownItem,
  ValueCount,
} from "./types";

export const MAX_CSV_SIZE_OPTIONS_MB = [1, 5, 10, 25] as const;

export function getDefaultMaxCsvSizeMb(): number {
  const raw = Number(process.env.NEXT_PUBLIC_MAX_CSV_SIZE_MB);
  if (Number.isFinite(raw) && raw >= 1 && raw <= 50) {
    return Math.round(raw);
  }
  return 10;
}

export const DEFAULT_MAX_CSV_SIZE_MB = getDefaultMaxCsvSizeMb();

/**
 * Validates file extension, MIME type, non-empty size, and configurable size limit.
 * Returns null if valid, or a clear beginner-friendly error message if invalid.
 */
export function validateCsvFile(
  fileName: string,
  mimeType: string,
  sizeBytes: number,
  maxSizeMb: number = DEFAULT_MAX_CSV_SIZE_MB
): string | null {
  const lowerName = fileName.trim().toLowerCase();
  const lowerMime = (mimeType || "").toLowerCase();
  const hasCsvExt = lowerName.endsWith(".csv");
  const isRejectedExt = /\.(xlsx|xls|pdf|png|jpg|jpeg|gif|zip|json|docx|txt)$/.test(
    lowerName
  );
  const hasValidMime =
    lowerMime === "" ||
    lowerMime.includes("csv") ||
    lowerMime.includes("excel") ||
    lowerMime === "text/plain" ||
    lowerMime === "application/octet-stream";

  if (!hasCsvExt || isRejectedExt || !hasValidMime) {
    return `Unsupported file format ("${fileName}"). Please select a .csv file.`;
  }

  if (sizeBytes === 0) {
    return `The file "${fileName}" is empty (0 bytes). Please upload a CSV file with a header row and at least one data row.`;
  }

  const maxBytes = maxSizeMb * 1024 * 1024;
  if (sizeBytes > maxBytes) {
    const actualMb = (sizeBytes / (1024 * 1024)).toFixed(2);
    return `The file "${fileName}" is ${actualMb} MB, which exceeds your current ${maxSizeMb} MB limit. Increase the limit or upload a smaller CSV.`;
  }

  return null;
}

function detectLineEnding(
  text: string
): CsvParseMetadata["detectedLineEnding"] {
  if (text.includes("\r\n")) return "CRLF (Windows)";
  if (text.includes("\n")) return "LF (Unix/Mac)";
  if (text.includes("\r")) return "CR (Classic)";
  return "Single line";
}

const MISSING_TOKENS = new Set([
  "",
  "null",
  "n/a",
  "na",
  "none",
  "nan",
  "undefined",
  "-",
  "--",
]);

const BOOLEAN_TRUE = new Set(["true", "yes", "y", "1", "t"]);
const BOOLEAN_FALSE = new Set(["false", "no", "n", "0", "f"]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
const URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;
const INT_RE = /^[+-]?\d+$/;
const FLOAT_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
const ISO_DATE_RE =
  /^\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?$/;
const SLASH_DATE_RE = /^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/;

export function isMissingValue(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  const trimmed = String(raw).trim().toLowerCase();
  return MISSING_TOKENS.has(trimmed);
}

function isValidDateString(value: string): boolean {
  if (!ISO_DATE_RE.test(value) && !SLASH_DATE_RE.test(value)) {
    return false;
  }
  const parsed = Date.parse(value);
  return !Number.isNaN(parsed);
}

function matchesType(value: string, type: InferredDataType): boolean {
  const lower = value.toLowerCase();
  switch (type) {
    case "boolean":
      return BOOLEAN_TRUE.has(lower) || BOOLEAN_FALSE.has(lower);
    case "integer":
      return INT_RE.test(value.replace(/,/g, ""));
    case "float":
      return FLOAT_RE.test(value.replace(/,/g, ""));
    case "email":
      return EMAIL_RE.test(value);
    case "url":
      return URL_RE.test(value);
    case "date":
      return isValidDateString(value);
    default:
      return true;
  }
}

function round(n: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(n * factor) / factor;
}

function classifyPrimitiveValue(
  value: string
): "email" | "url" | "date" | "boolean" | "integer" | "float" | "text" {
  const lower = value.toLowerCase();
  if (EMAIL_RE.test(value)) return "email";
  if (URL_RE.test(value)) return "url";
  if (isValidDateString(value)) return "date";
  if (lower === "true" || lower === "false" || lower === "yes" || lower === "no") {
    return "boolean";
  }
  const unformatted = value.replace(/,/g, "");
  if (INT_RE.test(unformatted)) return "integer";
  if (FLOAT_RE.test(unformatted)) return "float";
  return "text";
}

function computeMixedTypeBreakdown(values: string[]): {
  breakdown: TypeBreakdownItem[];
  isMixed: boolean;
} {
  const counts = new Map<string, number>();
  for (const v of values) {
    const t = classifyPrimitiveValue(v);
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  const total = values.length;
  const breakdown: TypeBreakdownItem[] = Array.from(counts.entries())
    .map(([type, count]) => ({
      type,
      count,
      percentage: total > 0 ? round((count / total) * 100, 1) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Merge integer+float when deciding whether types are incompatible
  const familySet = new Set(
    breakdown.map((b) =>
      b.type === "integer" || b.type === "float" ? "numeric" : b.type
    )
  );
  return {
    breakdown,
    isMixed: familySet.size >= 2,
  };
}

/**
 * Deterministic column type inference using prioritized format thresholds.
 * See `src/lib/profiler/METHODOLOGY.md` for full rules and rationale.
 */
function inferColumnType(
  values: string[],
  uniqueCount: number,
  totalNonNull: number,
  breakdown: TypeBreakdownItem[],
  isMixed: boolean
): { type: InferredDataType; confidence: number } {
  if (totalNonNull === 0) {
    return { type: "empty", confidence: 100 };
  }

  const ratio = (predicate: (v: string) => boolean) => {
    let matches = 0;
    for (const v of values) {
      if (predicate(v)) matches += 1;
    }
    return matches / totalNonNull;
  };

  // 1. Strict structured formats first
  const emailRatio = ratio((v) => EMAIL_RE.test(v));
  if (emailRatio >= 0.7) {
    return { type: "email", confidence: round(emailRatio * 100, 1) };
  }

  const urlRatio = ratio((v) => URL_RE.test(v));
  if (urlRatio >= 0.7) {
    return { type: "url", confidence: round(urlRatio * 100, 1) };
  }

  const dateRatio = ratio(isValidDateString);
  if (dateRatio >= 0.75) {
    return { type: "date", confidence: round(dateRatio * 100, 1) };
  }

  const boolRatio = ratio((v) => {
    const l = v.toLowerCase();
    return l === "true" || l === "false" || l === "yes" || l === "no";
  });
  if (boolRatio >= 0.75) {
    return { type: "boolean", confidence: round(boolRatio * 100, 1) };
  }

  // 2. Numeric types (allow up to 25% invalid values so bad rows are flagged instead of hiding numeric stats)
  const intCount = values.filter((v) => INT_RE.test(v.replace(/,/g, ""))).length;
  const floatOnlyCount =
    values.filter((v) => FLOAT_RE.test(v.replace(/,/g, ""))).length - intCount;
  const numericRatio = (intCount + floatOnlyCount) / totalNonNull;

  if (numericRatio >= 0.75) {
    if (floatOnlyCount === 0) {
      return { type: "integer", confidence: round((intCount / totalNonNull) * 100, 1) };
    }
    return { type: "float", confidence: round(numericRatio * 100, 1) };
  }

  // 3. Explicit mixed type when 2+ incompatible primitive families coexist with no dominant type
  if (isMixed && breakdown.length >= 2) {
    const dominantShare = breakdown[0].percentage;
    return { type: "mixed", confidence: round(dominantShare, 1) };
  }

  // 4. Categorical vs free text (exclude high-uniqueness IDs/notes)
  const avgLength =
    values.reduce((acc, v) => acc + v.length, 0) / Math.max(totalNonNull, 1);
  const uniqueRatio = uniqueCount / totalNonNull;

  if (
    totalNonNull >= 4 &&
    uniqueRatio <= 0.6 &&
    (uniqueCount <= 15 || uniqueRatio <= 0.35) &&
    avgLength <= 40
  ) {
    return { type: "categorical", confidence: 90 };
  }

  return { type: "text", confidence: 85 };
}

function computeDateStats(values: string[]): DateStats | null {
  const timestamps: number[] = [];
  for (const v of values) {
    if (!isValidDateString(v)) continue;
    const ms = Date.parse(v);
    if (!Number.isNaN(ms)) {
      timestamps.push(ms);
    }
  }
  if (timestamps.length === 0) return null;

  let minMs = timestamps[0];
  let maxMs = timestamps[0];
  for (let i = 1; i < timestamps.length; i++) {
    if (timestamps[i] < minMs) minMs = timestamps[i];
    if (timestamps[i] > maxMs) maxMs = timestamps[i];
  }
  const spanDays = Math.round((maxMs - minMs) / 86_400_000);
  const formatIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

  return {
    minDate: formatIso(minMs),
    maxDate: formatIso(maxMs),
    spanDays,
    validCount: timestamps.length,
  };
}

function computeNumericStats(values: string[]): NumericStats | null {
  const nums = values
    .map((v) => Number(v.replace(/,/g, "")))
    .filter((n) => Number.isFinite(n));

  if (nums.length === 0) return null;

  const sorted = [...nums].sort((a, b) => a - b);
  const count = sorted.length;
  const min = sorted[0];
  const max = sorted[count - 1];
  const sum = sorted.reduce((acc, n) => acc + n, 0);
  const mean = sum / count;
  const mid = Math.floor(count / 2);
  const median =
    count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const variance =
    sorted.reduce((acc, n) => acc + Math.pow(n - mean, 2), 0) / count;
  const stdDev = Math.sqrt(variance);

  // Build up to 8 histogram bins
  const binCount = Math.min(8, Math.max(1, new Set(sorted).size));
  const histogram: { label: string; count: number }[] = [];

  if (min === max || binCount === 1) {
    histogram.push({ label: `${round(min, 2)}`, count });
  } else {
    const step = (max - min) / binCount;
    for (let i = 0; i < binCount; i++) {
      const start = min + i * step;
      const end = i === binCount - 1 ? max : min + (i + 1) * step;
      const label = `${round(start, 1)}–${round(end, 1)}`;
      histogram.push({ label, count: 0 });
    }
    for (const n of sorted) {
      let idx = Math.floor((n - min) / step);
      if (idx >= binCount) idx = binCount - 1;
      if (idx < 0) idx = 0;
      histogram[idx].count += 1;
    }
  }

  return {
    min: round(min, 2),
    max: round(max, 2),
    mean: round(mean, 2),
    median: round(median, 2),
    stdDev: round(stdDev, 2),
    sum: round(sum, 2),
    histogram,
  };
}

function computeTopValues(values: string[], totalNonNull: number): ValueCount[] {
  const counts = new Map<string, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([value, count]) => ({
      value,
      count,
      percentage: totalNonNull > 0 ? round((count / totalNonNull) * 100, 1) : 0,
    }));
}

function guessSemanticRole(col: ColumnProfile): SemanticRole {
  const name = col.name.toLowerCase();
  if (
    col.inferredType === "email" ||
    name.includes("email") ||
    name.includes("phone") ||
    name.includes("mobile")
  ) {
    return "contact";
  }
  if (
    col.inferredType === "date" ||
    name.includes("date") ||
    name.endsWith("_at") ||
    name.includes("time")
  ) {
    return "timestamp";
  }
  if (col.inferredType === "boolean" || name.startsWith("is_") || name.startsWith("has_")) {
    return "flag";
  }
  if (
    col.isUniqueKeyCandidate &&
    (name === "id" || name.endsWith("_id") || name.includes("code") || name.includes("sku"))
  ) {
    return "identifier";
  }
  if (name === "id" || name.endsWith("_id")) {
    return "identifier";
  }
  if (col.inferredType === "integer" || col.inferredType === "float") {
    return "metric";
  }
  if (col.inferredType === "categorical") {
    return "dimension";
  }
  if (col.inferredType === "text" && (col.maxLength ?? 0) > 35) {
    return "free_text";
  }
  return "dimension";
}

const ABBREVIATION_MAP: Record<string, string> = {
  id: "ID",
  url: "URL",
  uri: "URI",
  gpa: "GPA",
  pct: "Percent",
  qty: "Quantity",
  num: "Number",
  dob: "Date of Birth",
  emp: "Employee",
  dept: "Department",
  addr: "Address",
  email: "Email",
  sku: "SKU",
  uuid: "UUID",
  ssn: "SSN",
  zip: "ZIP",
};

/**
 * Generates a human-readable field name from snake_case, kebab-case, or camelCase headers.
 * Example: "discount_pct" -> "Discount Percent", "customerEmail" -> "Customer Email".
 */
export function suggestReadableFieldName(columnName: string): string {
  const spaced = columnName
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!spaced) return columnName;

  return spaced
    .split(" ")
    .map((word) => {
      const lower = word.toLowerCase();
      if (ABBREVIATION_MAP[lower]) return ABBREVIATION_MAP[lower];
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

/**
 * Deterministically evaluates whether a column appears to be a record identifier.
 */
function detectIdentifier(col: ColumnProfile): {
  isIdentifier: boolean;
  reason: string;
} {
  const lower = col.name.toLowerCase();
  const idNameMatch =
    lower === "id" ||
    lower.endsWith("_id") ||
    lower.endsWith("id") && lower.length <= 14 ||
    /\b(uuid|guid|sku|code|roll_no|key|account_no|invoice_no|record_no)\b/i.test(lower);

  if (col.isEmpty) {
    return { isIdentifier: false, reason: "Column is empty" };
  }
  if (col.isUniqueKeyCandidate && idNameMatch) {
    return {
      isIdentifier: true,
      reason: "100% unique, non-null, and name matches ID pattern",
    };
  }
  if (idNameMatch && col.uniquePct >= 80 && !col.isConstant) {
    return {
      isIdentifier: true,
      reason: col.isNullable
        ? "Name matches ID pattern (contains missing values — verify)"
        : "Name matches ID pattern (contains duplicate values — verify)",
    };
  }
  if (
    col.isUniqueKeyCandidate &&
    col.totalValues >= 3 &&
    (col.inferredType === "integer" ||
      (col.inferredType === "text" && (col.maxLength ?? 0) <= 36)) &&
    !lower.includes("name") &&
    !lower.includes("note") &&
    !lower.includes("desc") &&
    !lower.includes("comment")
  ) {
    return {
      isIdentifier: true,
      reason: "100% unique and non-null candidate key",
    };
  }
  return {
    isIdentifier: false,
    reason: "Not detected as a unique record identifier",
  };
}

function buildValidationObservations(col: ColumnProfile): string[] {
  const obs: string[] = [];
  if (col.isEmpty) {
    obs.push("Column is completely empty (100% missing).");
    return obs;
  }
  if (col.isConstant) {
    obs.push(`Constant value: every non-null row equals "${col.sampleValues[0]}".`);
  }
  if (col.isUniqueKeyCandidate) {
    obs.push("All values are unique and non-null (primary key candidate).");
  } else if (col.duplicateValueCount > 0) {
    obs.push(
      `Contains ${col.duplicateValueCount} repeated non-null value(s) (${col.duplicateValuePct}%).`
    );
  }
  if (col.missingPct >= 30) {
    obs.push(`High missingness: ${col.missingCount} missing (${col.missingPct}%).`);
  } else if (col.missingCount > 0) {
    obs.push(`Nullable: ${col.missingCount} missing value(s) (${col.missingPct}%).`);
  } else {
    obs.push("Complete: zero missing values detected.");
  }
  if (col.inferredType === "mixed") {
    obs.push(
      `Mixed data types: ${col.mixedTypeBreakdown
        .map((b) => `${b.type} (${b.count})`)
        .join(", ")}.`
    );
  }
  if (col.invalidCount > 0) {
    obs.push(
      `${col.invalidCount} format mismatch(es) against "${col.inferredType}" (e.g., ${col.invalidExamples.join(", ")}).`
    );
  }
  if (col.numericStats) {
    obs.push(
      `Numeric range [${col.numericStats.min}, ${col.numericStats.max}] (mean ${col.numericStats.mean}, σ ${col.numericStats.stdDev}).`
    );
  }
  if (col.dateStats) {
    obs.push(
      `Date range [${col.dateStats.minDate}, ${col.dateStats.maxDate}] (${col.dateStats.spanDays} day span).`
    );
  }
  if (col.minLength !== null && col.maxLength !== null && col.minLength !== col.maxLength) {
    obs.push(`Text length varies from ${col.minLength} to ${col.maxLength} characters.`);
  }
  return obs;
}

function buildBaselineDescription(col: ColumnProfile): string {
  const readableName = suggestReadableFieldName(col.name);
  const baseMap: Record<InferredDataType, string> = {
    integer: `Whole-number field representing "${readableName}".`,
    float: `Decimal numeric field representing "${readableName}".`,
    boolean: `Yes/No (boolean) indicator for "${readableName}".`,
    date: `Date or timestamp recording "${readableName}".`,
    email: `Email address associated with "${readableName}".`,
    url: `Web URL link stored in "${readableName}".`,
    categorical: `Categorical label grouping records by "${readableName}" (${col.uniqueCount} distinct values).`,
    mixed: `Mixed-type column containing multiple incompatible formats for "${readableName}".`,
    text: `Text value describing "${readableName}".`,
    empty: `Empty column with no non-missing values detected.`,
  };

  let desc = baseMap[col.inferredType];
  if (col.numericStats) {
    desc += ` Observed range: ${col.numericStats.min} to ${col.numericStats.max} (mean ${col.numericStats.mean}).`;
  } else if (col.dateStats) {
    desc += ` Date range: ${col.dateStats.minDate} to ${col.dateStats.maxDate} (${col.dateStats.spanDays} day span).`;
  } else if (col.inferredType === "categorical" && col.topValues.length > 0) {
    const topList = col.topValues
      .slice(0, 3)
      .map((t) => t.value)
      .join(", ");
    desc += ` Common values include: ${topList}.`;
  }
  return desc;
}

function buildConstraints(col: ColumnProfile): string {
  const parts: string[] = [];
  if (col.isEmpty) parts.push("Empty column");
  if (col.isConstant) parts.push("Constant (1 unique value)");
  if (col.isMixedType) parts.push("Mixed types detected");
  if (col.isUniqueKeyCandidate) parts.push("Unique candidate");
  parts.push(col.isNullable ? "Nullable" : "Required (no missing)");
  if (col.numericStats) {
    parts.push(`Range [${col.numericStats.min}, ${col.numericStats.max}]`);
  }
  if (col.dateStats) {
    parts.push(`Dates [${col.dateStats.minDate}, ${col.dateStats.maxDate}]`);
  }
  if (col.inferredType === "categorical") {
    parts.push(`${col.uniqueCount} categories`);
  }
  if (col.invalidCount > 0) {
    parts.push(`${col.invalidCount} format mismatch(es)`);
  }
  return parts.join(" • ");
}

function computeGrade(score: number): "A" | "B" | "C" | "D" | "F" {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

function computeQuality(
  missingPct: number,
  duplicatePct: number,
  columns: ColumnProfile[]
): QualityBreakdown {
  const completenessScore = Math.max(0, Math.min(100, round(100 - missingPct, 1)));
  const uniquenessScore = Math.max(0, Math.min(100, round(100 - duplicatePct, 1)));

  const avgConsistency =
    columns.length > 0
      ? columns.reduce((acc, col) => acc + col.typeConfidence, 0) / columns.length
      : 100;
  const consistencyScore = Math.max(0, Math.min(100, round(avgConsistency, 1)));

  const overallScore = round(
    completenessScore * 0.55 + uniquenessScore * 0.25 + consistencyScore * 0.2,
    1
  );

  return {
    overallScore,
    completenessScore,
    uniquenessScore,
    consistencyScore,
    grade: computeGrade(overallScore),
  };
}

export interface ProfileResult {
  profile: DatasetProfile;
  dictionary: DataDictionaryDocument;
  previewRows: Record<string, string>[];
  parseMeta: CsvParseMetadata;
}

/**
 * Normalize raw headers so blank or duplicate column names remain unique and safe.
 */
function sanitizeHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const base = raw?.trim() || `column_${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

/**
 * Parse a CSV string safely with strict validation for empty files, binary bytes,
 * unclosed/invalid quotes, and mismatched column counts.
 * Handles quoted fields, commas inside values, escaped quotes (""), BOM, and CRLF/LF/CR endings.
 */
export function profileCsvText(
  csvText: string,
  datasetName = "uploaded_dataset.csv"
): ProfileResult {
  if (csvText.includes("\u0000")) {
    throw new Error(
      `The file "${datasetName}" appears to be binary or corrupted (contains null bytes). Please upload a plain UTF-8 CSV file.`
    );
  }

  const hadBom = csvText.startsWith("\uFEFF");
  const withoutBom = hadBom ? csvText.slice(1) : csvText;
  const detectedLineEnding = detectLineEnding(withoutBom);
  const fileSizeBytes = new TextEncoder().encode(csvText).length;

  // Normalize CR/CRLF line endings cleanly so all common OS formats behave identically
  const normalized = withoutBom.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const trimmed = normalized.trim();

  if (!trimmed) {
    throw new Error(
      "The CSV file is empty or contains only blank lines. Please upload a CSV with a header row and at least one data row."
    );
  }

  const firstRawLine = trimmed.split("\n")[0] ?? "";
  if (firstRawLine.replace(/,/g, "").replace(/"/g, "").trim() === "") {
    throw new Error(
      "The first row (header row) is completely blank. Please include column names in the first row."
    );
  }

  // Quick check for balanced double quotes before/alongside PapaParse
  const parsed = Papa.parse<string[]>(trimmed, {
    header: false,
    delimiter: ",",
    skipEmptyLines: "greedy",
  });

  if (parsed.errors.length > 0) {
    const quoteErr = parsed.errors.find((e) => e.type === "Quotes");
    if (quoteErr) {
      const rowNum = quoteErr.row !== undefined ? quoteErr.row + 1 : 1;
      throw new Error(
        `Malformed CSV near row ${rowNum}: ${quoteErr.message}. Check that every opening quote (") has a matching closing quote and inner quotes are doubled ("").`
      );
    }

    const mismatchErr = parsed.errors.find((e) => e.type === "FieldMismatch");
    if (mismatchErr) {
      const rowNum = mismatchErr.row !== undefined ? mismatchErr.row + 1 : 1;
      const expectedCols = parsed.data[0]?.length ?? 0;
      const actualCols = parsed.data[mismatchErr.row ?? 0]?.length ?? 0;
      throw new Error(
        `Malformed CSV at row ${rowNum}: expected ${expectedCols} column(s) based on the header row, but found ${actualCols}. If a cell contains a comma, wrap that cell in double quotes (e.g., "City, State").`
      );
    }

    if (parsed.data.length === 0) {
      throw new Error(`Could not parse CSV: ${parsed.errors[0].message}`);
    }
  }

  // Double-check unclosed quote parity across the file (PapaParse sometimes finishes EOF silently on a trailing unclosed quote)
  const rawQuoteCount = (trimmed.match(/"/g) ?? []).length;
  if (rawQuoteCount % 2 !== 0) {
    throw new Error(
      `Malformed CSV: detected an odd number of double quotes (${rawQuoteCount}). One or more quoted fields is missing its closing quote (").`
    );
  }

  const matrix = parsed.data;
  if (matrix.length === 0) {
    throw new Error("The CSV file contains no readable rows.");
  }

  const rawHeaderRow = matrix[0] ?? [];
  if (rawHeaderRow.every((h) => !String(h ?? "").trim())) {
    throw new Error(
      "The first row (header row) is completely blank. Please include column names in the first row."
    );
  }

  if (matrix.length < 2) {
    throw new Error(
      "The CSV only contains a header row and zero data rows. Please include at least one data row below the headers."
    );
  }

  const expectedColumnCount = rawHeaderRow.length;
  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i] ?? [];
    if (row.length !== expectedColumnCount) {
      throw new Error(
        `Malformed CSV at row ${i + 1}: expected ${expectedColumnCount} column(s) to match the header row, but found ${row.length}. Wrap values containing commas in double quotes.`
      );
    }
  }

  const headers = sanitizeHeaders(rawHeaderRow);
  const dataRows = matrix.slice(1).map((row) => {
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = row[idx] !== undefined ? String(row[idx]).trim() : "";
    });
    return record;
  });

  const parseMeta: CsvParseMetadata = {
    detectedLineEnding,
    delimiter: parsed.meta.delimiter || ",",
    hadBom,
    fileSizeBytes,
  };

  return profileRows(dataRows, headers, datasetName, fileSizeBytes, parseMeta);
}

/**
 * Profile already-parsed row objects (used by both CSV upload and JSON API requests).
 */
export function profileRows(
  rows: Record<string, unknown>[],
  explicitHeaders?: string[],
  datasetName = "dataset.csv",
  estimatedSizeBytes?: number,
  parseMeta?: CsvParseMetadata
): ProfileResult {
  if (!rows || rows.length === 0) {
    throw new Error("Dataset contains zero data rows.");
  }

  const headers = explicitHeaders
    ? sanitizeHeaders(explicitHeaders)
    : sanitizeHeaders(
        Array.from(
          rows.reduce<Set<string>>((set, row) => {
            Object.keys(row).forEach((k) => set.add(k));
            return set;
          }, new Set())
        )
      );

  if (headers.length === 0) {
    throw new Error("Dataset contains no columns.");
  }

  const rowCount = rows.length;
  const columnCount = headers.length;
  const totalCells = rowCount * columnCount;

  // Duplicate row detection (exact trimmed value signature)
  const seenRowSignatures = new Map<string, number>();
  const duplicateSamples: DuplicateRowSample[] = [];
  let duplicateRowCount = 0;

  rows.forEach((row, index) => {
    const rowNumber = index + 1;
    const normalizedObj: Record<string, string> = {};
    const signatureParts = headers.map((h) => {
      const val = row[h] === null || row[h] === undefined ? "" : String(row[h]).trim();
      normalizedObj[h] = val;
      return val;
    });
    const signature = JSON.stringify(signatureParts);
    const firstSeen = seenRowSignatures.get(signature);
    if (firstSeen !== undefined) {
      duplicateRowCount += 1;
      if (duplicateSamples.length < 10) {
        duplicateSamples.push({
          rowNumber,
          duplicateOfRow: firstSeen,
          values: normalizedObj,
        });
      }
    } else {
      seenRowSignatures.set(signature, rowNumber);
    }
  });

  // Column profiling
  let missingCells = 0;
  const columns: ColumnProfile[] = headers.map((header, index) => {
    const nonNullValues: string[] = [];
    let missingCount = 0;

    for (const row of rows) {
      const raw = row[header];
      if (isMissingValue(raw)) {
        missingCount += 1;
      } else {
        nonNullValues.push(String(raw).trim());
      }
    }

    missingCells += missingCount;
    const totalValues = rowCount;
    const nonNullCount = nonNullValues.length;
    const uniqueSet = new Set(nonNullValues);
    const uniqueCount = uniqueSet.size;
    const duplicateValueCount = Math.max(0, nonNullCount - uniqueCount);
    const duplicateValuePct =
      nonNullCount > 0 ? round((duplicateValueCount / nonNullCount) * 100, 1) : 0;
    const isEmpty = nonNullCount === 0;
    const isConstant = uniqueCount === 1 && nonNullCount > 0;

    const { breakdown: mixedTypeBreakdown, isMixed: isMixedType } =
      computeMixedTypeBreakdown(nonNullValues);
    const { type, confidence } = inferColumnType(
      nonNullValues,
      uniqueCount,
      nonNullCount,
      mixedTypeBreakdown,
      isMixedType
    );

    const invalidValues =
      type === "integer" ||
      type === "float" ||
      type === "boolean" ||
      type === "date" ||
      type === "email" ||
      type === "url"
        ? nonNullValues.filter((v) => !matchesType(v, type))
        : [];

    let minLength: number | null = null;
    let maxLength: number | null = null;
    for (let i = 0; i < nonNullValues.length; i++) {
      const len = nonNullValues[i].length;
      if (minLength === null || len < minLength) minLength = len;
      if (maxLength === null || len > maxLength) maxLength = len;
    }

    const numericStats =
      type === "integer" || type === "float"
        ? computeNumericStats(nonNullValues)
        : null;

    const dateStats = type === "date" ? computeDateStats(nonNullValues) : null;

    const topValues = computeTopValues(nonNullValues, nonNullCount);
    const sampleValues = Array.from(uniqueSet).slice(0, 6);

    return {
      name: header,
      index,
      inferredType: type,
      typeConfidence: confidence,
      totalValues,
      nonNullCount,
      missingCount,
      missingPct: totalValues > 0 ? round((missingCount / totalValues) * 100, 1) : 0,
      uniqueCount,
      uniquePct: nonNullCount > 0 ? round((uniqueCount / nonNullCount) * 100, 1) : 0,
      duplicateValueCount,
      duplicateValuePct,
      isNullable: missingCount > 0,
      isEmpty,
      isConstant,
      isMixedType,
      mixedTypeBreakdown,
      isUniqueKeyCandidate: nonNullCount === rowCount && uniqueCount === rowCount && rowCount > 0,
      sampleValues,
      topValues,
      numericStats,
      dateStats,
      invalidCount: invalidValues.length,
      invalidExamples: Array.from(new Set(invalidValues)).slice(0, 3),
      minLength,
      maxLength,
    };
  });

  const missingPct = totalCells > 0 ? round((missingCells / totalCells) * 100, 1) : 0;
  const duplicateRowPct = rowCount > 0 ? round((duplicateRowCount / rowCount) * 100, 1) : 0;
  const quality = computeQuality(missingPct, duplicateRowPct, columns);

  const typeCounts = new Map<InferredDataType, number>();
  for (const col of columns) {
    typeCounts.set(col.inferredType, (typeCounts.get(col.inferredType) ?? 0) + 1);
  }
  const typeBreakdown = Array.from(typeCounts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  // Human-readable warnings
  const warnings: string[] = [];
  if (duplicateRowCount > 0) {
    warnings.push(
      `Found ${duplicateRowCount} duplicate row(s) (${duplicateRowPct}% of all rows). Consider deduplicating before analysis.`
    );
  }
  for (const col of columns) {
    if (col.isEmpty) {
      warnings.push(`Column "${col.name}" is completely empty (100% missing).`);
    } else if (col.missingPct >= 30) {
      warnings.push(`Column "${col.name}" has high missingness (${col.missingPct}%).`);
    }
    if (col.isConstant) {
      warnings.push(
        `Column "${col.name}" is constant (every non-missing row equals "${col.sampleValues[0]}").`
      );
    }
    if (col.inferredType === "mixed") {
      const mix = col.mixedTypeBreakdown
        .map((b) => `${b.type}: ${b.count}`)
        .join(", ");
      warnings.push(
        `Column "${col.name}" has mixed data types (${mix}). Consider standardizing its format.`
      );
    }
    if (col.invalidCount > 0) {
      warnings.push(
        `Column "${col.name}" has ${col.invalidCount} value(s) that do not match the detected "${col.inferredType}" format (e.g., ${col.invalidExamples.join(", ")}).`
      );
    }
  }

  const generatedAt = new Date().toISOString();
  const profile: DatasetProfile = {
    datasetName,
    generatedAt,
    rowCount,
    columnCount,
    totalCells,
    missingCells,
    missingPct,
    duplicateRowCount,
    duplicateRowPct,
    duplicateSamples,
    estimatedSizeBytes:
      estimatedSizeBytes ?? new TextEncoder().encode(JSON.stringify(rows)).length,
    quality,
    typeBreakdown,
    columns,
    warnings,
  };

  const entries: DataDictionaryEntry[] = columns.map((col) => {
    const idCheck = detectIdentifier(col);
    const observations = buildValidationObservations(col);
    return {
      columnName: col.name,
      readableName: suggestReadableFieldName(col.name),
      dataType: col.inferredType,
      nullable: col.isNullable,
      uniqueCount: col.uniqueCount,
      missingPct: col.missingPct,
      sampleValues: col.isEmpty ? [] : col.sampleValues.slice(0, 5),
      constraints: buildConstraints(col),
      description: buildBaselineDescription(col),
      descriptionSource: "deterministic",
      isIdentifierCandidate: idCheck.isIdentifier,
      identifierReason: idCheck.reason,
      validationObservations: observations,
      semanticRole: idCheck.isIdentifier ? "identifier" : guessSemanticRole(col),
      piiSensitivity: col.inferredType === "email" ? "high" : "none",
      qualityNotes:
        col.invalidCount > 0
          ? `${col.invalidCount} format mismatch(es): ${col.invalidExamples.join(", ")}`
          : col.missingCount > 0
            ? `${col.missingCount} missing value(s) (${col.missingPct}%)`
            : "No format issues detected.",
      businessTags: [],
      aiEnriched: false,
      userEdited: false,
    };
  });

  const dictionary: DataDictionaryDocument = {
    datasetName,
    generatedAt,
    aiEnriched: false,
    enrichmentSummary: null,
    entries,
  };

  const previewRows: Record<string, string>[] = rows.map((row) => {
    const out: Record<string, string> = {};
    headers.forEach((h) => {
      out[h] = row[h] === null || row[h] === undefined ? "" : String(row[h]).trim();
    });
    return out;
  });

  const finalParseMeta: CsvParseMetadata = parseMeta ?? {
    detectedLineEnding: "LF (Unix/Mac)",
    delimiter: ",",
    hadBom: false,
    fileSizeBytes: profile.estimatedSizeBytes,
  };

  return { profile, dictionary, previewRows, parseMeta: finalParseMeta };
}

const SENSITIVE_COLUMN_RE =
  /(email|e_mail|phone|mobile|tel|contact|name|first_name|last_name|full_name|customer_name|ssn|aadhaar|pan|passport|address|street|zip|postal|birth|dob|password|secret|token|card|iban|salary)/i;

const PHONE_LIKE_RE = /\+?\d[\d\s\-()]{6,}\d/;

/**
 * Checks whether a column likely contains personal or sensitive values that should
 * NOT be sent to an external AI API.
 */
export function isSensitiveColumn(col: ColumnProfile): boolean {
  if (col.inferredType === "email") return true;
  return SENSITIVE_COLUMN_RE.test(col.name);
}

/**
 * Build a privacy-safe, compact summary for Gemini AI.
 * Never sends raw CSV rows, email addresses, names, phone numbers, or sensitive columns' values.
 */
export function buildEnrichmentRequestPayload(profile: DatasetProfile) {
  return {
    datasetName: profile.datasetName,
    rowCount: profile.rowCount,
    columnCount: profile.columnCount,
    missingPct: profile.missingPct,
    duplicateRowCount: profile.duplicateRowCount,
    warnings: profile.warnings.slice(0, 15).map((w) =>
      // Strip potential email-looking fragments inside warning examples
      w.replace(EMAIL_RE, "[redacted-email]")
    ),
    columns: profile.columns.map((col) => {
      const sensitive = isSensitiveColumn(col);
      // Only share up to 3 non-sensitive category/type values; redact PII columns completely
      const safeSamples = sensitive
        ? []
        : col.sampleValues
            .filter(
              (v) =>
                !EMAIL_RE.test(v) &&
                !PHONE_LIKE_RE.test(v) &&
                v.length <= 40
            )
            .slice(0, 3);

      return {
        name: col.name,
        inferredType: col.inferredType,
        nullable: col.isNullable,
        missingPct: col.missingPct,
        uniqueCount: col.uniqueCount,
        isConstant: col.isConstant,
        isMixedType: col.isMixedType,
        isUniqueKeyCandidate: col.isUniqueKeyCandidate,
        invalidCount: col.invalidCount,
        redactedForPrivacy: sensitive,
        sampleValues: safeSamples,
        numericRange: col.numericStats
          ? {
              min: col.numericStats.min,
              max: col.numericStats.max,
              mean: col.numericStats.mean,
              median: col.numericStats.median,
              stdDev: col.numericStats.stdDev,
            }
          : null,
        dateRange: col.dateStats
          ? {
              minDate: col.dateStats.minDate,
              maxDate: col.dateStats.maxDate,
              spanDays: col.dateStats.spanDays,
            }
          : null,
      };
    }),
  };
}
