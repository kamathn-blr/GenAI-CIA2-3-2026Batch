import { GroqAIProvider } from "@/lib/ai/groq-provider";
import type { AIProvider } from "@/lib/ai/provider";
import { getServerEnv } from "@/lib/env";

/**
 * Resolves the configured server-side AI provider through the provider-neutral interface.
 */
export function getConfiguredAIProvider(): AIProvider {
  const env = getServerEnv();
  if (env.AI_PROVIDER === "groq") {
    return new GroqAIProvider();
  }
  return new GroqAIProvider();
}
