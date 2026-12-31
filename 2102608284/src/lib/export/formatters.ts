import type { DataDictionaryDocument, DatasetProfile } from "../profiler/types";

export const PROJECT_TITLE =
  "Dataset Profiling and Automatic Data Dictionary Generator";

/**
 * Generates a safe, meaningful filename slug with ISO date (YYYY-MM-DD).
 * Example: buildExportFilename("E-Commerce Sales.csv", "dictionary", "csv")
 *          -> "e-commerce-sales-dictionary-2026-12-20.csv"
 */
export function buildExportFilename(
  datasetName: string,
  artifact: "profile" | "dictionary" | "report",
  extension: "json" | "csv" | "md",
  date = new Date()
): string {
  const withoutExt = datasetName.replace(/\.[^.]+$/, "");
  const slug =
    withoutExt
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "dataset";
  const isoDate = date.toISOString().slice(0, 10);
  return `${slug}-${artifact}-${isoDate}.${extension}`;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeMdCell(value: unknown): string {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

/**
 * 1. Dataset Profile JSON export (full statistical profile + project metadata).
 */
export function exportProfileAsJson(profile: DatasetProfile): string {
  return JSON.stringify(
    {
      projectTitle: PROJECT_TITLE,
      exportType: "dataset_profile",
      exportedAt: new Date().toISOString(),
      qualityScoreNote:
        "Heuristic estimate computed as 0.55 * Completeness + 0.25 * Uniqueness + 0.20 * Consistency.",
      profile,
    },
    null,
    2
  );
}

/**
 * 2. Data Dictionary CSV export (RFC 4180 escaped + UTF-8 BOM for clean Excel Unicode support).
 */
export function exportDictionaryAsCsv(dictionary: DataDictionaryDocument): string {
  const headers = [
    "Original Column Name",
    "Suggested Readable Name",
    "Inferred Data Type",
    "Semantic Role",
    "Nullable",
    "Unique Count",
    "Missing %",
    "Identifier Candidate",
    "Identifier Reason",
    "PII Sensitivity",
    "Description (Inferred / Edited)",
    "Description Source",
    "Validation Observations",
    "Example Values",
    "Business Tags",
  ];

  const rows = dictionary.entries.map((entry) => [
    entry.columnName,
    entry.readableName,
    entry.dataType,
    entry.semanticRole,
    entry.nullable ? "Yes" : "No",
    entry.uniqueCount,
    `${entry.missingPct}%`,
    entry.isIdentifierCandidate ? "Yes" : "No",
    entry.identifierReason,
    entry.piiSensitivity,
    entry.description,
    entry.descriptionSource,
    entry.validationObservations.join(" | "),
    entry.sampleValues.length > 0
      ? entry.sampleValues.join(" | ")
      : "None (empty column)",
    entry.businessTags.join("; "),
  ]);

  const body = [headers, ...rows]
    .map((line) => line.map(escapeCsvCell).join(","))
    .join("\r\n");

  // Prefix UTF-8 BOM so Microsoft Excel properly renders non-ASCII characters (é, ₹, 日本語, etc.)
  return `\uFEFF${body}`;
}

/**
 * 3. Data Dictionary JSON export (dictionary document + project metadata).
 */
export function exportDictionaryAsJson(
  dictionary: DataDictionaryDocument
): string {
  return JSON.stringify(
    {
      projectTitle: PROJECT_TITLE,
      exportType: "data_dictionary",
      exportedAt: new Date().toISOString(),
      dictionary,
    },
    null,
    2
  );
}

/**
 * Combined JSON export (kept for external API `/export?format=json` compatibility).
 */
export function exportAsJson(
  profile: DatasetProfile,
  dictionary: DataDictionaryDocument
): string {
  return JSON.stringify(
    {
      projectTitle: PROJECT_TITLE,
      exportType: "full_report",
      exportedAt: new Date().toISOString(),
      dataset: profile,
      dataDictionary: dictionary,
    },
    null,
    2
  );
}

/**
 * 4. Human-readable Markdown profiling report containing all required sections:
 *    Project title, Dataset summary, Column statistics, Data quality observations,
 *    Data dictionary, AI insights (when available), and Generation date.
 */
export function exportAsMarkdown(
  profile: DatasetProfile,
  dictionary: DataDictionaryDocument
): string {
  const generatedAt = new Date().toISOString();
  const lines: string[] = [];

  lines.push(`# ${PROJECT_TITLE}`);
  lines.push("");
  lines.push(`## Profiling Report: \`${profile.datasetName}\``);
  lines.push("");
  lines.push(`- **Generation Date:** ${generatedAt}`);
  lines.push(
    `- **AI Insights Included:** ${
      dictionary.enrichmentSummary
        ? dictionary.aiEnriched
          ? `Yes (Live Gemini — \`${dictionary.enrichmentSummary.modelUsed}\`)`
          : `Local Demo Preview (\`${dictionary.enrichmentSummary.modelUsed}\` — NOT live Gemini)`
        : "No (deterministic baseline only)"
    }`
  );
  lines.push("");

  // Section 1: Dataset Summary
  lines.push(`## 1. Dataset Summary`);
  lines.push("");
  lines.push(`| Metric | Value |`);
  lines.push(`| :--- | :--- |`);
  lines.push(`| Dataset Name | \`${escapeMdCell(profile.datasetName)}\` |`);
  lines.push(`| Rows | ${profile.rowCount} |`);
  lines.push(`| Columns | ${profile.columnCount} |`);
  lines.push(`| Total Cells | ${profile.totalCells} |`);
  lines.push(`| Missing Cells | ${profile.missingCells} (${profile.missingPct}%) |`);
  lines.push(`| Duplicate Rows | ${profile.duplicateRowCount} (${profile.duplicateRowPct}%) |`);
  lines.push(`| Estimated Size | ${(profile.estimatedSizeBytes / 1024).toFixed(2)} KB |`);
  lines.push(
    `| Heuristic Quality Score | **${profile.quality.overallScore}/100 (Grade ${profile.quality.grade})** |`
  );
  lines.push(
    `| Formula Components | Completeness ${profile.quality.completenessScore}% (55%) • Uniqueness ${profile.quality.uniquenessScore}% (25%) • Consistency ${profile.quality.consistencyScore}% (20%) |`
  );
  lines.push("");
  lines.push(
    `> *Note:* The quality score is a **heuristic estimate**, not a formal domain validity audit.`
  );
  lines.push("");

  // Section 2: Column Statistics
  lines.push(`## 2. Column Statistics`);
  lines.push("");
  lines.push(
    `| Column | Type (Conf.) | Total / Missing | Unique / Repeated | Key Stats (Numeric / Date / Length) | Flags |`
  );
  lines.push(`| :--- | :--- | :--- | :--- | :--- | :--- |`);
  for (const c of profile.columns) {
    const statParts: string[] = [];
    if (c.numericStats) {
      statParts.push(
        `min ${c.numericStats.min}, max ${c.numericStats.max}, mean ${c.numericStats.mean}, median ${c.numericStats.median}, σ ${c.numericStats.stdDev}`
      );
    }
    if (c.dateStats) {
      statParts.push(
        `${c.dateStats.minDate} → ${c.dateStats.maxDate} (${c.dateStats.spanDays} days)`
      );
    }
    if (c.minLength !== null && c.maxLength !== null) {
      statParts.push(`len ${c.minLength}–${c.maxLength}`);
    }
    if (c.topValues.length > 0) {
      statParts.push(
        `top: ${escapeMdCell(c.topValues[0].value)} (${c.topValues[0].count})`
      );
    }
    const flags: string[] = [];
    if (c.isEmpty) flags.push("Empty");
    if (c.isConstant) flags.push("Constant");
    if (c.isMixedType) flags.push("Mixed");
    if (c.invalidCount > 0) flags.push(`${c.invalidCount} invalid`);

    lines.push(
      `| \`${escapeMdCell(c.name)}\` | ${c.inferredType} (${c.typeConfidence}%) | ${
        c.totalValues
      } / ${c.missingCount} (${c.missingPct}%) | ${c.uniqueCount} / ${
        c.duplicateValueCount
      } (${c.duplicateValuePct}%) | ${
        statParts.length > 0 ? statParts.join("; ") : "—"
      } | ${flags.length > 0 ? flags.join(", ") : "OK"} |`
    );
  }
  lines.push("");

  // Section 3: Data Quality Observations
  lines.push(`## 3. Data Quality Observations`);
  lines.push("");
  if (profile.warnings.length === 0) {
    lines.push(`No automated data quality warnings were triggered.`);
  } else {
    for (const w of profile.warnings) {
      lines.push(`- ${w}`);
    }
  }
  if (profile.duplicateSamples.length > 0) {
    lines.push("");
    lines.push(
      `- **Sample Duplicate Rows:** ${profile.duplicateSamples
        .slice(0, 5)
        .map((d) => `Row ${d.rowNumber} duplicates Row ${d.duplicateOfRow}`)
        .join("; ")}`
    );
  }
  lines.push("");

  // Section 4: Data Dictionary
  lines.push(`## 4. Data Dictionary`);
  lines.push("");
  lines.push(
    `> *Fact vs. Inference:* Counts, missing %, unique counts, identifier flags, and validation observations are **measured deterministically**. Descriptions are labeled by source (\`deterministic\`, \`gemini_ai\`, or \`user_edited\`).`
  );
  lines.push("");
  lines.push(
    `| Original Column | Suggested Name | Type | Identifier | Missing % | Unique | Source | Description | Validation Observations |`
  );
  lines.push(
    `| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |`
  );
  for (const e of dictionary.entries) {
    lines.push(
      `| \`${escapeMdCell(e.columnName)}\` | ${escapeMdCell(e.readableName)} | ${
        e.dataType
      } | ${e.isIdentifierCandidate ? "Yes" : "No"} | ${e.missingPct}% | ${
        e.uniqueCount
      } | ${e.descriptionSource} | ${escapeMdCell(
        e.description
      )} | ${escapeMdCell(e.validationObservations.join("; "))} |`
    );
  }
  lines.push("");

  // Section 5: AI Insights (when available)
  if (dictionary.enrichmentSummary) {
    const s = dictionary.enrichmentSummary;
    lines.push(`## 5. AI Insights & Recommendations`);
    lines.push("");
    lines.push(
      `- **Source:** ${
        dictionary.aiEnriched
          ? `Live Gemini AI (\`${s.modelUsed}\`)`
          : `Local Demo Preview (\`${s.modelUsed}\` — NOT live Gemini)`
      }`
    );
    lines.push(`- **Estimated Domain:** ${escapeMdCell(s.datasetDomain)}`);
    lines.push(`- **Summary:** ${escapeMdCell(s.datasetSummary)}`);
    lines.push("");

    if (s.recommendations.length > 0) {
      lines.push(`### Suggested Data-Cleaning Actions`);
      lines.push("");
      for (const rec of s.recommendations) {
        lines.push(`- ${rec}`);
      }
      lines.push("");
    }

    if (s.anomalyExplanations.length > 0) {
      lines.push(`### Plain-Language Anomaly Explanations`);
      lines.push("");
      for (const a of s.anomalyExplanations) {
        lines.push(
          `- **\`${escapeMdCell(a.columnName)}\` — ${escapeMdCell(
            a.anomaly
          )}:** ${escapeMdCell(a.explanation)} *Suggested fix:* ${escapeMdCell(
            a.suggestedFix
          )}`
        );
      }
      lines.push("");
    }
  } else {
    lines.push(`## 5. AI Insights`);
    lines.push("");
    lines.push(
      `No AI insights were generated for this report. The statistical profile and baseline data dictionary above are complete without AI.`
    );
    lines.push("");
  }

  return lines.join("\n");
}
