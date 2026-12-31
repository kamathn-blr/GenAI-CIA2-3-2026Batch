"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  buildEnrichmentRequestPayload,
  profileCsvText,
} from "@/lib/profiler/profiler";
import type {
  CsvParseMetadata,
  DataDictionaryDocument,
  DataDictionaryEntry,
  DatasetProfile,
  PiiSensitivity,
  SemanticRole,
} from "@/lib/profiler/types";

export const SAMPLE_DATASETS = [
  {
    id: "ecommerce",
    name: "ecommerce_sales.csv",
    label: "E-Commerce Sales",
    hint: "20 rows • 11 columns • duplicates, missing emails, invalid email, URLs",
    badge: "Sample Data",
    path: "/samples/ecommerce_sales.csv",
  },
  {
    id: "students",
    name: "student_records.csv",
    label: "Student Records",
    hint: "16 rows • 10 columns • GPA stats, booleans, missing grades, duplicate row",
    badge: "Sample Data",
    path: "/samples/student_records.csv",
  },
] as const;

export type EnrichmentSource = "none" | "gemini" | "sample_preview";

interface DatasetContextValue {
  profile: DatasetProfile | null;
  dictionary: DataDictionaryDocument | null;
  previewRows: Record<string, string>[];
  parseMeta: CsvParseMetadata | null;
  isSampleData: boolean;
  enrichmentSource: EnrichmentSource;
  loadingSample: boolean;
  enriching: boolean;
  saving: boolean;
  savedId: string | null;
  error: string | null;
  statusMessage: string | null;
  clearNotifications: () => void;
  setError: (msg: string | null) => void;
  loadCsvText: (csvText: string, fileName: string, isSample?: boolean) => boolean;
  loadSampleDataset: (sampleId?: "ecommerce" | "students") => Promise<boolean>;
  enrichWithGemini: () => Promise<boolean>;
  applySampleAiPreview: () => void;
  updateDictionaryEntry: (
    columnName: string,
    updates: Partial<DataDictionaryEntry>
  ) => void;
  saveToHistory: () => Promise<boolean>;
  resetDataset: () => void;
}

const DatasetContext = createContext<DatasetContextValue | null>(null);
const SESSION_KEY = "datadict_active_csv_v1";
const MAX_PERSIST_BYTES = 3_500_000;

