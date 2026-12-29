create table public.issue_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null check (length(client_id) between 1 and 200),
  title text not null,
  repository_url text,
  issue_url text,
  analysis jsonb not null check (jsonb_typeof(analysis) = 'object'),
  created_at timestamptz not null default now(),
  constraint issue_analyses_user_client_id_key unique (user_id, client_id)
);

create index issue_analyses_user_created_idx
  on public.issue_analyses (user_id, created_at desc);

alter table public.issue_analyses enable row level security;

grant usage on schema public to authenticated;
revoke all privileges on table public.issue_analyses from public, anon;
grant select, insert, update, delete
  on table public.issue_analyses to authenticated;

create policy "Users can read their own analyses"
  on public.issue_analyses for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own analyses"
  on public.issue_analyses for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own analyses"
  on public.issue_analyses for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own analyses"
  on public.issue_analyses for delete to authenticated
  using ((select auth.uid()) = user_id);
