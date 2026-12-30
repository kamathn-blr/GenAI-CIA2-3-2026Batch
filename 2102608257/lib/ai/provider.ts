import type { NormalizedExtractionResult } from "@/lib/extraction/schema";
import type { BillUploadMimeType } from "@/types/database";

export type BillExtractionAIInput =
  | {
      kind: "text";
      text: string;
      defaultCurrency?: string;
    }
  | {
      kind: "image";
      mimeType: Extract<BillUploadMimeType, "image/jpeg" | "image/png">;
      base64Data: string;
      defaultCurrency?: string;
    };

export type BillExtractionAIOutcome =
  | {
      ok: true;
      result: NormalizedExtractionResult;
    }
  | {
      ok: false;
      reasonCode:
        | "AI_NOT_CONFIGURED"
        | "VISION_NOT_SUPPORTED"
        | "AI_TIMEOUT"
        | "AI_RATE_LIMITED"
        | "AI_INVALID_OUTPUT"
        | "AI_PROVIDER_ERROR";
      message: string;
    };

export interface AssistantTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantInput {
  question: string;
  systemPrompt: string;
  authorizedContextJson: string;
  history?: AssistantTurn[];
}

export type AssistantOutcome =
  | {
      ok: true;
      answer: string;
      caveats: string[];
      referencedPeriods: string[];
      model: string;
      provider: string;
    }
  | {
      ok: false;
      reasonCode:
        | "AI_NOT_CONFIGURED"
        | "AI_TIMEOUT"
        | "AI_RATE_LIMITED"
        | "AI_INVALID_OUTPUT"
        | "AI_PROVIDER_ERROR";
      message: string;
    };

/**
 * Provider-neutral AI interface so domain services never depend directly on Groq SDK types.
 */
export interface AIProvider {
  readonly name: string;
  isConfigured(): boolean;
  supportsVision(): boolean;
  extractBill?(input: BillExtractionAIInput): Promise<BillExtractionAIOutcome>;
  generateAnswer?(input: AssistantInput): Promise<AssistantOutcome>;
}
