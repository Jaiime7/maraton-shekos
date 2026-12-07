-- Maraton Sorpresa Preboda (Fernando & Karla) — Supabase Schema
-- Run this script once in the Supabase SQL Editor.

create table if not exists public.race_state (
  id text primary key default 'main',
  status text not null default 'not_started'
    check (status in ('not_started', 'running', 'paused', 'finished')),
  current_kilometer double precision not null default 0,
  completed_checkpoint_ids text[] not null default '{}',
  current_lat double precision,
  current_lng double precision,
  distance_to_next_meters double precision,
  started_at timestamptz,
  finished_at timestamptz,
  forced_checkpoint_id text,
  forced_checkpoint_triggered_at timestamptz,
  claimed_friends text[] not null default '{}',
  track_points jsonb not null default '[]'::jsonb,
  event_logs jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Safe migrations for existing databases:
alter table public.race_state
  add column if not exists claimed_friends text[] not null default '{}';
alter table public.race_state
  add column if not exists track_points jsonb not null default '[]'::jsonb;
alter table public.race_state
  add column if not exists event_logs jsonb not null default '[]'::jsonb;

-- Optional table to store real checkpoints without leaking surprises in public Git.
create table if not exists public.checkpoints (
  id text primary key,
  kilometer double precision not null,
  title text not null,
  clue text not null,
  lat double precision not null,
  lng double precision not null,
  radius_meters integer not null default 30,
  type text not null check (type in ('friend', 'digital', 'finish')),
  friend_name text,
  friend_avatar_url text,
  reward_or_game_title text not null,
  reward_or_game_description text not null,
  media_url text
);

-- Seed the single active race row.
insert into public.race_state (id, status, current_kilometer, completed_checkpoint_ids)
values ('main', 'not_started', 0, '{}')
on conflict (id) do nothing;

-- Enable Row Level Security.
alter table public.race_state enable row level security;
alter table public.checkpoints enable row level security;

-- Everyone (guide, friends, staff) can read live race state and checkpoints.
drop policy if exists "race_state_select_all" on public.race_state;
create policy "race_state_select_all"
  on public.race_state
  for select
  using (true);

drop policy if exists "checkpoints_select_all" on public.checkpoints;
create policy "checkpoints_select_all"
  on public.checkpoints
  for select
  using (true);

-- Guide updates race_state from the client (enforced as role === 'guide' in app code).
-- Staff master controls go through /api/staff/action with SUPABASE_SERVICE_ROLE_KEY.
drop policy if exists "race_state_update_guide" on public.race_state;
create policy "race_state_update_guide"
  on public.race_state
  for update
  using (id = 'main')
  with check (id = 'main');

-- Selfies captured at each checkpoint (compressed JPEG data URLs, ~100-180 KB each).
create table if not exists public.checkpoint_selfies (
  checkpoint_id text primary key,
  friend_name text,
  photo_data text not null,
  taken_at timestamptz not null default now()
);

alter table public.checkpoint_selfies enable row level security;

drop policy if exists "checkpoint_selfies_select_all" on public.checkpoint_selfies;
create policy "checkpoint_selfies_select_all"
  on public.checkpoint_selfies
  for select
  using (true);

-- Archived full race sessions (track points, checkpoints, selfies, timings, and logs).
create table if not exists public.race_sessions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  started_at timestamptz,
  finished_at timestamptz,
  total_duration_seconds integer not null default 0,
  total_distance_km double precision not null default 0,
  checkpoints jsonb not null default '[]'::jsonb,
  track_points jsonb not null default '[]'::jsonb,
  event_logs jsonb not null default '[]'::jsonb,
  selfies jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.race_sessions enable row level security;

drop policy if exists "race_sessions_select_all" on public.race_sessions;
create policy "race_sessions_select_all"
  on public.race_sessions
  for select
  using (true);

-- Enable Supabase Realtime for live snowball tracking across all connected phones.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'race_state'
  ) then
    alter publication supabase_realtime add table public.race_state;
  end if;
end $$;
