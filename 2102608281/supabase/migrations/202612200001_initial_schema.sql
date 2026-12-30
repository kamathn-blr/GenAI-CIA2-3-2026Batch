create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create type public.paper_status as enum ('uploaded','extracting','embedding','indexing','completed','failed');
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, full_name text, avatar_url text, theme text not null default 'system' check (theme in ('light','dark','system')), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.research_papers (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, title text not null, file_name text not null, storage_path text not null unique, file_size bigint not null check(file_size > 0), mime_type text not null default 'application/pdf' check(mime_type='application/pdf'), status public.paper_status not null default 'uploaded', page_count integer, error_message text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index research_papers_user_date on public.research_papers(user_id, created_at desc);
create table public.document_chunks (id uuid primary key default gen_random_uuid(), paper_id uuid not null references public.research_papers(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, chunk_index integer not null, page_start integer not null check(page_start > 0), page_end integer not null check(page_end >= page_start), content text not null, embedding extensions.vector(1536) not null, created_at timestamptz not null default now(), unique(paper_id, chunk_index));
create index document_chunks_user_paper on public.document_chunks(user_id, paper_id);
create index document_chunks_embedding_hnsw on public.document_chunks using hnsw (embedding extensions.vector_cosine_ops) with (m=16, ef_construction=64);
create table public.conversations (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, title text not null default 'New conversation', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index conversations_user_updated on public.conversations(user_id, updated_at desc);
create table public.conversation_papers (conversation_id uuid not null references public.conversations(id) on delete cascade, paper_id uuid not null references public.research_papers(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, primary key(conversation_id,paper_id));
create table public.messages (id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.conversations(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, role text not null check(role in ('user','assistant')), content text not null, citations jsonb not null default '[]'::jsonb, created_at timestamptz not null default now());
create index messages_conversation_date on public.messages(conversation_id, created_at);
create table public.paper_metadata (paper_id uuid primary key references public.research_papers(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, metadata jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
create table public.processing_jobs (id uuid primary key default gen_random_uuid(), paper_id uuid not null references public.research_papers(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, status public.paper_status not null default 'uploaded', attempts integer not null default 0, error_message text, started_at timestamptz, completed_at timestamptz, created_at timestamptz not null default now());
create index processing_jobs_pending on public.processing_jobs(status, created_at) where status in ('uploaded','failed');

create or replace function public.match_document_chunks(query_embedding extensions.vector(1536), match_user_id uuid, match_paper_ids uuid[] default null, match_count integer default 8)
returns table(id uuid, paper_id uuid, content text, page_start integer, page_end integer, similarity float)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.paper_id, c.content, c.page_start, c.page_end, 1 - (c.embedding OPERATOR(extensions.<=>) query_embedding) as similarity
  from public.document_chunks c join public.research_papers p on p.id=c.paper_id
  where c.user_id=auth.uid() and p.user_id=auth.uid() and match_user_id=auth.uid() and p.status='completed'
    and (match_paper_ids is null or c.paper_id=any(match_paper_ids))
  order by c.embedding OPERATOR(extensions.<=>) query_embedding limit greatest(1, least(match_count, 20));
$$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.profiles(id, full_name) values(new.id, coalesce(new.raw_user_meta_data->>'full_name','')); return new; end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at=now(); return new; end; $$;
create trigger touch_papers before update on public.research_papers for each row execute function public.touch_updated_at();
create trigger touch_conversations before update on public.conversations for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.research_papers enable row level security;
alter table public.document_chunks enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_papers enable row level security;
alter table public.messages enable row level security;
alter table public.paper_metadata enable row level security;
alter table public.processing_jobs enable row level security;
create policy profiles_owner on public.profiles for all using(id=auth.uid()) with check(id=auth.uid());
create policy papers_owner on public.research_papers for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy chunks_owner on public.document_chunks for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy conversations_owner on public.conversations for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy conversation_papers_owner on public.conversation_papers for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy messages_owner on public.messages for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy paper_metadata_owner on public.paper_metadata for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy processing_jobs_owner on public.processing_jobs for all using(user_id=auth.uid()) with check(user_id=auth.uid());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('research-papers','research-papers',false,52428800,array['application/pdf']) on conflict(id) do nothing;
create policy paper_storage_select on storage.objects for select to authenticated using(bucket_id='research-papers' and (storage.foldername(name))[1]=auth.uid()::text);
create policy paper_storage_insert on storage.objects for insert to authenticated with check(bucket_id='research-papers' and (storage.foldername(name))[1]=auth.uid()::text);
create policy paper_storage_update on storage.objects for update to authenticated using(bucket_id='research-papers' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='research-papers' and (storage.foldername(name))[1]=auth.uid()::text);
create policy paper_storage_delete on storage.objects for delete to authenticated using(bucket_id='research-papers' and (storage.foldername(name))[1]=auth.uid()::text);


