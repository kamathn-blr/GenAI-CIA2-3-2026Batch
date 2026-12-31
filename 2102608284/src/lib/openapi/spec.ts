export function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: "3.1.0",
    "x-submission-status": "pending_faculty_review",
    info: {
      title: "Dataset Profiling & Automatic Data Dictionary Generator API",
      version: "1.0.0",
      description:
        "External REST API reusing the dashboard's deterministic profiling, data dictionary generation, and Gemini AI enrichment engines. Protected by SHA-256 hashed, scope-based API keys. NOTE: Not yet submission-ready — pending faculty-reviewed live API key authentication/authorization integration checkpoint (see API_CHECKPOINT.md).",
    },
    servers: [
      {
        url: baseUrl,
        description: "Current server",
      },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Pass your API key as `Authorization: Bearer dda_live_...`",
        },
        ApiKeyHeader: {
          type: "apiKey",
          in: "header",
          name: "x-api-key",
          description: "Alternative header: `x-api-key: dda_live_...`",
        },
      },
      schemas: {
        ApiMeta: {
          type: "object",
          properties: {
            version: { type: "string", example: "1.0.0" },
            timestamp: { type: "string", format: "date-time" },
          },
        },
        ApiErrorEnvelope: {
          type: "object",
          properties: {
            ok: { type: "boolean", enum: [false] },
            error: {
              type: "object",
              properties: {
                code: { type: "string", example: "UNAUTHORIZED" },
                message: { type: "string" },
                details: { type: "object" },
              },
              required: ["code", "message"],
            },
            meta: { $ref: "#/components/schemas/ApiMeta" },
          },
        },
        DatasetInput: {
          type: "object",
          properties: {
            datasetName: { type: "string", example: "students.csv" },
            csvText: {
              type: "string",
              example: "id,email,score\n1,a@uni.edu,95\n2,b@uni.edu,88",
            },
            rows: {
              type: "array",
              items: { type: "object" },
            },
            save: { type: "boolean", default: false },
          },
        },
      },
    },
    paths: {
      "/api/v1/health": {
        get: {
          summary: "Application health information",
          description:
            "Public endpoint returning service health, submission checkpoint status, and dependency configuration flags (never exposes secret keys).",
          responses: {
            "200": {
              description: "Consistent success envelope `{ ok: true, data, meta }`",
            },
          },
        },
      },
      "/api/v1/profile": {
        post: {
          summary: "Dataset profiling",
          description:
            "Required scope: `profile:create`. Accepts either `Content-Type: text/csv` or JSON `{ datasetName, csvText | rows, save }`. Returns exact profiling stats, baseline dictionary, and parse metadata.",
          security: [{ BearerAuth: [] }, { ApiKeyHeader: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/DatasetInput" },
              },
              "text/csv": {
                schema: { type: "string" },
              },
            },
          },
          responses: {
            "200": { description: "`{ ok: true, data: { savedId, profile, dictionary, parseMeta }, meta }`" },
            "400": { description: "Invalid CSV or payload", content: { "application/json": { schema: { $ref: "#/components/schemas/ApiErrorEnvelope" } } } },
            "401": { description: "Missing, invalid, revoked, or expired API key" },
            "403": { description: "Missing `profile:create` scope" },
            "413": { description: "CSV body exceeds 4 MB limit" },
            "429": { description: "Per-key rate limit exceeded" },
            "503": { description: "Supabase API key store not configured" },
          },
        },
      },
      "/api/v1/dictionary": {
        post: {
          summary: "Deterministic data dictionary generation",
          description:
            "Required scope: `profile:create`. Generates a deterministic data dictionary (zero AI dependency) from CSV text or JSON rows, plus a redacted AI summary preview.",
          security: [{ BearerAuth: [] }, { ApiKeyHeader: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/DatasetInput" },
              },
              "text/csv": {
                schema: { type: "string" },
              },
            },
          },
          responses: {
            "200": { description: "`{ ok: true, data: { datasetName, rowCount, columnCount, dictionary, redactedAiSummaryPreview }, meta }`" },
            "400": { description: "Invalid CSV or request payload" },
            "401": { description: "Unauthorized" },
            "403": { description: "Missing `profile:create` scope" },
            "413": { description: "CSV body exceeds 4 MB limit" },
            "503": { description: "Supabase API key store not configured" },
          },
        },
      },
      "/api/v1/dictionary/enrich": {
        post: {
          summary: "AI-assisted insights via Gemini",
          description:
            "Required scope: `dictionary:enrich`. Send compact, redacted column metadata to Gemini for business-friendly names, descriptions, domain summary, cleaning recommendations, and plain-language anomaly explanations.",
          security: [{ BearerAuth: [] }, { ApiKeyHeader: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["datasetName", "rowCount", "columnCount", "columns"],
                  properties: {
                    datasetName: { type: "string" },
                    rowCount: { type: "integer" },
                    columnCount: { type: "integer" },
                    missingPct: { type: "number" },
                    duplicateRowCount: { type: "integer" },
                    warnings: { type: "array", items: { type: "string" } },
                    columns: {
                      type: "array",
                      items: {
                        type: "object",
                        required: [
                          "name",
                          "inferredType",
                          "nullable",
                          "missingPct",
                          "uniqueCount",
                        ],
                        properties: {
                          name: { type: "string" },
                          inferredType: { type: "string" },
                          nullable: { type: "boolean" },
                          missingPct: { type: "number" },
                          uniqueCount: { type: "integer" },
                          redactedForPrivacy: { type: "boolean" },
                          sampleValues: { type: "array", items: { type: "string" } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "`{ ok: true, data: { modelUsed, enrichedAt, datasetDomain, datasetSummary, recommendations, anomalyExplanations, columns }, meta }`" },
            "400": { description: "Validation failed" },
            "401": { description: "Unauthorized or invalid Gemini key" },
            "403": { description: "Missing `dictionary:enrich` scope" },
            "429": { description: "API or Gemini quota limit exceeded" },
            "502": { description: "Gemini error or malformed output" },
            "503": { description: "Supabase or GEMINI_API_KEY not configured" },
            "504": { description: "Gemini request timed out (20s)" },
          },
        },
      },
      "/api/v1/datasets": {
        get: {
          summary: "List saved dataset profiles",
          description: "Required scope: `datasets:read`.",
          security: [{ BearerAuth: [] }, { ApiKeyHeader: [] }],
          responses: {
            "200": { description: "Array of saved dataset summaries" },
            "401": { description: "Unauthorized" },
            "403": { description: "Missing `datasets:read` scope" },
          },
        },
      },
      "/api/v1/datasets/{id}": {
        get: {
          summary: "Get a saved dataset profile & data dictionary",
          description: "Required scope: `datasets:read`.",
          security: [{ BearerAuth: [] }, { ApiKeyHeader: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          responses: {
            "200": { description: "Full saved dataset record" },
            "404": { description: "Dataset not found" },
          },
        },
        delete: {
          summary: "Delete a saved dataset profile",
          description: "Required scope: `datasets:delete`.",
          security: [{ BearerAuth: [] }, { ApiKeyHeader: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          responses: {
            "200": { description: "Deleted confirmation" },
            "403": { description: "Missing `datasets:delete` scope" },
            "404": { description: "Dataset not found" },
          },
        },
      },
      "/api/v1/datasets/{id}/export": {
        get: {
          summary: "Export a saved data dictionary report",
          description: "Required scope: `reports:export`.",
          security: [{ BearerAuth: [] }, { ApiKeyHeader: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
            {
              name: "format",
              in: "query",
              required: false,
              schema: { type: "string", enum: ["json", "csv", "md"], default: "json" },
            },
          ],
          responses: {
            "200": { description: "Exported file download" },
            "400": { description: "Unsupported format" },
            "403": { description: "Missing `reports:export` scope" },
            "404": { description: "Dataset not found" },
          },
        },
      },
    },
  };
}
