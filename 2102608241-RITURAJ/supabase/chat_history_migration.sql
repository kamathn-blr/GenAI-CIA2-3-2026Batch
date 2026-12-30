-- KnowSphere AI - Persistent Chat History Migration
-- Run this script in the Supabase Dashboard -> SQL Editor.

-- 1. Conversations table
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Create or alter chat_messages to reference conversations
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.chat_messages
  add column if not exists conversation_id uuid references public.conversations (id) on delete cascade;

-- 3. Indexes for fast conversation listing and message loading
create index if not exists conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);

create index if not exists chat_messages_conversation_created_idx
  on public.chat_messages (conversation_id, created_at);

-- 4. Row Level Security on both tables
alter table public.conversations enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "Users can manage their own conversations" on public.conversations;
create policy "Users can manage their own conversations"
  on public.conversations
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can manage their own chat messages" on public.chat_messages;
create policy "Users can manage their own chat messages"
  on public.chat_messages
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 5. Optional backfill for any existing chat_messages without a conversation_id
do $$
declare
  rec record;
  new_conv_id uuid;
begin
  for rec in
    select distinct user_id
    from public.chat_messages
    where conversation_id is null
  loop
    insert into public.conversations (user_id, title)
    values (rec.user_id, 'Previous chat')
    returning id into new_conv_id;

    update public.chat_messages
    set conversation_id = new_conv_id
    where user_id = rec.user_id
      and conversation_id is null;
  end loop;
end $$;
