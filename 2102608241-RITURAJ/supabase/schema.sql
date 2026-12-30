-- KnowSphere AI - Supabase Schema
-- Run this script in the Supabase Dashboard -> SQL Editor.

-- 1. Enable pgvector extension
create extension if not exists vector;

-- 2. Documents table
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  type text not null check (type in ('note', 'link', 'pdf')),
  content text,
  source_url text,
  file_path text,
  summary text,
  tags text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  created_at timestamptz not null default now()
);

create index if not exists documents_user_id_idx on public.documents (user_id);

-- 3. Chunks table
create table if not exists public.chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  content text not null,
  embedding vector(768) not null
);

create index if not exists chunks_user_id_idx on public.chunks (user_id);
create index if not exists chunks_document_id_idx on public.chunks (document_id);

-- HNSW cosine similarity index on chunks.embedding
create index if not exists chunks_embedding_hnsw_idx
  on public.chunks
  using hnsw (embedding vector_cosine_ops);

-- 4. Chat messages table
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_user_id_idx on public.chat_messages (user_id);

-- 5. Vector similarity search function
create or replace function public.match_chunks(
  query_embedding vector(768),
  match_count int,
  p_user_id uuid
)
returns table (
  content text,
  document_id uuid,
  similarity float
)
language sql
stable
as $$
  select
    c.content,
    c.document_id,
    1 - (c.embedding <=> query_embedding) as similarity
  from public.chunks c
  where c.user_id = p_user_id
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- 6. Row Level Security (RLS)
alter table public.documents enable row level security;
alter table public.chunks enable row level security;
alter table public.chat_messages enable row level security;

create policy "Users can manage their own documents"
  on public.documents
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can manage their own chunks"
  on public.chunks
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can manage their own chat messages"
  on public.chat_messages
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 7. Private storage bucket for uploaded documents (files stored under <user_id>/...)
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

create policy "Users can view their own document files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can upload their own document files"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can update their own document files"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete their own document files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
