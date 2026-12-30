-- Phase 7: Per-user AI assistant conversation history with strict RLS

CREATE TABLE IF NOT EXISTS public.assistant_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 8000),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_assistant_messages_user_created
  ON public.assistant_messages (user_id, created_at ASC);

ALTER TABLE public.assistant_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_messages FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.assistant_messages FROM anon;
GRANT SELECT, INSERT, DELETE ON public.assistant_messages TO authenticated;

DROP POLICY IF EXISTS assistant_messages_select_own ON public.assistant_messages;
CREATE POLICY assistant_messages_select_own
  ON public.assistant_messages
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS assistant_messages_insert_own ON public.assistant_messages;
CREATE POLICY assistant_messages_insert_own
  ON public.assistant_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS assistant_messages_delete_own ON public.assistant_messages;
CREATE POLICY assistant_messages_delete_own
  ON public.assistant_messages
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
