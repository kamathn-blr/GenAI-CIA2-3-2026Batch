-- Phase 9: Configurable tariff_profiles, tariff_slabs, and deterministic forecasts with strict RLS

CREATE TABLE IF NOT EXISTS public.tariff_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  fixed_charge numeric(12, 2) NOT NULL DEFAULT 0 CHECK (fixed_charge >= 0),
  additional_charge_flat numeric(12, 2) NOT NULL DEFAULT 0 CHECK (additional_charge_flat >= 0),
  additional_charge_percent numeric(6, 3) NOT NULL DEFAULT 0 CHECK (
    additional_charge_percent >= 0 AND additional_charge_percent <= 100
  ),
  slab_mode text NOT NULL CHECK (slab_mode IN ('progressive', 'flat')),
  effective_from date,
  effective_to date,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT tariff_effective_dates_chk CHECK (
    effective_from IS NULL OR effective_to IS NULL OR effective_to >= effective_from
  )
);

CREATE INDEX IF NOT EXISTS idx_tariff_profiles_user
  ON public.tariff_profiles (user_id, is_default DESC, created_at DESC);

DROP TRIGGER IF EXISTS trg_tariff_profiles_updated_at ON public.tariff_profiles;
CREATE TRIGGER trg_tariff_profiles_updated_at
  BEFORE UPDATE ON public.tariff_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tariff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tariff_profiles FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.tariff_profiles FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tariff_profiles TO authenticated;

DROP POLICY IF EXISTS tariff_profiles_select_own ON public.tariff_profiles;
CREATE POLICY tariff_profiles_select_own
  ON public.tariff_profiles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS tariff_profiles_insert_own ON public.tariff_profiles;
CREATE POLICY tariff_profiles_insert_own
  ON public.tariff_profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS tariff_profiles_update_own ON public.tariff_profiles;
CREATE POLICY tariff_profiles_update_own
  ON public.tariff_profiles FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS tariff_profiles_delete_own ON public.tariff_profiles;
CREATE POLICY tariff_profiles_delete_own
  ON public.tariff_profiles FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Child table: tariff_slabs (ownership enforced via parent tariff_profiles.user_id)
CREATE TABLE IF NOT EXISTS public.tariff_slabs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tariff_profile_id uuid NOT NULL REFERENCES public.tariff_profiles(id) ON DELETE CASCADE,
  min_kwh numeric(12, 3) NOT NULL CHECK (min_kwh >= 0),
  max_kwh numeric(12, 3),
  rate_per_kwh numeric(12, 4) NOT NULL CHECK (rate_per_kwh >= 0),
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT tariff_slabs_bounds_chk CHECK (max_kwh IS NULL OR max_kwh > min_kwh)
);

CREATE INDEX IF NOT EXISTS idx_tariff_slabs_profile_order
  ON public.tariff_slabs (tariff_profile_id, sort_order ASC);

ALTER TABLE public.tariff_slabs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tariff_slabs FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.tariff_slabs FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tariff_slabs TO authenticated;

DROP POLICY IF EXISTS tariff_slabs_select_own ON public.tariff_slabs;
CREATE POLICY tariff_slabs_select_own
  ON public.tariff_slabs FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tariff_profiles tp
      WHERE tp.id = tariff_profile_id AND tp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS tariff_slabs_insert_own ON public.tariff_slabs;
CREATE POLICY tariff_slabs_insert_own
  ON public.tariff_slabs FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tariff_profiles tp
      WHERE tp.id = tariff_profile_id AND tp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS tariff_slabs_update_own ON public.tariff_slabs;
CREATE POLICY tariff_slabs_update_own
  ON public.tariff_slabs FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tariff_profiles tp
      WHERE tp.id = tariff_profile_id AND tp.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tariff_profiles tp
      WHERE tp.id = tariff_profile_id AND tp.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS tariff_slabs_delete_own ON public.tariff_slabs;
CREATE POLICY tariff_slabs_delete_own
  ON public.tariff_slabs FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tariff_profiles tp
      WHERE tp.id = tariff_profile_id AND tp.user_id = auth.uid()
    )
  );

-- Deterministic consumption forecasts
CREATE TABLE IF NOT EXISTS public.forecasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_period_start date NOT NULL,
  target_period_end date NOT NULL,
  target_days integer NOT NULL CHECK (target_days > 0),
  predicted_kwh numeric(12, 3) NOT NULL CHECK (predicted_kwh >= 0),
  lower_bound_kwh numeric(12, 3) CHECK (lower_bound_kwh IS NULL OR lower_bound_kwh >= 0),
  upper_bound_kwh numeric(12, 3) CHECK (upper_bound_kwh IS NULL OR upper_bound_kwh >= 0),
  method text NOT NULL CHECK (char_length(btrim(method)) BETWEEN 1 AND 80),
  algorithm_version text NOT NULL CHECK (char_length(btrim(algorithm_version)) BETWEEN 1 AND 32),
  input_window_start date NOT NULL,
  input_window_end date NOT NULL,
  data_points_used integer NOT NULL CHECK (data_points_used > 0),
  limitations jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT forecasts_period_order_chk CHECK (target_period_end >= target_period_start)
);

CREATE INDEX IF NOT EXISTS idx_forecasts_user_created
  ON public.forecasts (user_id, created_at DESC);

ALTER TABLE public.forecasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forecasts FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.forecasts FROM anon;
GRANT SELECT, INSERT, DELETE ON public.forecasts TO authenticated;

DROP POLICY IF EXISTS forecasts_select_own ON public.forecasts;
CREATE POLICY forecasts_select_own
  ON public.forecasts FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS forecasts_insert_own ON public.forecasts;
CREATE POLICY forecasts_insert_own
  ON public.forecasts FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS forecasts_delete_own ON public.forecasts;
CREATE POLICY forecasts_delete_own
  ON public.forecasts FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
