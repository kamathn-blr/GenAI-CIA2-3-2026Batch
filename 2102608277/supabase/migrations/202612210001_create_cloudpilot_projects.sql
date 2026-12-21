create table if not exists public.cloudpilot_projects (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 6 and 100 and id ~ '^[A-Za-z0-9_-]+$'),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists cloudpilot_projects_user_updated_idx
  on public.cloudpilot_projects (user_id, updated_at desc);

alter table public.cloudpilot_projects enable row level security;

revoke all on table public.cloudpilot_projects from anon, authenticated;
grant select, insert, update, delete on table public.cloudpilot_projects to authenticated;

drop policy if exists "Users can view their own CloudPilot projects" on public.cloudpilot_projects;
create policy "Users can view their own CloudPilot projects"
  on public.cloudpilot_projects for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own CloudPilot projects" on public.cloudpilot_projects;
create policy "Users can create their own CloudPilot projects"
  on public.cloudpilot_projects for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own CloudPilot projects" on public.cloudpilot_projects;
create policy "Users can update their own CloudPilot projects"
  on public.cloudpilot_projects for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own CloudPilot projects" on public.cloudpilot_projects;
create policy "Users can delete their own CloudPilot projects"
  on public.cloudpilot_projects for delete
  to authenticated
  using ((select auth.uid()) = user_id);
