-- EchoLog initial schema (SPEC.md §6).
-- Run in the Supabase SQL editor (or `supabase db push` once the CLI is linked).
-- Also enable: Authentication → Sign In / Up → Anonymous sign-ins.

create type category as enum
  ('workout','water','sleep','mood','meditation','journal','other');

create table profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text,
  timezone     text not null default 'UTC',
  tracked_categories category[] not null default
    '{workout,water,sleep,mood,meditation,journal,other}',
  keep_audio   boolean not null default false,   -- privacy: opt-IN to retain audio
  created_at   timestamptz not null default now()
);

create table entries (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade,
  local_date     date not null,              -- user-tz date the entry belongs to
  raw_transcript text,
  polished_text  text,                       -- AI journal, user-editable
  mood_score     smallint check (mood_score between 1 and 5),
  mood_labels    text[] not null default '{}',
  source         text not null default 'voice' check (source in ('voice','text')),
  audio_path     text,                       -- storage path; null when discarded
  sensitive      boolean not null default false, -- safety flag from parser
  model_meta     jsonb not null default '{}',    -- model ids, latency, confidence
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table logs (
  id           uuid primary key default gen_random_uuid(),
  entry_id     uuid not null references entries on delete cascade,
  user_id      uuid not null references auth.users on delete cascade,
  category     category not null,
  value        numeric,
  unit         text,
  duration_min integer,
  details      jsonb not null default '{}',
  occurred_on  date not null,   -- resolved date ("yesterday" → actual date)
  created_at   timestamptz not null default now()
);

create index on entries (user_id, local_date desc);
create index on logs (user_id, occurred_on desc);
create index on logs (user_id, category, occurred_on desc);

create or replace function set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end
$$ language plpgsql;

create trigger entries_updated_at
  before update on entries
  for each row execute function set_updated_at();

alter table profiles enable row level security;
alter table entries  enable row level security;
alter table logs     enable row level security;

create policy "own profile" on profiles for all
  using (id = auth.uid()) with check (id = auth.uid());
create policy "own entries" on entries for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own logs" on logs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
