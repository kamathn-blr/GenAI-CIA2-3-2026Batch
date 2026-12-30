-- Phase 3: Bills table, constraints, indexes, and strict Row Level Security (RLS)

CREATE TABLE IF NOT EXISTS public.bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_name text NOT NULL CHECK (char_length(btrim(provider_name)) BETWEEN 1 AND 120),
  billing_period_start date NOT NULL,
  billing_period_end date NOT NULL,
  units_consumed_kwh numeric(12, 3) NOT NULL CHECK (units_consumed_kwh >= 0),
  total_amount numeric(14, 2) NOT NULL CHECK (total_amount >= 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  previous_meter_reading numeric(12, 3) CHECK (previous_meter_reading IS NULL OR previous_meter_reading >= 0),
  current_meter_reading numeric(12, 3) CHECK (current_meter_reading IS NULL OR current_meter_reading >= 0),
  due_date date,
  source_type text NOT NULL DEFAULT 'manual' CHECK (source_type IN ('manual', 'upload')),
  verification_status text NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'needs_review')),
  source_file_path text,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 500),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT bills_period_order_chk CHECK (billing_period_end >= billing_period_start),
  CONSTRAINT bills_meter_reading_order_chk CHECK (
    previous_meter_reading IS NULL
    OR current_meter_reading IS NULL
    OR current_meter_reading >= previous_meter_reading
  )
);

CREATE INDEX IF NOT EXISTS idx_bills_user_period
  ON public.bills (user_id, billing_period_end DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bills_user_duplicate_lookup
  ON public.bills (user_id, billing_period_start, billing_period_end);

DROP TRIGGER IF EXISTS trg_bills_updated_at ON public.bills;
CREATE TRIGGER trg_bills_updated_at
  BEFORE UPDATE ON public.bills
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bills FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.bills FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bills TO authenticated;

DROP POLICY IF EXISTS bills_select_own ON public.bills;
CREATE POLICY bills_select_own
  ON public.bills
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS bills_insert_own ON public.bills;
CREATE POLICY bills_insert_own
  ON public.bills
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS bills_update_own ON public.bills;
CREATE POLICY bills_update_own
  ON public.bills
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS bills_delete_own ON public.bills;
CREATE POLICY bills_delete_own
  ON public.bills
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