export function DatasetProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [dictionary, setDictionary] = useState<DataDictionaryDocument | null>(
    null
  );
  const [previewRows, setPreviewRows] = useState<Record<string, string>[]>([]);
  const [parseMeta, setParseMeta] = useState<CsvParseMetadata | null>(null);
  const [isSampleData, setIsSampleData] = useState(false);
  const [enrichmentSource, setEnrichmentSource] =
    useState<EnrichmentSource>("none");
  const [loadingSample, setLoadingSample] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const clearNotifications = useCallback(() => {
    setError(null);
    setStatusMessage(null);
  }, []);

  const loadCsvText = useCallback(
    (csvText: string, fileName: string, isSample = false) => {
      setError(null);
      setStatusMessage(null);
      try {
        const result = profileCsvText(csvText, fileName);
        setSavedId(null);
        setEnrichmentSource("none");
        setProfile(result.profile);
        setDictionary(result.dictionary);
        setPreviewRows(result.previewRows);
        setParseMeta(result.parseMeta);
        setIsSampleData(isSample);
        try {
          if (csvText.length <= MAX_PERSIST_BYTES) {
            window.sessionStorage.setItem(
              SESSION_KEY,
              JSON.stringify({ csvText, fileName, isSample })
            );
          } else {
            window.sessionStorage.removeItem(SESSION_KEY);
          }
        } catch {
          // Ignore sessionStorage quota issues
        }
        setStatusMessage(
          isSample
            ? `Loaded sample dataset "${fileName}" (${result.profile.rowCount} rows × ${result.profile.columnCount} columns).`
            : `Successfully profiled "${fileName}" (${result.profile.rowCount} rows × ${result.profile.columnCount} columns).`
        );
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to profile CSV.");
        return false;
      }
    },
    []
  );

  const loadSampleDataset = useCallback(
    async (sampleId: "ecommerce" | "students" = "ecommerce") => {
      const sample =
        SAMPLE_DATASETS.find((s) => s.id === sampleId) ?? SAMPLE_DATASETS[0];
      setLoadingSample(true);
      setError(null);
      try {
        const res = await fetch(sample.path);
        if (!res.ok) throw new Error("Failed to load sample CSV dataset.");
        const text = await res.text();
        return loadCsvText(text, sample.name, true);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not load sample dataset."
        );
        return false;
      } finally {
        setLoadingSample(false);
      }
    },
    [loadCsvText]
  );

  const enrichWithGemini = useCallback(async () => {
    if (!profile || !dictionary) return false;
    setError(null);
    setStatusMessage(null);
    setEnriching(true);
    try {
      const payload = buildEnrichmentRequestPayload(profile);
      const res = await fetch("/api/internal/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Gemini enrichment failed.");
      }

      const byCol = new Map<
        string,
        {
          columnName: string;
          suggestedFieldName?: string;
          description: string;
          semanticRole: SemanticRole;
          piiSensitivity: PiiSensitivity;
          qualityNotes: string;
          businessTags: string[];
        }
      >();
      for (const item of json.columns ?? []) {
        byCol.set(item.columnName, item);
      }

      setDictionary({
        ...dictionary,
        aiEnriched: true,
        enrichmentSummary: {
          datasetDomain: json.datasetDomain,
          datasetSummary: json.datasetSummary,
          recommendations: json.recommendations ?? [],
          anomalyExplanations: json.anomalyExplanations ?? [],
          modelUsed: json.modelUsed,
          enrichedAt: json.enrichedAt,
        },
        entries: dictionary.entries.map((entry) => {
          const match = byCol.get(entry.columnName);
          if (!match) return entry;
          return {
            ...entry,
            readableName:
              !entry.userEdited && match.suggestedFieldName
                ? match.suggestedFieldName
                : entry.readableName,
            description: entry.userEdited ? entry.description : match.description,
            descriptionSource: entry.userEdited ? "user_edited" : "gemini_ai",
            semanticRole: match.semanticRole,
            piiSensitivity: match.piiSensitivity,
            qualityNotes: match.qualityNotes || entry.qualityNotes,
            businessTags: match.businessTags ?? [],
            aiEnriched: true,
          };
        }),
      });
      setEnrichmentSource("gemini");
      setStatusMessage(
        `Enriched with live Gemini API (${json.modelUsed}).`
      );
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not enrich dictionary."
      );
      return false;
    } finally {
      setEnriching(false);
    }
  }, [profile, dictionary]);

  /**
   * Clearly labeled local demo preview so reviewers can see the enriched AI Insights
   * and dictionary UI before configuring GEMINI_API_KEY. Never claimed as live Gemini output.
   */
  const applySampleAiPreview = useCallback(() => {
    if (!profile || !dictionary) return;
    setError(null);

    const piiColumns = profile.columns.filter((c) =>
      /email|phone|mobile|name|address/i.test(c.name)
    );
    const missingCols = profile.columns.filter((c) => c.missingCount > 0);
    const invalidCols = profile.columns.filter((c) => c.invalidCount > 0);

    const recommendations: string[] = [];
    if (profile.duplicateRowCount > 0) {
      recommendations.push(
        `Deduplicate ${profile.duplicateRowCount} exact duplicate row(s) before computing KPI aggregations or training downstream models.`
      );
    }
    if (invalidCols.length > 0) {
      recommendations.push(
        `Validate format mismatches in ${invalidCols
          .map((c) => `"${c.name}"`)
          .join(", ")} (e.g., reject malformed email strings on ingestion).`
      );
    }
    if (missingCols.length > 0) {
      recommendations.push(
        `Define imputation or null-handling rules for ${missingCols.length} nullable column(s), prioritizing highest missingness first.`
      );
    }
    if (piiColumns.length > 0) {
      recommendations.push(
        `Apply masking or access controls to potential PII columns: ${piiColumns
          .map((c) => `"${c.name}"`)
          .join(", ")}.`
      );
    }
    recommendations.push(
      "Re-run dataset profiling after ETL updates and version exported dictionaries in Git."
    );

    const domainGuess = profile.datasetName.toLowerCase().includes("student")
      ? "Academic & Student Records (Demo Preview)"
      : profile.datasetName.toLowerCase().includes("ecommerce") ||
          profile.datasetName.toLowerCase().includes("sales")
        ? "E-Commerce Sales Operations (Demo Preview)"
        : "General Tabular Dataset (Demo Preview)";

    setDictionary({
      ...dictionary,
      aiEnriched: false, // Honest: NOT live Gemini output!
      enrichmentSummary: {
        datasetDomain: domainGuess,
        datasetSummary: `This sample preview summarizes ${profile.rowCount} records across ${profile.columnCount} columns (${profile.missingPct}% missing cells, ${profile.duplicateRowCount} duplicate row(s)). Configure GEMINI_API_KEY in .env.local to replace this demo preview with live Gemini AI semantic analysis.`,
        recommendations: recommendations.slice(0, 5),
        anomalyExplanations: invalidCols.slice(0, 3).map((col) => ({
          columnName: col.name,
          anomaly: `${col.invalidCount} format mismatch(es) against "${col.inferredType}"`,
          explanation: `Some entries in "${col.name}" do not follow the dominant ${col.inferredType} pattern (demo preview explanation).`,
          suggestedFix: `Validate "${col.name}" during data entry and clean or flag invalid rows.`,
        })),
        modelUsed: "local-demo-preview (not live Gemini)",
        enrichedAt: new Date().toISOString(),
      },
      entries: dictionary.entries.map((entry) => {
        const lower = entry.columnName.toLowerCase();
        const isHighPii = lower.includes("email") || lower.includes("phone");
        const isMedPii = lower.includes("name") && !lower.includes("product");
        const tags = [entry.dataType, entry.semanticRole.replace("_", "-")];
        if (entry.missingPct > 0) tags.push("nullable");
        if (isHighPii || isMedPii) tags.push("pii-review");
        return {
          ...entry,
          piiSensitivity: isHighPii
            ? "high"
            : isMedPii
              ? "medium"
              : entry.piiSensitivity,
          businessTags: Array.from(new Set(tags)).slice(0, 4),
          aiEnriched: false,
        };
      }),
    });
    setEnrichmentSource("sample_preview");
    setStatusMessage(
      "Loaded clearly labeled local Sample AI Preview (not a live Gemini call). Set GEMINI_API_KEY for real Gemini enrichment."
    );
  }, [profile, dictionary]);

  const updateDictionaryEntry = useCallback(
    (columnName: string, updates: Partial<DataDictionaryEntry>) => {
      setDictionary((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          entries: prev.entries.map((e) =>
            e.columnName === columnName ? { ...e, ...updates } : e
          ),
        };
      });
    },
    []
  );

  const saveToHistory = useCallback(async () => {
    if (!profile || !dictionary) return false;
    setError(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      const res = await fetch("/api/internal/datasets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profile.datasetName,
          profile,
          dictionary,
          aiEnriched: dictionary.aiEnriched,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Could not save dataset.");
      }
      setSavedId(json.dataset?.id ?? null);
      setStatusMessage("Dataset profile and dictionary saved to History.");
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
      return false;
    } finally {
      setSaving(false);
    }
  }, [profile, dictionary]);

  const resetDataset = useCallback(() => {
    setProfile(null);
    setDictionary(null);
    setPreviewRows([]);
    setParseMeta(null);
    setIsSampleData(false);
    setEnrichmentSource("none");
    setSavedId(null);
    setError(null);
    setStatusMessage(null);
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  }, []);

  // Restore last active dataset across page refreshes or Clerk auth redirects
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const raw = window.sessionStorage.getItem(SESSION_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as {
          csvText?: string;
          fileName?: string;
          isSample?: boolean;
        };
        if (parsed.csvText && parsed.fileName) {
          const result = profileCsvText(parsed.csvText, parsed.fileName);
          setProfile((prev) => prev ?? result.profile);
          setDictionary((prev) => prev ?? result.dictionary);
          setPreviewRows((prev) => (prev.length ? prev : result.previewRows));
          setParseMeta((prev) => prev ?? result.parseMeta);
          setIsSampleData((prev) => prev || Boolean(parsed.isSample));
        }
      } catch {
        // Ignore corrupted session entry
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <DatasetContext.Provider
      value={{
        profile,
        dictionary,
        previewRows,
        parseMeta,
        isSampleData,
        enrichmentSource,
        loadingSample,
        enriching,
        saving,
        savedId,
        error,
        statusMessage,
        clearNotifications,
        setError,
        loadCsvText,
        loadSampleDataset,
        enrichWithGemini,
        applySampleAiPreview,
        updateDictionaryEntry,
        saveToHistory,
        resetDataset,
      }}
    >
      {children}
    </DatasetContext.Provider>
  );
}

export function useDataset() {
  const ctx = useContext(DatasetContext);
  if (!ctx) {
    throw new Error("useDataset must be used inside DatasetProvider");
  }
  return ctx;
}
