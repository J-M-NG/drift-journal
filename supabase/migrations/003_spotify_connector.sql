-- Drift Milestone 3: OAuth connector token storage
-- Run this in the Supabase SQL Editor or via `supabase db push`.

create table if not exists public.user_connectors (
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  access_token text not null,
  refresh_token text,
  expires_at timestamptz,
  scope text,
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.user_connectors enable row level security;

create policy "Users can read own connectors"
  on public.user_connectors for select
  using (auth.uid() = user_id);

create policy "Users can insert own connectors"
  on public.user_connectors for insert
  with check (auth.uid() = user_id);

create policy "Users can update own connectors"
  on public.user_connectors for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own connectors"
  on public.user_connectors for delete
  using (auth.uid() = user_id);

drop trigger if exists user_connectors_set_updated_at on public.user_connectors;
create trigger user_connectors_set_updated_at
  before update on public.user_connectors
  for each row execute function public.set_updated_at();
