-- Phase 6: Deterministic anomaly_events table, indexes, and strict RLS

CREATE TABLE IF NOT EXISTS public.anomaly_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bill_id uuid REFERENCES public.bills(id) ON DELETE CASCADE,
  metric text NOT NULL CHECK (char_length(btrim(metric)) BETWEEN 1 AND 64),
  observed_value numeric(12, 3) NOT NULL,
  baseline_value numeric(12, 3) NOT NULL,
  deviation_percent numeric(8, 2) NOT NULL,
  severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  rule_id text NOT NULL CHECK (char_length(btrim(rule_id)) BETWEEN 1 AND 80),
  algorithm_version text NOT NULL CHECK (char_length(btrim(algorithm_version)) BETWEEN 1 AND 32),
  evidence jsonb NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_anomaly_events_user_created
  ON public.anomaly_events (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_anomaly_events_user_status
  ON public.anomaly_events (user_id, status, severity);

CREATE UNIQUE INDEX IF NOT EXISTS idx_anomaly_events_bill_rule_version
  ON public.anomaly_events (user_id, bill_id, rule_id, algorithm_version)
  WHERE bill_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_anomaly_events_updated_at ON public.anomaly_events;
CREATE TRIGGER trg_anomaly_events_updated_at
  BEFORE UPDATE ON public.anomaly_events
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.anomaly_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anomaly_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.anomaly_events FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.anomaly_events TO authenticated;

DROP POLICY IF EXISTS anomaly_events_select_own ON public.anomaly_events;
CREATE POLICY anomaly_events_select_own
  ON public.anomaly_events
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS anomaly_events_insert_own ON public.anomaly_events;
CREATE POLICY anomaly_events_insert_own
  ON public.anomaly_events
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS anomaly_events_update_own ON public.anomaly_events;
CREATE POLICY anomaly_events_update_own
  ON public.anomaly_events
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS anomaly_events_delete_own ON public.anomaly_events;
CREATE POLICY anomaly_events_delete_own
  ON public.anomaly_events
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
