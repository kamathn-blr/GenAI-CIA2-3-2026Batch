import { z } from "zod";

export const API_KEY_SCOPES = [
  "bills:read",
  "bills:write",
  "analytics:read",
  "anomalies:read",
  "forecast:read",
  "assistant:chat",
  "reports:read",
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const API_KEY_SCOPE_DESCRIPTIONS: Record<ApiKeyScope, string> = {
  "bills:read": "List and inspect your electricity bills",
  "bills:write": "Create, update, and delete bills",
  "analytics:read": "Read consumption and expense analytics",
  "anomalies:read": "Read anomaly findings and sufficiency checks",
  "forecast:read": "Read consumption and tariff cost estimates",
  "assistant:chat": "Ask the grounded AI energy assistant",
  "reports:read": "Generate and download PDF or JSON energy reports",
};

export const createApiKeySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter an API key name")
    .max(80, "API key name must be 80 characters or fewer"),
  scopes: z
    .array(z.enum(API_KEY_SCOPES))
    .min(1, "Select at least one permission scope")
    .transform((items) => Array.from(new Set(items))),
  expiresInDays: z
    .union([
      z.literal(30),
      z.literal(90),
      z.literal(180),
      z.literal(365),
      z.null(),
    ])
    .optional()
    .default(90),
});

export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;
