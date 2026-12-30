-- Phase 14 (Stack Migration): Support Clerk Third-Party Auth user IDs (text `sub` claim)
-- Drops auth.users UUID foreign keys, migrates user_id/profile id columns to text,
-- and updates RLS + Storage policies to match (auth.jwt() ->> 'sub').

-- 1. Drop auth.users signup trigger (profiles are provisioned via getOwnProfile on Clerk sign-in)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- 2. Drop existing RLS policies before altering column types from uuid to text
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;

DROP POLICY IF EXISTS bills_select_own ON public.bills;
DROP POLICY IF EXISTS bills_insert_own ON public.bills;
DROP POLICY IF EXISTS bills_update_own ON public.bills;
DROP POLICY IF EXISTS bills_delete_own ON public.bills;

DROP POLICY IF EXISTS bill_extractions_select_own ON public.bill_extractions;
DROP POLICY IF EXISTS bill_extractions_insert_own ON public.bill_extractions;
DROP POLICY IF EXISTS bill_extractions_update_own ON public.bill_extractions;
DROP POLICY IF EXISTS bill_extractions_delete_own ON public.bill_extractions;

DROP POLICY IF EXISTS anomaly_events_select_own ON public.anomaly_events;
DROP POLICY IF EXISTS anomaly_events_insert_own ON public.anomaly_events;
DROP POLICY IF EXISTS anomaly_events_update_own ON public.anomaly_events;
DROP POLICY IF EXISTS anomaly_events_delete_own ON public.anomaly_events;

DROP POLICY IF EXISTS assistant_messages_select_own ON public.assistant_messages;
DROP POLICY IF EXISTS assistant_messages_insert_own ON public.assistant_messages;
DROP POLICY IF EXISTS assistant_messages_delete_own ON public.assistant_messages;

DROP POLICY IF EXISTS tariff_profiles_select_own ON public.tariff_profiles;
DROP POLICY IF EXISTS tariff_profiles_insert_own ON public.tariff_profiles;
DROP POLICY IF EXISTS tariff_profiles_update_own ON public.tariff_profiles;
DROP POLICY IF EXISTS tariff_profiles_delete_own ON public.tariff_profiles;

DROP POLICY IF EXISTS tariff_slabs_select_own ON public.tariff_slabs;
DROP POLICY IF EXISTS tariff_slabs_insert_own ON public.tariff_slabs;
DROP POLICY IF EXISTS tariff_slabs_update_own ON public.tariff_slabs;
DROP POLICY IF EXISTS tariff_slabs_delete_own ON public.tariff_slabs;

DROP POLICY IF EXISTS forecasts_select_own ON public.forecasts;
DROP POLICY IF EXISTS forecasts_insert_own ON public.forecasts;
DROP POLICY IF EXISTS forecasts_delete_own ON public.forecasts;

DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
DROP POLICY IF EXISTS notifications_insert_own ON public.notifications;
DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
DROP POLICY IF EXISTS notifications_delete_own ON public.notifications;

DROP POLICY IF EXISTS api_keys_select_own ON public.api_keys;
DROP POLICY IF EXISTS api_keys_insert_own ON public.api_keys;
DROP POLICY IF EXISTS api_keys_update_own ON public.api_keys;
DROP POLICY IF EXISTS api_keys_delete_own ON public.api_keys;

DROP POLICY IF EXISTS audit_logs_select_own ON public.audit_logs;
DROP POLICY IF EXISTS audit_logs_insert_own ON public.audit_logs;

DROP POLICY IF EXISTS bill_documents_select_own ON storage.objects;
DROP POLICY IF EXISTS bill_documents_insert_own ON storage.objects;
DROP POLICY IF EXISTS bill_documents_update_own ON storage.objects;
DROP POLICY IF EXISTS bill_documents_delete_own ON storage.objects;

-- 3. Drop foreign keys referencing auth.users(id)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;
ALTER TABLE public.bills DROP CONSTRAINT IF EXISTS bills_user_id_fkey;
ALTER TABLE public.bill_extractions DROP CONSTRAINT IF EXISTS bill_extractions_user_id_fkey;
ALTER TABLE public.anomaly_events DROP CONSTRAINT IF EXISTS anomaly_events_user_id_fkey;
ALTER TABLE public.assistant_messages DROP CONSTRAINT IF EXISTS assistant_messages_user_id_fkey;
ALTER TABLE public.tariff_profiles DROP CONSTRAINT IF EXISTS tariff_profiles_user_id_fkey;
ALTER TABLE public.forecasts DROP CONSTRAINT IF EXISTS forecasts_user_id_fkey;
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_user_id_fkey;
ALTER TABLE public.api_keys DROP CONSTRAINT IF EXISTS api_keys_user_id_fkey;
ALTER TABLE public.audit_logs DROP CONSTRAINT IF EXISTS audit_logs_user_id_fkey;

-- 4. Convert user identifier columns from uuid to text for Clerk user_... IDs
ALTER TABLE public.profiles ALTER COLUMN id TYPE text USING id::text;
ALTER TABLE public.bills ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.bill_extractions ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.anomaly_events ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.assistant_messages ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.tariff_profiles ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.forecasts ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.notifications ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.api_keys ALTER COLUMN user_id TYPE text USING user_id::text;
ALTER TABLE public.audit_logs ALTER COLUMN user_id TYPE text USING user_id::text;

