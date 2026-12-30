import { AssistantWorkspace } from "@/components/assistant/assistant-workspace";
import { AppShell } from "@/components/layout/app-shell";
import { loadAssistantHistory } from "@/lib/ai/assistant-service";
import { requireAuthenticatedUser } from "@/lib/auth/session";
import { getConfiguredAIProvider } from "@/lib/extraction/ai-fallback";

export default async function AssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ prompt?: string }>;
}) {
  const { user, supabase } = await requireAuthenticatedUser("/assistant");
  const params = await searchParams;
  const initialMessages = await loadAssistantHistory(supabase, user.id);
  const aiConfigured = getConfiguredAIProvider().isConfigured();

  return (
    <AppShell
      activeHref="/assistant"
      pageTitle="AI Assistant"
      pageSubtitle="Grounded Q&A over your authorized electricity bills and anomaly evidence"
      userEmail={user.email ?? null}
    >
      <AssistantWorkspace
        initialMessages={initialMessages}
        aiConfigured={aiConfigured}
        initialPrompt={typeof params.prompt === "string" ? params.prompt : ""}
      />
    </AppShell>
  );
}
