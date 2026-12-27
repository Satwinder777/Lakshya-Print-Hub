-- Lakshya Print Hub — Phase 6 Supabase Schema (Zero-Knowledge Encrypted Sync)
-- Run this once in Supabase Dashboard → SQL Editor → New query.

create table if not exists public.lph_sync_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  byte_size integer not null default 0,
  device_label text default 'Browser',
  envelope jsonb not null
);

create index if not exists idx_lph_sync_user_created
  on public.lph_sync_snapshots (user_id, created_at desc);

-- Strict Row-Level Security: users can ONLY access their own encrypted snapshots
alter table public.lph_sync_snapshots enable row level security;

drop policy if exists "Users read own snapshots" on public.lph_sync_snapshots;
create policy "Users read own snapshots"
  on public.lph_sync_snapshots
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own snapshots" on public.lph_sync_snapshots;
create policy "Users insert own snapshots"
  on public.lph_sync_snapshots
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own snapshots" on public.lph_sync_snapshots;
create policy "Users delete own snapshots"
  on public.lph_sync_snapshots
  for delete
  using (auth.uid() = user_id);
