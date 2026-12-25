create extension if not exists pgtap with schema extensions;

begin;
select plan(9);

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated', 'rls-a@example.test', '', now(), now(), now()),
  ('22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated', 'rls-b@example.test', '', now(), now(), now())
on conflict (id) do nothing;

insert into public.profiles (id, display_name) values
  ('11111111-1111-4111-8111-111111111111', 'A'),
  ('22222222-2222-4222-8222-222222222222', 'B')
on conflict (id) do nothing;

insert into public.documents (id, owner_id, filename, size_bytes, storage_path, extraction_status) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'a.pdf', 100, '11111111-1111-4111-8111-111111111111/a/a.pdf', 'extracted'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'b.pdf', 100, '22222222-2222-4222-8222-222222222222/b/b.pdf', 'extracted')
on conflict (id) do nothing;

insert into public.document_pages (document_id, owner_id, page_number, extracted_text) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 1, 'private A'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 1, 'private B')
on conflict do nothing;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select is((select count(*)::int from public.profiles), 1, 'user A sees only own profile');
select is((select count(*)::int from public.documents), 1, 'user A sees only own documents');
select is((select count(*)::int from public.document_pages), 1, 'user A sees only own extracted pages');
select is((select count(*)::int from public.documents where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 0, 'user A cannot read user B document');
select throws_ok($$insert into public.documents (owner_id, filename, size_bytes, storage_path, extraction_status) values ('22222222-2222-4222-8222-222222222222', 'intrude.pdf', 100, '22222222-2222-4222-8222-222222222222/x/x.pdf', 'empty')$$, '42501', 'user A cannot insert a document for user B');
select throws_ok($$insert into public.document_pages (document_id, owner_id, page_number, extracted_text) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 2, 'intrude')$$, '42501', 'user A cannot insert extracted text for user B');
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select is((select count(*)::int from public.documents), 1, 'user B sees only own document');
select is((select count(*)::int from public.document_pages), 1, 'user B sees only own extracted page');
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select is((select count(*)::int from storage.objects where bucket_id = 'policy-documents'), 0, 'no private PDFs are visible before upload');

select * from finish();
rollback;