-- 5. Recreate strict RLS policies using Clerk JWT `sub` claim
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated USING ((auth.jwt() ->> 'sub') = id);
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT TO authenticated WITH CHECK ((auth.jwt() ->> 'sub') = id);
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated USING ((auth.jwt() ->> 'sub') = id) WITH CHECK ((auth.jwt() ->> 'sub') = id);

CREATE POLICY bills_select_own ON public.bills FOR SELECT TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY bills_insert_own ON public.bills FOR INSERT TO authenticated WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY bills_update_own ON public.bills FOR UPDATE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id) WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY bills_delete_own ON public.bills FOR DELETE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);

CREATE POLICY bill_extractions_select_own ON public.bill_extractions FOR SELECT TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY bill_extractions_insert_own ON public.bill_extractions FOR INSERT TO authenticated WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY bill_extractions_update_own ON public.bill_extractions FOR UPDATE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id) WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY bill_extractions_delete_own ON public.bill_extractions FOR DELETE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);

CREATE POLICY anomaly_events_select_own ON public.anomaly_events FOR SELECT TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY anomaly_events_insert_own ON public.anomaly_events FOR INSERT TO authenticated WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY anomaly_events_update_own ON public.anomaly_events FOR UPDATE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id) WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY anomaly_events_delete_own ON public.anomaly_events FOR DELETE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);

CREATE POLICY assistant_messages_select_own ON public.assistant_messages FOR SELECT TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY assistant_messages_insert_own ON public.assistant_messages FOR INSERT TO authenticated WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY assistant_messages_delete_own ON public.assistant_messages FOR DELETE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);

CREATE POLICY tariff_profiles_select_own ON public.tariff_profiles FOR SELECT TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY tariff_profiles_insert_own ON public.tariff_profiles FOR INSERT TO authenticated WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY tariff_profiles_update_own ON public.tariff_profiles FOR UPDATE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id) WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY tariff_profiles_delete_own ON public.tariff_profiles FOR DELETE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);

CREATE POLICY tariff_slabs_select_own ON public.tariff_slabs FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.tariff_profiles tp WHERE tp.id = tariff_profile_id AND tp.user_id = (auth.jwt() ->> 'sub'))
);
CREATE POLICY tariff_slabs_insert_own ON public.tariff_slabs FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.tariff_profiles tp WHERE tp.id = tariff_profile_id AND tp.user_id = (auth.jwt() ->> 'sub'))
);
CREATE POLICY tariff_slabs_update_own ON public.tariff_slabs FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.tariff_profiles tp WHERE tp.id = tariff_profile_id AND tp.user_id = (auth.jwt() ->> 'sub'))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.tariff_profiles tp WHERE tp.id = tariff_profile_id AND tp.user_id = (auth.jwt() ->> 'sub'))
);
CREATE POLICY tariff_slabs_delete_own ON public.tariff_slabs FOR DELETE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.tariff_profiles tp WHERE tp.id = tariff_profile_id AND tp.user_id = (auth.jwt() ->> 'sub'))
);

CREATE POLICY forecasts_select_own ON public.forecasts FOR SELECT TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY forecasts_insert_own ON public.forecasts FOR INSERT TO authenticated WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY forecasts_delete_own ON public.forecasts FOR DELETE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);

CREATE POLICY notifications_select_own ON public.notifications FOR SELECT TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY notifications_insert_own ON public.notifications FOR INSERT TO authenticated WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY notifications_update_own ON public.notifications FOR UPDATE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id) WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY notifications_delete_own ON public.notifications FOR DELETE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);

CREATE POLICY api_keys_select_own ON public.api_keys FOR SELECT TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY api_keys_insert_own ON public.api_keys FOR INSERT TO authenticated WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY api_keys_update_own ON public.api_keys FOR UPDATE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id) WITH CHECK ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY api_keys_delete_own ON public.api_keys FOR DELETE TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);

CREATE POLICY audit_logs_select_own ON public.audit_logs FOR SELECT TO authenticated USING ((auth.jwt() ->> 'sub') = user_id);
CREATE POLICY audit_logs_insert_own ON public.audit_logs FOR INSERT TO authenticated WITH CHECK ((auth.jwt() ->> 'sub') = user_id);

-- Private storage bucket RLS scoped to Clerk user sub folder `{userId}/bills/...`
CREATE POLICY bill_documents_select_own ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'bill-documents' AND (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
);
CREATE POLICY bill_documents_insert_own ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'bill-documents' AND (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
);
CREATE POLICY bill_documents_update_own ON storage.objects FOR UPDATE TO authenticated USING (
  bucket_id = 'bill-documents' AND (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
) WITH CHECK (
  bucket_id = 'bill-documents' AND (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
);
CREATE POLICY bill_documents_delete_own ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'bill-documents' AND (storage.foldername(name))[1] = (auth.jwt() ->> 'sub')
);
