import assert from "node:assert/strict";
import test from "node:test";
import Papa from "papaparse";
import {
  buildExportFilename,
  exportAsMarkdown,
  exportDictionaryAsCsv,
  exportDictionaryAsJson,
  exportProfileAsJson,
  PROJECT_TITLE,
} from "../src/lib/export/formatters";
import { profileCsvText } from "../src/lib/profiler/profiler";

test("buildExportFilename generates meaningful, safe filenames with ISO date", () => {
  const fixedDate = new Date("2026-12-20T12:00:00Z");
  assert.equal(
    buildExportFilename("E-Commerce Sales.csv", "profile", "json", fixedDate),
    "e-commerce-sales-profile-2026-12-20.json"
  );
  assert.equal(
    buildExportFilename("Student_Records.csv", "dictionary", "csv", fixedDate),
    "student-records-dictionary-2026-12-20.csv"
  );
  assert.equal(
    buildExportFilename("Café Data (v2).csv", "report", "md", fixedDate),
    "cafe-data-v2-report-2026-12-20.md"
  );
});

test("CSV, JSON, and Markdown exports round-trip commas, quotes, and non-ASCII Unicode intact", () => {
  const trickyCsv = [
    'id,city_note,price_label,localized_name',
    '1,"München, Café ""Zum König""",₹1250.50,日本語テスト',
    '2,"São Paulo, Brasil",€99.95,"José ""Pepe"" García"',
    '3,"Bengaluru, India",£42.00,नमस्ते',
  ].join("\n");

  const { profile, dictionary } = profileCsvText(trickyCsv, "Unicode Café.csv");
  // Add an edited description containing commas, quotes, and non-ASCII characters
  dictionary.entries[1].description =
    'City & café note, e.g. "München, Café" — supports ₹/€/£ and naïve accents.';
  dictionary.entries[1].descriptionSource = "user_edited";
  dictionary.entries[1].userEdited = true;

  // 1. Profile JSON export
  const profileJson = exportProfileAsJson(profile);
  const parsedProfile = JSON.parse(profileJson);
  assert.equal(parsedProfile.projectTitle, PROJECT_TITLE);
  assert.equal(parsedProfile.exportType, "dataset_profile");
  assert.equal(parsedProfile.profile.rowCount, 3);
  assert.ok(parsedProfile.exportedAt);

  // 2. Data Dictionary JSON export
  const dictJson = exportDictionaryAsJson(dictionary);
  const parsedDict = JSON.parse(dictJson);
  assert.equal(parsedDict.projectTitle, PROJECT_TITLE);
  assert.equal(parsedDict.exportType, "data_dictionary");
  assert.equal(
    parsedDict.dictionary.entries[1].description,
    dictionary.entries[1].description
  );
  assert.ok(
    parsedDict.dictionary.entries[3].sampleValues.includes("日本語テスト")
  );

  // 3. Data Dictionary CSV export (UTF-8 BOM + strict round-trip parse via PapaParse!)
  const csvOut = exportDictionaryAsCsv(dictionary);
  assert.equal(csvOut.startsWith("\uFEFF"), true);
  const reparsed = Papa.parse<string[]>(csvOut.slice(1), {
    header: true,
    skipEmptyLines: true,
  });
  assert.equal(reparsed.errors.length, 0);
  const rows = reparsed.data as unknown as Record<string, string>[];
  assert.equal(rows.length, 4);
  assert.equal(
    rows[1]["Description (Inferred / Edited)"],
    dictionary.entries[1].description
  );
  assert.ok(rows[1]["Example Values"].includes('München, Café "Zum König"'));
  assert.ok(rows[3]["Example Values"].includes("日本語テスト"));
  assert.ok(rows[3]["Example Values"].includes("नमस्ते"));
  assert.ok(rows[3]["Example Values"].includes('José "Pepe" García'));

  // 4. Markdown profiling report (without AI insights)
  const mdNoAi = exportAsMarkdown(profile, dictionary);
  assert.ok(mdNoAi.includes(PROJECT_TITLE));
  assert.ok(mdNoAi.includes("## 1. Dataset Summary"));
  assert.ok(mdNoAi.includes("## 2. Column Statistics"));
  assert.ok(mdNoAi.includes("## 3. Data Quality Observations"));
  assert.ok(mdNoAi.includes("## 4. Data Dictionary"));
  assert.ok(mdNoAi.includes("## 5. AI Insights"));
  assert.ok(mdNoAi.includes("Generation Date:"));
  assert.ok(mdNoAi.includes("München, Café"));
  assert.ok(mdNoAi.includes("日本語テスト"));

  // 5. Markdown profiling report (WITH AI insights)
  dictionary.aiEnriched = true;
  dictionary.enrichmentSummary = {
    datasetDomain: "International Retail",
    datasetSummary: "Multilingual catalog test with €, £, and ₹ prices.",
    recommendations: ["Normalize currency symbols into a separate column."],
    anomalyExplanations: [
      {
        columnName: "city_note",
        anomaly: "Embedded quotes",
        explanation: "Strings contain escaped double quotes and commas.",
        suggestedFix: "Ensure downstream ETL uses RFC 4180 CSV parsing.",
      },
    ],
    modelUsed: "gemini-3.5-flash-lite",
    enrichedAt: "2026-12-20T12:00:00Z",
  };
  const mdWithAi = exportAsMarkdown(profile, dictionary);
  assert.ok(mdWithAi.includes("Live Gemini"));
  assert.ok(mdWithAi.includes("International Retail"));
  assert.ok(mdWithAi.includes("Normalize currency symbols"));
  assert.ok(mdWithAi.includes("Plain-Language Anomaly Explanations"));
});
