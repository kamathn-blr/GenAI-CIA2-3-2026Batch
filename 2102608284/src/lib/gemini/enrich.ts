import { GoogleGenAI, Type, type Schema } from "@google/genai";
import {
  geminiEnrichmentResponseSchema,
  type enrichRequestSchema,
} from "@/lib/validation/schemas";
import type { z } from "zod";

export type EnrichInput = z.infer<typeof enrichRequestSchema>;
export type GeminiEnrichmentOutput = z.infer<typeof geminiEnrichmentResponseSchema>;

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_TIMEOUT_MS = 20_000;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export class GeminiEnrichmentError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "GeminiEnrichmentError";
    this.status = status;
  }
}

/**
 * Official @google/genai structured output schema matching geminiEnrichmentResponseSchema.
 */
const GEMINI_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    datasetDomain: {
      type: Type.STRING,
      description: "Short domain label, e.g. E-Commerce Sales or Academic Records.",
    },
    datasetSummary: {
      type: Type.STRING,
      description: "2-3 concise sentences summarizing dataset purpose and measured quality findings.",
    },
    recommendations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Up to 5 practical data-cleaning or governance actions.",
    },
    anomalyExplanations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          columnName: { type: Type.STRING },
          anomaly: { type: Type.STRING },
          explanation: { type: Type.STRING },
          suggestedFix: { type: Type.STRING },
        },
        required: ["columnName", "anomaly", "explanation", "suggestedFix"],
      },
      description: "Plain-language explanations of measured warnings/anomalies (missingness, duplicates, mixed types, format mismatches, constant/empty columns).",
    },
    columns: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          columnName: { type: Type.STRING },
          suggestedFieldName: {
            type: Type.STRING,
            description: "Clear, business-friendly human-readable field name.",
          },
          description: {
            type: Type.STRING,
            description: "1-2 sentence plain-English business description based only on measured metadata.",
          },
          semanticRole: {
            type: Type.STRING,
            enum: [
              "identifier",
              "dimension",
              "metric",
              "timestamp",
              "contact",
              "flag",
              "free_text",
              "unknown",
            ],
          },
          piiSensitivity: {
            type: Type.STRING,
            enum: ["none", "low", "medium", "high"],
          },
          qualityNotes: { type: Type.STRING },
          businessTags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          "columnName",
          "suggestedFieldName",
          "description",
          "semanticRole",
          "piiSensitivity",
          "qualityNotes",
          "businessTags",
        ],
      },
    },
  },
  required: [
    "datasetDomain",
    "datasetSummary",
    "recommendations",
    "anomalyExplanations",
    "columns",
  ],
};

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new GeminiEnrichmentError(
          `Gemini API request timed out after ${Math.round(
            ms / 1000
          )} seconds. Your deterministic dataset profile and dictionary remain intact — please try again.`,
          504
        )
      );
    }, ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Calls Google Gemini directly from the server using the official `@google/genai` SDK
 * with formal `responseSchema` structured output and timeout protection.
 * Only redacted column summaries (never raw personal CSV rows) are transmitted.
 */
export async function enrichDictionaryWithGemini(
  input: EnrichInput
): Promise<{ data: GeminiEnrichmentOutput; modelUsed: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiEnrichmentError(
      "GEMINI_API_KEY is not configured. Create a free API key in Google AI Studio and add it to .env.local (or Vercel Environment Variables) to enable live Gemini insights.",
      503
    );
  }

  const modelUsed = getGeminiModelName();
  const ai = new GoogleGenAI({ apiKey });

  const prompt = [
    "You are an experienced data engineer helping document a CSV dataset.",
    "Use ONLY the measured profiling metadata provided below as your factual basis.",
    "Do NOT invent row counts, percentages, or statistics.",
    "Note: Columns with redactedForPrivacy=true intentionally omit sample values to protect personal data — infer their purpose from column name and stats only.",
    "",
    "Tasks:",
    "1. Provide a clearer business-friendly suggestedFieldName for each column.",
    "2. Write a crisp 1-2 sentence plain-English description for each column.",
    "3. Summarize the dataset domain and quality findings in 2-3 sentences.",
    "4. Recommend up to 5 concrete data-cleaning or governance actions.",
    "5. Explain any potential anomalies (high missingness, format mismatches, duplicates, mixed types, constant/empty columns) in plain language with suggested fixes.",
    "Include EVERY input column exactly once using the exact columnName.",
    "",
    "Measured Dataset Metadata JSON:",
    JSON.stringify(input, null, 2),
  ].join("\n");

  let rawText = "";
  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: modelUsed,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: GEMINI_RESPONSE_SCHEMA,
          temperature: 0.2,
        },
      }),
      GEMINI_TIMEOUT_MS
    );
    rawText = response.text ?? "";
  } catch (err: unknown) {
    if (err instanceof GeminiEnrichmentError) {
      throw err;
    }
    const message = err instanceof Error ? err.message : String(err);
    const lower = message.toLowerCase();
    if (
      message.includes("429") ||
      lower.includes("quota") ||
      lower.includes("resource_exhausted")
    ) {
      throw new GeminiEnrichmentError(
        "Gemini free-tier quota or rate limit was reached. Your profiling results still work normally — wait ~60 seconds and try again.",
        429
      );
    }
    if (
      message.includes("401") ||
      message.includes("403") ||
      lower.includes("api_key_invalid") ||
      lower.includes("api key not valid")
    ) {
      throw new GeminiEnrichmentError(
        "Gemini rejected your API key (invalid or unauthorized). Double-check GEMINI_API_KEY in .env.local and restart the dev server.",
        401
      );
    }
    throw new GeminiEnrichmentError(
      `Gemini service error: ${message}. Your deterministic profile and dictionary remain usable.`,
      502
    );
  }

  if (!rawText.trim()) {
    throw new GeminiEnrichmentError(
      "Gemini returned an empty response. Your deterministic dictionary is unchanged — please retry.",
      502
    );
  }

  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    throw new GeminiEnrichmentError(
      "Gemini returned malformed JSON. Your deterministic dictionary is unchanged — please retry.",
      502
    );
  }

  const validated = geminiEnrichmentResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new GeminiEnrichmentError(
      `Gemini response did not match expected schema: ${
        validated.error.issues[0]?.message ?? "invalid shape"
      }`,
      502
    );
  }

  return { data: validated.data, modelUsed };
}
