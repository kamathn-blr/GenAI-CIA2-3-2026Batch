import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditActorType, Database, Json } from "@/types/database";

export interface AuditEventInput {
  userId: string;
  actorType: AuditActorType;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, string | number | boolean | null>;
}

/**
 * Persists minimal non-sensitive audit metadata without ever blocking core user flows
 * or logging secrets, raw keys, tokens, passwords, or full bill payloads.
 */
export async function recordAuditEvent(
  supabase: SupabaseClient<Database>,
  event: AuditEventInput,
): Promise<void> {
  try {
    await supabase.from("audit_logs").insert({
      user_id: event.userId,
      actor_type: event.actorType,
      action: event.action,
      resource_type: event.resourceType,
      resource_id: event.resourceId ?? null,
      metadata: (event.metadata ?? {}) as Json,
    });
  } catch {
    // Non-fatal so missing audit migration or transient DB errors don't break operations
  }
}
