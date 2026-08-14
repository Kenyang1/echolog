-- Day 11: weekly reflections + the plan flag they gate on.
-- Run in the Supabase SQL editor (or `supabase db push`).

-- Plus is the paid tier (Day 15 wires purchases); during beta everyone is
-- 'free' and reflections stay open — the gate exists so flipping it later
-- is a config change, not a migration.
alter table profiles
  add column if not exists plan text not null default 'free'
    check (plan in ('free', 'plus'));

create table if not exists reflections (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users on delete cascade,
  -- Monday of the ISO week this reflection covers (user's local timezone).
  week_start    date not null,
  body          text not null,
  entry_count   integer not null default 0,
  model_meta    jsonb not null default '{}',
  created_at    timestamptz not null default now(),
  unique (user_id, week_start)
);

create index if not exists reflections_user_week_idx
  on reflections (user_id, week_start desc);

alter table reflections enable row level security;

create policy "own reflections" on reflections for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
