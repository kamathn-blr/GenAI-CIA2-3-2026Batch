import { z } from "zod";

export const API_SCOPES = [
  "profile:create",
  "dictionary:enrich",
  "datasets:read",
  "reports:export",
  "datasets:delete",
] as const;

export type ApiScope = (typeof API_SCOPES)[number];

export const SCOPE_DESCRIPTIONS: Record<ApiScope, string> = {
  "profile:create": "Upload/send datasets to POST /api/v1/profile",
  "dictionary:enrich": "Enrich dictionaries via Gemini at POST /api/v1/dictionary/enrich",
  "datasets:read": "List and read saved profiles at GET /api/v1/datasets",
  "reports:export": "Export reports at GET /api/v1/datasets/{id}/export",
  "datasets:delete": "Delete saved profiles at DELETE /api/v1/datasets/{id}",
};

export const enrichColumnSchema = z.object({
  name: z.string().min(1).max(200),
  inferredType: z.string().min(1).max(40),
  nullable: z.boolean(),
  missingPct: z.number().min(0).max(100),
  uniqueCount: z.number().int().min(0),
  isConstant: z.boolean().optional().default(false),
  isMixedType: z.boolean().optional().default(false),
  isUniqueKeyCandidate: z.boolean().optional().default(false),
  invalidCount: z.number().int().min(0).optional().default(0),
  redactedForPrivacy: z.boolean().optional().default(false),
  sampleValues: z.array(z.string().max(80)).max(5).default([]),
  numericRange: z
    .object({
      min: z.number(),
      max: z.number(),
      mean: z.number(),
      median: z.number().optional(),
      stdDev: z.number().optional(),
    })
    .nullable()
    .optional(),
  dateRange: z
    .object({
      minDate: z.string(),
      maxDate: z.string(),
      spanDays: z.number(),
    })
    .nullable()
    .optional(),
});

export const enrichRequestSchema = z.object({
  datasetName: z.string().min(1).max(200),
  rowCount: z.number().int().min(1),
  columnCount: z.number().int().min(1).max(150),
  missingPct: z.number().min(0).max(100).optional().default(0),
  duplicateRowCount: z.number().int().min(0).optional().default(0),
  warnings: z.array(z.string().max(300)).max(25).optional().default([]),
  columns: z.array(enrichColumnSchema).min(1).max(150),
});

export const geminiEnrichmentResponseSchema = z.object({
  datasetDomain: z.string().min(1).max(120),
  datasetSummary: z.string().min(1).max(700),
  recommendations: z.array(z.string().max(300)).max(8).default([]),
  anomalyExplanations: z
    .array(
      z.object({
        columnName: z.string().min(1).max(200),
        anomaly: z.string().min(1).max(160),
        explanation: z.string().min(1).max(400),
        suggestedFix: z.string().min(1).max(300),
      })
    )
    .max(10)
    .default([]),
  columns: z.array(
    z.object({
      columnName: z.string(),
      suggestedFieldName: z.string().min(1).max(120),
      description: z.string().min(1).max(500),
      semanticRole: z.enum([
        "identifier",
        "dimension",
        "metric",
        "timestamp",
        "contact",
        "flag",
        "free_text",
        "unknown",
      ]),
      piiSensitivity: z.enum(["none", "low", "medium", "high"]),
      qualityNotes: z.string().max(300),
      businessTags: z.array(z.string().max(40)).max(5).default([]),
    })
  ),
});

export const createApiKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
  scopes: z.array(z.enum(API_SCOPES)).min(1),
  rateLimitPerMin: z.number().int().min(1).max(300).optional().default(20),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional().default(null),
});

export const profileApiJsonSchema = z.object({
  datasetName: z.string().trim().min(1).max(200).optional().default("api_dataset.csv"),
  csvText: z.string().min(1).max(4_000_000).optional(),
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(25_000).optional(),
  save: z.boolean().optional().default(false),
});

export const saveDatasetSchema = z.object({
  name: z.string().trim().min(1).max(200),
  profile: z.record(z.string(), z.unknown()),
  dictionary: z.record(z.string(), z.unknown()),
  aiEnriched: z.boolean().optional().default(false),
});

export const adminLoginSchema = z.object({
  password: z.string().min(1).max(200),
});
