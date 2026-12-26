-- Run once, in a NEW disposable test project only.
begin;
create table public.customers(
 id integer primary key,
 full_name text not null,
 email text not null unique,
 city text,
 salary numeric(12,2),
 status text
);
create table public.orders(
 id integer primary key,
 customer_id integer not null references public.customers(id) on delete cascade,
 amount numeric(12,2) not null
);
alter table public.customers enable row level security;
alter table public.orders enable row level security;
revoke all on public.customers, public.orders from anon, authenticated, service_role, public;
grant insert on public.customers, public.orders to service_role;
commit;
