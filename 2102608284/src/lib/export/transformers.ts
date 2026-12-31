import { isMissingValue } from "../profiler/profiler";
import type {
  ColumnProfile,
  DataDictionaryDocument,
  DatasetProfile,
  InferredDataType,
} from "../profiler/types";

export interface CleaningOptions {
  trimWhitespace: boolean;
  standardizeMissing: boolean;
  removeDuplicates: boolean;
  normalizeHeaders: boolean;
}

export interface CleaningResult {
  csv: string;
  originalRowCount: number;
  cleanedRowCount: number;
  duplicatesRemoved: number;
  cellsTrimmed: number;
  missingStandardized: number;
  headersRenamed: number;
  headers: string[];
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toSnakeCaseIdentifier(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  if (!cleaned) return "column";
  return /^[0-9]/.test(cleaned) ? `col_${cleaned}` : cleaned;
}

function dedupeIdentifiers(names: string[]): string[] {
  const used = new Map<string, number>();
  return names.map((base) => {
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

/**
 * Deterministically cleans dataset rows according to user-selected rules.
 * Returns RFC-4180 escaped CSV text (with UTF-8 BOM for Excel) and exact change counts.
 */
export function cleanDatasetRows(
  rows: Record<string, string>[],
  originalHeaders: string[],
  options: CleaningOptions
): CleaningResult {
  const mappedHeaders = options.normalizeHeaders
    ? dedupeIdentifiers(originalHeaders.map(toSnakeCaseIdentifier))
    : originalHeaders.slice();

  const headersRenamed = mappedHeaders.reduce(
    (acc, name, i) => acc + (name !== originalHeaders[i] ? 1 : 0),
    0
  );

  let cellsTrimmed = 0;
  let missingStandardized = 0;
  let duplicatesRemoved = 0;

  const seenRowSignatures = new Set<string>();
  const cleanedLines: string[] = [];

  for (const row of rows) {
    const outValues: string[] = [];
    for (let i = 0; i < originalHeaders.length; i++) {
      const col = originalHeaders[i];
      let val = row[col] ?? "";

      if (options.trimWhitespace) {
        const trimmed = val.trim().replace(/\s{2,}/g, " ");
        if (trimmed !== val) {
          cellsTrimmed++;
          val = trimmed;
        }
      }

      if (options.standardizeMissing && val !== "" && isMissingValue(val)) {
        missingStandardized++;
        val = "";
      }

      outValues.push(val);
    }

    if (options.removeDuplicates) {
      const signature = JSON.stringify(outValues);
      if (seenRowSignatures.has(signature)) {
        duplicatesRemoved++;
        continue;
      }
      seenRowSignatures.add(signature);
    }

    cleanedLines.push(outValues.map(escapeCsvCell).join(","));
  }

  const headerLine = mappedHeaders.map(escapeCsvCell).join(",");
  const csv = `\uFEFF${[headerLine, ...cleanedLines].join("\r\n")}`;

  return {
    csv,
    originalRowCount: rows.length,
    cleanedRowCount: cleanedLines.length,
    duplicatesRemoved,
    cellsTrimmed,
    missingStandardized,
    headersRenamed,
    headers: mappedHeaders,
  };
}

function sqlTypeForColumn(col: ColumnProfile): string {
  const map: Record<InferredDataType, string> = {
    integer: "BIGINT",
    float: "DOUBLE PRECISION",
    boolean: "BOOLEAN",
    date: "DATE",
    email: "VARCHAR(255)",
    url: "TEXT",
    categorical: `VARCHAR(${Math.max(32, Math.min(255, (col.maxLength ?? 32) * 2))})`,
    mixed: "TEXT",
    text: "TEXT",
    empty: "TEXT",
  };
  return map[col.inferredType] ?? "TEXT";
}

function sqlSafeIdentifier(raw: string): string {
  const id = toSnakeCaseIdentifier(raw);
  const reserved = new Set([
    "order",
    "group",
    "user",
    "table",
    "select",
    "where",
    "date",
    "value",
    "index",
  ]);
  return reserved.has(id) ? `"${id}"` : id;
}

/**
 * Generates a PostgreSQL-compatible CREATE TABLE DDL statement from profiling stats
 * and dictionary descriptions/identifier flags.
 */
export function generateSqlSchema(
  profile: DatasetProfile,
  dictionary: DataDictionaryDocument
): string {
  const rawTable = profile.datasetName.replace(/\.[^.]+$/, "");
  const tableName = toSnakeCaseIdentifier(rawTable) || "dataset_records";
  const dictByName = new Map(dictionary.entries.map((e) => [e.columnName, e]));

  const colNames = dedupeIdentifiers(profile.columns.map((c) => sqlSafeIdentifier(c.name)));
  const colLines: string[] = [];
  const comments: string[] = [];

  const primaryKeyCol = profile.columns.find((col) => {
    const entry = dictByName.get(col.name);
    return (
      entry?.isIdentifierCandidate &&
      col.missingCount === 0 &&
      col.uniqueCount === col.nonNullCount
    );
  });

  profile.columns.forEach((col, idx) => {
    const sqlName = colNames[idx];
    const entry = dictByName.get(col.name);
    const sqlType = sqlTypeForColumn(col);
    const parts = [`  ${sqlName} ${sqlType}`];

    if (col.missingCount === 0 && col.nonNullCount > 0) {
      parts.push("NOT NULL");
    }
    if (primaryKeyCol?.name === col.name) {
      parts.push("PRIMARY KEY");
    }
    colLines.push(parts.join(" "));

    if (entry?.description) {
      const safeDesc = entry.description.replace(/'/g, "''").replace(/\r?\n/g, " ");
      comments.push(`COMMENT ON COLUMN ${tableName}.${sqlName} IS '${safeDesc}';`);
    }
  });

  const lines = [
    `-- Auto-generated by Mizan AI (Dataset Profiling & Automatic Data Dictionary Generator)`,
    `-- Source dataset: ${profile.datasetName} (${profile.rowCount} rows x ${profile.columnCount} cols)`,
    `-- Quality score (heuristic): ${profile.quality.overallScore}/100 (Grade ${profile.quality.grade})`,
    ``,
    `CREATE TABLE IF NOT EXISTS ${tableName} (`,
    colLines.join(",\n"),
    `);`,
  ];

  if (comments.length > 0) {
    lines.push("", "-- Column descriptions from Data Dictionary", ...comments);
  }

  return lines.join("\n");
}

function pandasDtypeForColumn(col: ColumnProfile): string {
  switch (col.inferredType) {
    case "integer":
      return col.missingCount > 0 ? "Int64" : "int64";
    case "float":
      return "float64";
    case "boolean":
      return col.missingCount > 0 ? "boolean" : "bool";
    case "categorical":
      return "category";
    default:
      return "string";
  }
}

/**
 * Generates a ready-to-run Python pandas ingestion & verification script matching
 * the exact inferred column types, date columns, and quality checks.
 */
export function generatePandasSnippet(profile: DatasetProfile): string {
  const dtypeEntries: string[] = [];
  const dateCols: string[] = [];

  for (const col of profile.columns) {
    const escaped = col.name.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    if (col.inferredType === "date") {
      dateCols.push(`"${escaped}"`);
    } else if (col.inferredType !== "empty") {
      dtypeEntries.push(`    "${escaped}": "${pandasDtypeForColumn(col)}",`);
    }
  }

  const lines = [
    `# Auto-generated by Mizan AI (Dataset Profiling & Automatic Data Dictionary Generator)`,
    `# Source dataset: ${profile.datasetName} (${profile.rowCount} rows x ${profile.columnCount} cols)`,
    `import pandas as pd`,
    ``,
    `DTYPES = {`,
    ...dtypeEntries,
    `}`,
    ``,
    `df = pd.read_csv(`,
    `    "${profile.datasetName.replace(/"/g, '\\"')}",`,
    `    dtype=DTYPES,`,
    ...(dateCols.length > 0 ? [`    parse_dates=[${dateCols.join(", ")}],`] : []),
    `    na_values=["", "NA", "N/A", "null", "NULL", "None", "nan", "NaN", "-", "?"],`,
    `)`,
    ``,
    `# Quick quality checks mirroring Mizan AI profile`,
    `print("Shape:", df.shape)`,
    `print("Missing cells:", int(df.isna().sum().sum()))`,
    `print("Duplicate rows:", int(df.duplicated().sum()))`,
  ];

  if (profile.duplicateRowCount > 0) {
    lines.push(``, `# Remove ${profile.duplicateRowCount} detected duplicate row(s)`, `df_clean = df.drop_duplicates()`);
  }

  return lines.join("\n");
}

export interface CorrelationCell {
  row: string;
  col: string;
  r: number | null; // null if < 2 valid numeric pairs or zero variance
  n: number;
}

export interface CorrelationMatrixResult {
  columns: string[];
  matrix: CorrelationCell[][];
}

function parseNumericStrict(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed || isMissingValue(trimmed)) return null;
  const normalized = trimmed.replace(/,/g, "");
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

/**
 * Computes exact pairwise Pearson correlation coefficients (r in [-1, 1])
 * deterministically across numeric columns (integer / float).
 */
export function computeCorrelationMatrix(
  rows: Record<string, string>[],
  columns: ColumnProfile[],
  maxColumns = 10
): CorrelationMatrixResult {
  const numericCols = columns
    .filter((c) => c.inferredType === "integer" || c.inferredType === "float")
    .slice(0, maxColumns)
    .map((c) => c.name);

  if (numericCols.length < 2) {
    return { columns: numericCols, matrix: [] };
  }

  const vectors = new Map<string, Array<number | null>>();
  for (const col of numericCols) {
    vectors.set(
      col,
      rows.map((r) => parseNumericStrict(r[col]))
    );
  }

  const matrix: CorrelationCell[][] = numericCols.map((rowCol) => {
    const xs = vectors.get(rowCol)!;
    return numericCols.map((colCol) => {
      const ys = vectors.get(colCol)!;
      if (rowCol === colCol) {
        const count = xs.filter((v) => v !== null).length;
        return { row: rowCol, col: colCol, r: count >= 2 ? 1 : null, n: count };
      }

      const px: number[] = [];
      const py: number[] = [];
      for (let i = 0; i < xs.length; i++) {
        const x = xs[i];
        const y = ys[i];
        if (x !== null && y !== null) {
          px.push(x);
          py.push(y);
        }
      }

      const n = px.length;
      if (n < 2) {
        return { row: rowCol, col: colCol, r: null, n };
      }

      const meanX = px.reduce((a, b) => a + b, 0) / n;
      const meanY = py.reduce((a, b) => a + b, 0) / n;
      let cov = 0;
      let varX = 0;
      let varY = 0;
      for (let i = 0; i < n; i++) {
        const dx = px[i] - meanX;
        const dy = py[i] - meanY;
        cov += dx * dy;
        varX += dx * dx;
        varY += dy * dy;
      }

      const denom = Math.sqrt(varX * varY);
      if (denom === 0) {
        return { row: rowCol, col: colCol, r: null, n };
      }

      const r = Math.max(-1, Math.min(1, cov / denom));
      return {
        row: rowCol,
        col: colCol,
        r: Math.round(r * 1000) / 1000,
        n,
      };
    });
  });

  return { columns: numericCols, matrix };
}
