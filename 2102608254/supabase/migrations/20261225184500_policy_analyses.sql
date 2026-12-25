-- Persist structured policy analyses under the same authenticated owner as each document.
create table if not exists public.policy_analyses (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  model_name text not null,
  analysis_json jsonb not null check (jsonb_typeof(analysis_json) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (document_id, owner_id)
    references public.documents (id, owner_id)
    on delete cascade
);

create index if not exists policy_analyses_owner_document_created_idx
  on public.policy_analyses (owner_id, document_id, created_at desc);

alter table public.policy_analyses enable row level security;

revoke all on table public.policy_analyses from anon;
grant select, insert on table public.policy_analyses to authenticated;

create policy policy_analyses_select_own on public.policy_analyses
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy policy_analyses_insert_own on public.policy_analyses
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);
