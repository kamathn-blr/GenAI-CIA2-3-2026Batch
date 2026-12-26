-- Run in the Supabase SQL Editor for the DataForge project.
begin;

create table if not exists public.dataforge_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.dataforge_profiles enable row level security;
revoke all on table public.dataforge_profiles from public, anon, authenticated, service_role;
grant select on table public.dataforge_profiles to authenticated;

drop policy if exists dataforge_read_own_profile on public.dataforge_profiles;
create policy dataforge_read_own_profile
  on public.dataforge_profiles for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.dataforge_create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.dataforge_profiles (user_id, created_at)
  values (new.id, coalesce(new.created_at, now()))
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke execute on function public.dataforge_create_profile() from public, anon, authenticated, service_role;

create or replace trigger dataforge_on_auth_user_created
  after insert on auth.users
  for each row execute function public.dataforge_create_profile();

-- Include accounts already registered with Supabase Auth in this project.
insert into public.dataforge_profiles (user_id, created_at)
select id, coalesce(created_at, now()) from auth.users
on conflict (user_id) do nothing;

commit;

-- To check the stored IDs, run this separately:
-- select user_id, created_at from public.dataforge_profiles order by created_at desc;
