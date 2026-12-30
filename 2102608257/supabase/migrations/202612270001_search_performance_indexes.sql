-- Phase 15 (Performance): Add trigram search and composite filter indexes for searched columns

-- Enable pg_trgm for fast substring ILIKE provider searches on bills
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_bills_provider_name_trgm
  ON public.bills USING gin (provider_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_bills_user_verification_period
  ON public.bills (user_id, verification_status, billing_period_end DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bills_user_currency_period
  ON public.bills (user_id, currency, billing_period_end DESC);

CREATE INDEX IF NOT EXISTS idx_anomaly_events_user_status_severity
  ON public.anomaly_events (user_id, status, severity, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_anomaly_events_user_severity_created
  ON public.anomaly_events (user_id, severity, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_anomaly_events_bill_id
  ON public.anomaly_events (bill_id)
  WHERE bill_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bill_extractions_user_status_created
  ON public.bill_extractions (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bill_extractions_bill_id
  ON public.bill_extractions (bill_id)
  WHERE bill_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_api_keys_active_user_created
  ON public.api_keys (user_id, created_at DESC)
  WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_resource_created
  ON public.audit_logs (user_id, resource_type, created_at DESC);
