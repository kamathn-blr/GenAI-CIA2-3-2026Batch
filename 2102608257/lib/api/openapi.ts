import { getOrComputeStaticCache } from "@/lib/cache/reference-cache";
import { API_KEY_SCOPES, API_KEY_SCOPE_DESCRIPTIONS } from "@/lib/validation/api-keys";

export interface OpenApiOperationSummary {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  tag: string;
  summary: string;
  description: string;
  auth: "bearer_or_session" | "session_only" | "public";
  requiredScope?: string;
  parameters?: Array<{
    name: string;
    in: "path" | "query";
    required?: boolean;
    type: string;
    description: string;
  }>;
  requestBodyExample?: Record<string, unknown>;
}

/**
 * Single source of truth for the WattWise OpenAPI 3.0.3 specification.
 * Memoized per serverUrl so repeated schema requests never rebuild the JSON object.
 */
export function getOpenApiSpecification(serverUrl = "/"): Record<string, unknown> {
  return getOrComputeStaticCache(`openapi:${serverUrl}`, () => ({
    openapi: "3.0.3",
    info: {
      title: "WattWise External REST API",
      version: "1.0.0",
      description:
        "Versioned REST API for electricity bill tracking, deterministic consumption analytics, explainable anomaly detection, weighted moving average forecasting, tariff estimation, grounded AI assistance, PDF reports, and scoped API key management.",
    },
    servers: [
      {
        url: serverUrl,
        description: "Current WattWise deployment",
      },
    ],
    tags: [
      { name: "Bills", description: "Manage verified and draft electricity bills" },
      { name: "Analytics", description: "Verified consumption and expense metrics" },
      { name: "Anomalies", description: "Deterministic statistical anomaly findings" },
      { name: "Forecast", description: "Consumption and tariff cost estimates" },
      { name: "Assistant", description: "Grounded AI energy assistant" },
      { name: "Reports", description: "Downloadable PDF and JSON energy reports" },
      { name: "API Keys", description: "Session-authenticated API key lifecycle management" },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "WattWise API Key (ww_live_...)",
          description:
            "Pass your scoped API key in `Authorization: Bearer ww_live_...`. Query parameter keys are rejected.",
        },
        SessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: "sb-access-token",
          description: "Authenticated web session cookie (required for API key management).",
        },
      },
      schemas: {
        ErrorResponse: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message"],
              properties: {
                code: { type: "string", example: "VALIDATION_ERROR" },
                message: { type: "string", example: "Invalid request parameters." },
                details: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      field: { type: "string" },
                      message: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
        Pagination: {
          type: "object",
          properties: {
            page: { type: "integer", minimum: 1 },
            pageSize: { type: "integer", minimum: 1, maximum: 100 },
            total: { type: "integer", minimum: 0 },
            totalPages: { type: "integer", minimum: 1 },
          },
        },
        Bill: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            user_id: { type: "string", format: "uuid" },
            provider_name: { type: "string" },
            billing_period_start: { type: "string", format: "date" },
            billing_period_end: { type: "string", format: "date" },
            units_consumed_kwh: { type: "number", minimum: 0 },
            total_amount: { type: "number", minimum: 0 },
            currency: { type: "string", example: "INR" },
            source_type: { type: "string", enum: ["manual", "upload"] },
            verification_status: { type: "string", enum: ["verified", "needs_review"] },
          },
        },
        ApiKeySummary: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            name: { type: "string" },
            key_prefix: { type: "string", example: "ww_live_AbCdEf" },
            scopes: {
              type: "array",
              items: { type: "string", enum: [...API_KEY_SCOPES] },
            },
            last_used_at: { type: "string", format: "date-time", nullable: true },
            expires_at: { type: "string", format: "date-time", nullable: true },
            revoked_at: { type: "string", format: "date-time", nullable: true },
            created_at: { type: "string", format: "date-time" },
          },
        },
      },
    },
    "x-api-key-scopes": API_KEY_SCOPE_DESCRIPTIONS,
    paths: {
      "/api/v1/bills": {
        get: {
          tags: ["Bills"],
          summary: "List electricity bills (paginated)",
          security: [{ BearerAuth: ["bills:read"] }, { SessionCookie: [] }],
          parameters: [
            { name: "page", in: "query", schema: { type: "integer", default: 1 } },
            { name: "pageSize", in: "query", schema: { type: "integer", default: 20 } },
            {
              name: "status",
              in: "query",
              schema: { type: "string", enum: ["all", "verified", "needs_review"] },
            },
            { name: "provider", in: "query", schema: { type: "string" } },
            { name: "from", in: "query", schema: { type: "string", format: "date" } },
            { name: "to", in: "query", schema: { type: "string", format: "date" } },
          ],
          responses: {
            "200": { description: "Paginated bills list" },
            "400": { description: "Validation error", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
            "401": { description: "Unauthorized" },
            "403": { description: "Insufficient scope (requires bills:read)" },
            "429": { description: "Rate limit exceeded" },
          },
        },
        post: {
          tags: ["Bills"],
          summary: "Create a manual electricity bill",
          security: [{ BearerAuth: ["bills:write"] }, { SessionCookie: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                example: {
                  provider_name: "BESCOM",
                  billing_period_start: "2026-03-01",
                  billing_period_end: "2026-03-31",
                  units_consumed_kwh: 280,
                  total_amount: 2150,
                  currency: "INR",
                },
              },
            },
          },
          responses: {
            "201": { description: "Created bill with optional duplicate warnings" },
            "400": { description: "Validation error" },
            "401": { description: "Unauthorized" },
            "403": { description: "Insufficient scope (requires bills:write)" },
          },
        },
      },
      "/api/v1/bills/{id}": {
        get: {
          tags: ["Bills"],
          summary: "Get a single bill by ID",
          security: [{ BearerAuth: ["bills:read"] }, { SessionCookie: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          responses: {
            "200": { description: "Bill details" },
            "404": { description: "Bill not found" },
          },
        },
        patch: {
          tags: ["Bills"],
          summary: "Update a bill by ID",
          security: [{ BearerAuth: ["bills:write"] }, { SessionCookie: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          responses: {
            "200": { description: "Updated bill" },
            "404": { description: "Bill not found" },
          },
        },
        delete: {
          tags: ["Bills"],
          summary: "Delete a bill by ID",
          security: [{ BearerAuth: ["bills:write"] }, { SessionCookie: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          responses: {
            "200": { description: "Deletion confirmation" },
            "404": { description: "Bill not found" },
          },
        },
      },
      "/api/v1/analytics": {
        get: {
          tags: ["Analytics"],
          summary: "Get verified consumption and expense analytics",
          security: [{ BearerAuth: ["analytics:read"] }, { SessionCookie: [] }],
          parameters: [
            { name: "preset", in: "query", schema: { type: "string", enum: ["all", "3m", "6m", "12m", "custom"] } },
            { name: "from", in: "query", schema: { type: "string", format: "date" } },
            { name: "to", in: "query", schema: { type: "string", format: "date" } },
            { name: "currency", in: "query", schema: { type: "string" } },
          ],
          responses: {
            "200": { description: "Analytics report, comparisons, and series" },
            "403": { description: "Insufficient scope (requires analytics:read)" },
          },
        },
      },
      "/api/v1/anomalies": {
        get: {
          tags: ["Anomalies"],
          summary: "List deterministic anomaly findings (paginated)",
          security: [{ BearerAuth: ["anomalies:read"] }, { SessionCookie: [] }],
          parameters: [
            { name: "status", in: "query", schema: { type: "string", enum: ["all", "open", "acknowledged", "dismissed"] } },
            { name: "severity", in: "query", schema: { type: "string", enum: ["all", "low", "medium", "high"] } },
            { name: "page", in: "query", schema: { type: "integer", default: 1 } },
            { name: "pageSize", in: "query", schema: { type: "integer", default: 20 } },
          ],
          responses: {
            "200": { description: "Paginated anomaly events and history sufficiency" },
            "403": { description: "Insufficient scope (requires anomalies:read)" },
          },
        },
      },
      "/api/v1/forecast": {
        get: {
          tags: ["Forecast"],
          summary: "Get deterministic usage forecast and estimated tariff cost",
          security: [{ BearerAuth: ["forecast:read"] }, { SessionCookie: [] }],
          parameters: [
            { name: "targetDays", in: "query", schema: { type: "integer", minimum: 7, maximum: 90, default: 30 } },
            { name: "tariffId", in: "query", schema: { type: "string", format: "uuid" } },
          ],
          responses: {
            "200": { description: "Forecast estimate or insufficient-history guidance" },
            "403": { description: "Insufficient scope (requires forecast:read)" },
          },
        },
      },
      "/api/v1/assistant/chat": {
        post: {
          tags: ["Assistant"],
          summary: "Ask the grounded AI energy assistant",
          security: [{ BearerAuth: ["assistant:chat"] }, { SessionCookie: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                example: {
                  question: "Why did my latest bill increase compared to the previous period?",
                },
              },
            },
          },
          responses: {
            "200": { description: "Grounded assistant answer with caveats" },
            "403": { description: "Insufficient scope (requires assistant:chat)" },
            "429": { description: "Rate limit exceeded" },
          },
        },
      },
      "/api/v1/reports": {
        get: {
          tags: ["Reports"],
          summary: "Download PDF report or JSON report preview",
          security: [{ BearerAuth: ["reports:read"] }, { SessionCookie: [] }],
          parameters: [
            { name: "preset", in: "query", schema: { type: "string", enum: ["all", "3m", "6m", "12m", "custom"] } },
            { name: "sections", in: "query", schema: { type: "string", example: "summary,charts,bills,anomalies,forecast,recommendations" } },
            { name: "format", in: "query", schema: { type: "string", enum: ["pdf", "json"], default: "pdf" } },
          ],
          responses: {
            "200": { description: "application/pdf binary download or application/json report preview" },
            "403": { description: "Insufficient scope (requires reports:read)" },
          },
        },
      },
      "/api/v1/api-keys": {
        get: {
          tags: ["API Keys"],
          summary: "List your API keys (web session required; no secrets returned)",
          security: [{ SessionCookie: [] }],
          responses: {
            "200": { description: "Sanitized API key metadata list" },
            "401": { description: "Unauthorized" },
            "403": { description: "API keys are not permitted to manage API keys" },
          },
        },
        post: {
          tags: ["API Keys"],
          summary: "Create a scoped API key (raw key shown once)",
          security: [{ SessionCookie: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                example: {
                  name: "CLI Sync",
                  scopes: ["bills:read", "analytics:read"],
                  expiresInDays: 90,
                },
              },
            },
          },
          responses: {
            "201": { description: "Created key metadata + one-time rawKey" },
            "400": { description: "Validation error" },
            "403": { description: "API keys are not permitted to manage API keys" },
          },
        },
      },
      "/api/v1/api-keys/{id}": {
        delete: {
          tags: ["API Keys"],
          summary: "Revoke an owned API key (web session required)",
          security: [{ SessionCookie: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } },
          ],
          responses: {
            "200": { description: "Revoked API key metadata" },
            "403": { description: "API keys are not permitted to revoke API keys" },
            "404": { description: "API key not found" },
          },
        },
      },
    },
  }));
}
