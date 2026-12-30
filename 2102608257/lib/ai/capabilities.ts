/**
 * Explicit capability registry for verified Groq models (checked against console.groq.com/docs/models).
 * Unknown model IDs default conservatively to no vision support.
 */
export interface ModelCapabilities {
  modelId: string;
  supportsText: boolean;
  supportsVision: boolean;
  supportsJsonObject: boolean;
}

const VERIFIED_GROQ_MODELS: Record<string, Omit<ModelCapabilities, "modelId">> = {
  // Multimodal vision + text models on Groq
  "meta-llama/llama-4-scout-17b-16e-instruct": {
    supportsText: true,
    supportsVision: true,
    supportsJsonObject: true,
  },
  "meta-llama/llama-4-maverick-17b-128e-instruct": {
    supportsText: true,
    supportsVision: true,
    supportsJsonObject: true,
  },
  "qwen/qwen3.8-27b": {
    supportsText: true,
    supportsVision: true,
    supportsJsonObject: true,
  },
  "qwen/qwen3.6-27b": {
    supportsText: true,
    supportsVision: true,
    supportsJsonObject: true,
  },
  // Text-only models on Groq (no image inputs)
  "openai/gpt-oss-120b": {
    supportsText: true,
    supportsVision: false,
    supportsJsonObject: true,
  },
  "openai/gpt-oss-20b": {
    supportsText: true,
    supportsVision: false,
    supportsJsonObject: true,
  },
  "llama-3.3-70b-versatile": {
    supportsText: true,
    supportsVision: false,
    supportsJsonObject: true,
  },
  "llama-3.1-8b-instant": {
    supportsText: true,
    supportsVision: false,
    supportsJsonObject: true,
  },
};

export function getGroqModelCapabilities(modelId: string): ModelCapabilities {
  const normalized = modelId.trim();
  const known = VERIFIED_GROQ_MODELS[normalized];
  if (known) {
    return { modelId: normalized, ...known };
  }
  return {
    modelId: normalized,
    supportsText: true,
    supportsVision: false,
    supportsJsonObject: true,
  };
}
