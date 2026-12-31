-- =====================================================================
-- Dataset Profiling and Automatic Data Dictionary Generator
-- Supabase Postgres Schema (Free Tier Compatible)
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query
-- =====================================================================

-- Enable pgcrypto for gen_random_uuid() if not already enabled
create extension if not exists pgcrypto;

-- 1. Saved dataset profiles and data dictionaries
create table if not exists public.datasets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  source text not null default 'ui', -- 'ui' | 'api'
  row_count integer not null default 0,
  column_count integer not null default 0,
  quality_score numeric(5, 2) not null default 0,
  missing_cells integer not null default 0,
  duplicate_rows integer not null default 0,
  ai_enriched boolean not null default false,
  profile_json jsonb not null,
  dictionary_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_datasets_created_at
  on public.datasets (created_at desc);

-- 2. Scoped API keys (ONLY SHA-256 hashes are stored, never raw keys!)
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  key_prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default '{}',
  rate_limit_per_min integer not null default 20,
  is_active boolean not null default true,
  expires_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_api_keys_hash
  on public.api_keys (key_hash);

-- 3. API usage logs for auditing and per-key rate limiting
create table if not exists public.api_usage_logs (
  id uuid primary key default gen_random_uuid(),
  api_key_id uuid references public.api_keys (id) on delete cascade,
  endpoint text not null,
  method text not null,
  status_code integer not null,
  duration_ms integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_api_usage_logs_key_created
  on public.api_usage_logs (api_key_id, created_at desc);

-- Enable Row Level Security (RLS) so the public anon key cannot read/write directly.
-- Our Next.js server uses SUPABASE_SERVICE_ROLE_KEY strictly on the backend.
alter table public.datasets enable row level security;
alter table public.api_keys enable row level security;
alter table public.api_usage_logs enable row level security;

-- Explicitly grant backend service_role access (required on some new Supabase projects
-- using sb_secret_ keys) while keeping anon/authenticated locked out by RLS.
grant usage on schema public to service_role;
grant all privileges on table public.datasets to service_role;
grant all privileges on table public.api_keys to service_role;
grant all privileges on table public.api_usage_logs to service_role;
