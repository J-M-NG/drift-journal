-- Drift Milestone 2: pgvector semantic memory & weekly reflections
-- Run this in the Supabase SQL Editor or via `supabase db push`.

create extension if not exists vector;

alter table public.entries
  add column if not exists embedding vector(768),
  add column if not exists embedded_at timestamptz;

create index if not exists entries_embedding_hnsw_idx
  on public.entries
  using hnsw (embedding vector_cosine_ops);

create or replace function public.match_entries(
  query_embedding vector(768),
  match_count int default 5,
  match_threshold float default 0.30
)
returns table (
  entry_date date,
  mood text,
  note text,
  day_snapshot text,
  evening_tags text[],
  signals jsonb,
  similarity float
)
language sql
stable
security invoker
as $$
  select
    e.entry_date,
    e.mood,
    e.note,
    e.day_snapshot,
    e.evening_tags,
    e.signals,
    1 - (e.embedding <=> query_embedding) as similarity
  from public.entries e
  where e.user_id = auth.uid()
    and e.embedding is not null
    and 1 - (e.embedding <=> query_embedding) >= match_threshold
  order by e.embedding <=> query_embedding
  limit greatest(1, least(match_count, 20));
$$;

create table if not exists public.weekly_reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  week_end date not null,
  title text not null,
  letter text not null,
  source text not null default 'offline',
  generated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

alter table public.weekly_reflections enable row level security;

create policy "Users can read own reflections"
  on public.weekly_reflections for select
  using (auth.uid() = user_id);

create policy "Users can insert own reflections"
  on public.weekly_reflections for insert
  with check (auth.uid() = user_id);

create policy "Users can update own reflections"
  on public.weekly_reflections for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own reflections"
  on public.weekly_reflections for delete
  using (auth.uid() = user_id);
