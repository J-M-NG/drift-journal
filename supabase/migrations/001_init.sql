-- Drift Phase 1/2 Supabase schema
-- Run this in the Supabase SQL Editor or via `supabase db push`.

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_date date not null,
  signals jsonb not null default '{}'::jsonb,
  day_snapshot text not null default '',
  prompts jsonb not null default '[]'::jsonb,
  prompt_source text not null default 'offline',
  mood text not null default '',
  answers jsonb not null default '{}'::jsonb,
  evening_tags text[] not null default '{}',
  note text not null default '',
  ping_time text not null default '15:42',
  photo_path text,
  photo_caption text,
  photo_captured_at text,
  saved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_date)
);

alter table public.entries enable row level security;

create policy "Users can read own entries"
  on public.entries for select
  using (auth.uid() = user_id);

create policy "Users can insert own entries"
  on public.entries for insert
  with check (auth.uid() = user_id);

create policy "Users can update own entries"
  on public.entries for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own entries"
  on public.entries for delete
  using (auth.uid() = user_id);

create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists entries_set_updated_at on public.entries;
create trigger entries_set_updated_at
  before update on public.entries
  for each row execute function public.set_updated_at();

-- Private bucket for daily photo moments
insert into storage.buckets (id, name, public)
values ('drift-photos', 'drift-photos', false)
on conflict (id) do nothing;

create policy "Users can read own photos"
  on storage.objects for select
  using (
    bucket_id = 'drift-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can upload own photos"
  on storage.objects for insert
  with check (
    bucket_id = 'drift-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can update own photos"
  on storage.objects for update
  using (
    bucket_id = 'drift-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can delete own photos"
  on storage.objects for delete
  using (
    bucket_id = 'drift-photos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
