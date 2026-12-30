-- Phase 4: Private bill-documents storage bucket, storage RLS, and bill_extractions table

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'bill-documents',
  'bill-documents',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS bill_documents_select_own ON storage.objects;
CREATE POLICY bill_documents_select_own
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'bill-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS bill_documents_insert_own ON storage.objects;
CREATE POLICY bill_documents_insert_own
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'bill-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS bill_documents_update_own ON storage.objects;
CREATE POLICY bill_documents_update_own
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'bill-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'bill-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS bill_documents_delete_own ON storage.objects;
CREATE POLICY bill_documents_delete_own
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'bill-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE TABLE IF NOT EXISTS public.bill_extractions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bill_id uuid REFERENCES public.bills(id) ON DELETE SET NULL,
  file_path text NOT NULL CHECK (char_length(btrim(file_path)) > 0),
  original_filename text NOT NULL CHECK (char_length(btrim(original_filename)) BETWEEN 1 AND 255),
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  file_size_bytes integer NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  status text NOT NULL DEFAULT 'queued' CHECK (
    status IN ('queued', 'parsing', 'ai_fallback', 'needs_review', 'confirmed', 'failed')
  ),
  extracted_payload jsonb,
  field_confidence jsonb,
  parser_name text,
  parser_version text,
  safe_error_code text,
  safe_error_message text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_bill_extractions_user_created
  ON public.bill_extractions (user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_bill_extractions_updated_at ON public.bill_extractions;
CREATE TRIGGER trg_bill_extractions_updated_at
  BEFORE UPDATE ON public.bill_extractions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.bill_extractions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bill_extractions FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.bill_extractions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bill_extractions TO authenticated;

DROP POLICY IF EXISTS bill_extractions_select_own ON public.bill_extractions;
CREATE POLICY bill_extractions_select_own
  ON public.bill_extractions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS bill_extractions_insert_own ON public.bill_extractions;
CREATE POLICY bill_extractions_insert_own
  ON public.bill_extractions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS bill_extractions_update_own ON public.bill_extractions;
CREATE POLICY bill_extractions_update_own
  ON public.bill_extractions
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS bill_extractions_delete_own ON public.bill_extractions;
CREATE POLICY bill_extractions_delete_own
  ON public.bill_extractions
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
