import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ASSISTANT_SYSTEM_PROMPT,
  buildAuthorizedAssistantContext,
} from "@/lib/ai/prompts";
import type { AIProvider, AssistantTurn } from "@/lib/ai/provider";
import { getUserAnalyticsReport } from "@/lib/analytics/analytics-service";
import { listAnomalies } from "@/lib/analytics/anomaly-service";
import { calculateAnalyticsReport } from "@/lib/analytics/consumption";
import { getOwnProfile } from "@/lib/auth/profile-service";
import { listAllUserBills } from "@/lib/billing/bill-service";
import { getConfiguredAIProvider } from "@/lib/extraction/ai-fallback";
import { assistantChatRequestSchema } from "@/lib/validation/assistant";
import type { AssistantMessageRow, Database, Json } from "@/types/database";

export class AssistantServiceError extends Error {
  status: number;
  code: string;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "AssistantServiceError";
    this.code = code;
    this.status = status;
  }
}

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  caveats: string[];
  referencedPeriods: string[];
  model?: string;
  createdAt: string;
}

function mapRowToChatItem(row: AssistantMessageRow): ChatMessageItem {
  const meta =
    row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {};

  return {
    id: row.id,
    role: row.role,
    content: row.content,
    caveats: Array.isArray(meta.caveats)
      ? meta.caveats.filter((c): c is string => typeof c === "string")
      : [],
    referencedPeriods: Array.isArray(meta.referencedPeriods)
      ? meta.referencedPeriods.filter((p): p is string => typeof p === "string")
      : [],
    model: typeof meta.model === "string" ? meta.model : undefined,
    createdAt: row.created_at,
  };
}

export async function loadAssistantHistory(
  supabase: SupabaseClient<Database>,
  userId: string,
  limit = 40,
): Promise<ChatMessageItem[]> {
  try {
    const { data, error } = await supabase
      .from("assistant_messages")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(limit);

    if (error || !data) {
      return [];
    }

    return data.map(mapRowToChatItem);
  } catch {
    return [];
  }
}

export async function clearAssistantHistory(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<void> {
  const { error } = await supabase
    .from("assistant_messages")
    .delete()
    .eq("user_id", userId);

  if (error) {
    throw new Error(`Failed to clear chat history: ${error.message}`);
  }
}

/**
 * Answers a user question grounded strictly in their minimum authorized WattWise context.
 */
export async function askAssistant(input: {
  supabase: SupabaseClient<Database>;
  userId: string;
  question: string;
  history?: AssistantTurn[];
  aiProvider?: AIProvider;
}): Promise<{
  reply: {
    answer: string;
    caveats: string[];
    referencedPeriods: string[];
    model: string;
    provider: string;
  };
  userMessageId: string;
  assistantMessageId: string;
}> {
  const parsed = assistantChatRequestSchema.safeParse({
    question: input.question,
    history: input.history,
  });
  if (!parsed.success) {
    throw new AssistantServiceError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid question.",
      400,
    );
  }

  const provider = input.aiProvider ?? getConfiguredAIProvider();
  if (!provider.isConfigured() || !provider.generateAnswer) {
    throw new AssistantServiceError(
      "AI_NOT_CONFIGURED",
      "AI assistant is not configured. Set GROQ_API_KEY and GROQ_MODEL in .env.local.",
      503,
    );
  }

  let preferredCurrency = "INR";
  let timezone = "UTC";
  const [profileRes, allBills] = await Promise.all([
    getOwnProfile(input.supabase, input.userId).catch(() => null),
    listAllUserBills(input.supabase, input.userId).catch(() => undefined),
  ]);
  if (profileRes) {
    preferredCurrency = profileRes.preferred_currency;
    timezone = profileRes.timezone;
  }

  let analytics = calculateAnalyticsReport([], { preferredCurrency });
  try {
    const analyticsRes = await getUserAnalyticsReport(
      input.supabase,
      input.userId,
      { preset: "all" },
      preferredCurrency,
      allBills,
    );
    analytics = analyticsRes.report;
  } catch {
    // Keep empty verified analytics when bills migration is absent
  }

  let anomaliesList: Awaited<ReturnType<typeof listAnomalies>>["anomalies"] =
    [];
  let anomalySufficiency = {
    verifiedBillCount: analytics.summary.verifiedBillCount,
    periodComparisonReady: analytics.summary.verifiedBillCount >= 2,
    historicalBaselineReady: analytics.summary.verifiedBillCount >= 4,
    notes: ["Anomaly history unavailable."],
  };

  try {
    const anomalyRes = await listAnomalies(
      input.supabase,
      input.userId,
      {
        status: "all",
        severity: "all",
        page: 1,
        pageSize: 5,
      },
      allBills,
    );
    anomaliesList = anomalyRes.anomalies;
    anomalySufficiency = anomalyRes.sufficiency;
  } catch {
    // Keep safe defaults
  }

  const authorizedContext = buildAuthorizedAssistantContext({
    preferredCurrency,
    timezone,
    analytics,
    anomalies: anomaliesList,
    anomalySufficiency,
  });

  const outcome = await provider.generateAnswer({
    question: parsed.data.question,
    systemPrompt: ASSISTANT_SYSTEM_PROMPT,
    authorizedContextJson: JSON.stringify(authorizedContext),
    history: parsed.data.history,
  });

  if (!outcome.ok) {
    const statusMap: Record<typeof outcome.reasonCode, number> = {
      AI_NOT_CONFIGURED: 503,
      AI_TIMEOUT: 504,
      AI_RATE_LIMITED: 429,
      AI_INVALID_OUTPUT: 502,
      AI_PROVIDER_ERROR: 502,
    };
    throw new AssistantServiceError(
      outcome.reasonCode,
      outcome.message,
      statusMap[outcome.reasonCode],
    );
  }

  let userMessageId: string = crypto.randomUUID();
  let assistantMessageId: string = crypto.randomUUID();

  try {
    const { data: inserted } = await input.supabase
      .from("assistant_messages")
      .insert([
        {
          user_id: input.userId,
          role: "user",
          content: parsed.data.question,
          metadata: {},
        },
        {
          user_id: input.userId,
          role: "assistant",
          content: outcome.answer,
          metadata: {
            caveats: outcome.caveats,
            referencedPeriods: outcome.referencedPeriods,
            model: outcome.model,
            provider: outcome.provider,
          } as unknown as Json,
        },
      ])
      .select("id, role");

    if (inserted && inserted.length >= 2) {
      userMessageId = inserted[0].id;
      assistantMessageId = inserted[1].id;
    }
  } catch {
    // Non-fatal if assistant_messages table migration is not yet applied
  }

  return {
    reply: {
      answer: outcome.answer,
      caveats: outcome.caveats,
      referencedPeriods: outcome.referencedPeriods,
      model: outcome.model,
      provider: outcome.provider,
    },
    userMessageId,
    assistantMessageId,
  };
}
