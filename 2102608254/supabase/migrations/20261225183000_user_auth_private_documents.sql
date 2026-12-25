-- User-owned profiles, document metadata, page text, and private PDF storage.
-- All app requests use authenticated user JWTs; no service-role access is needed.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  filename text not null,
  content_type text not null default 'application/pdf' check (content_type = 'application/pdf'),
  size_bytes bigint not null check (size_bytes > 0),
  storage_path text not null unique,
  page_count integer check (page_count is null or page_count >= 0),
  pages_with_text integer not null default 0 check (pages_with_text >= 0),
  extraction_status text not null check (
    extraction_status in ('extracted', 'needs_ocr', 'encrypted', 'empty', 'unreadable', 'partial')
  ),
  extraction_message text not null default '',
  uploaded_at timestamptz not null default now(),
  unique (id, owner_id)
);

create index if not exists documents_owner_uploaded_idx
  on public.documents (owner_id, uploaded_at desc);

create table if not exists public.document_pages (
  document_id uuid not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  page_number integer not null check (page_number > 0),
  extracted_text text not null default '',
  created_at timestamptz not null default now(),
  primary key (document_id, page_number),
  foreign key (document_id, owner_id)
    references public.documents (id, owner_id)
    on delete cascade
);

create index if not exists document_pages_owner_document_idx
  on public.document_pages (owner_id, document_id);

alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_pages enable row level security;

revoke all on table public.profiles, public.documents, public.document_pages from anon;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, delete on table public.documents to authenticated;
grant select, insert, delete on table public.document_pages to authenticated;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists documents_select_own on public.documents;
create policy documents_select_own on public.documents
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists documents_insert_own on public.documents;
create policy documents_insert_own on public.documents
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists documents_delete_own on public.documents;
create policy documents_delete_own on public.documents
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists document_pages_select_own on public.document_pages;
create policy document_pages_select_own on public.document_pages
  for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists document_pages_insert_own on public.document_pages;
create policy document_pages_insert_own on public.document_pages
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists document_pages_delete_own on public.document_pages;
create policy document_pages_delete_own on public.document_pages
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- Private bucket. Upsert only this bucket's security/size settings if it exists.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('policy-documents', 'policy-documents', false, 20971520, array['application/pdf'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Object names always begin with the verified owner's UUID.
drop policy if exists policy_documents_select_own on storage.objects;
create policy policy_documents_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'policy-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists policy_documents_insert_own on storage.objects;
create policy policy_documents_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'policy-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists policy_documents_delete_own on storage.objects;
create policy policy_documents_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'policy-documents'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
