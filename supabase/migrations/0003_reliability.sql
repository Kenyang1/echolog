-- Reliability hardening (SPEC.md §11 Phase 2 item 3; audit 2026-08-22 finding B6,
-- revised per the supabase-security-auditor + reliability-reviewer gates).
--
-- 1. Idempotency: the app stamps every capture with a stable client_id, so a
--    retried save (lost response, resurrected outbox item, double tap) hits the
--    unique index instead of writing a second entry. Existing rows keep
--    client_id null; Postgres unique indexes treat nulls as distinct, so they
--    never collide with each other.
-- 2. Atomicity: save_entry writes the entry and its logs in one transaction,
--    replacing the client's insert-then-compensate pair that could strand an
--    entry without its logs.
--
-- SECURITY INVOKER on purpose: the function runs as the calling user, so the
-- RLS policies from 0001 still gate every row it touches, and user_id comes
-- from auth.uid() — never from the request body.

alter table public.entries add column if not exists client_id text;

-- The app only ever sends a UUIDv4 (36 chars) or "ob-" + UUIDv4 (39); the
-- bound stops a hostile direct caller from bloating the shared index.
do $$ begin
  alter table public.entries add constraint entries_client_id_len
    check (client_id is null or char_length(client_id) between 8 and 64);
exception when duplicate_object then null; end $$;

create unique index if not exists entries_user_client_uidx
  on public.entries (user_id, client_id);

create or replace function public.save_entry(p_entry jsonb, p_logs jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id       uuid;
  v_inserted boolean;
  v_labels   text[];
begin
  -- Airtight identity assertion for machine-initiated saves (the outbox
  -- drain stamps the owner it enqueued for): if the session that reaches us
  -- belongs to anyone else — a sign-out raced the drain and no client-side
  -- check can outrun token attachment — refuse instead of writing another
  -- user's words into this account.
  if p_entry ? 'expected_user_id'
     and (p_entry->>'expected_user_id')::uuid is distinct from auth.uid() then
    raise exception 'identity mismatch';
  end if;

  -- Input bounds: cheap guards against unmetered work from a direct caller.
  -- The app sends a handful of logs and at most 3 labels.
  if jsonb_array_length(coalesce(p_logs, '[]'::jsonb)) > 50 then
    raise exception 'too many logs';
  end if;

  -- Tolerate absent OR explicitly-null mood_labels (non-arrays become empty
  -- rather than aborting an otherwise valid save); clamp to 8.
  if jsonb_typeof(p_entry->'mood_labels') = 'array' then
    v_labels := coalesce(
      (select array_agg(x)
         from (select x from jsonb_array_elements_text(p_entry->'mood_labels') as t(x) limit 8) s),
      '{}'::text[]
    );
  else
    v_labels := '{}'::text[];
  end if;

  insert into public.entries
    (user_id, client_id, local_date, raw_transcript, polished_text,
     mood_score, mood_labels, source, sensitive, model_meta)
  values (
    auth.uid(),
    p_entry->>'client_id',
    (p_entry->>'local_date')::date,
    p_entry->>'raw_transcript',
    p_entry->>'polished_text',
    (p_entry->>'mood_score')::smallint,
    v_labels,
    coalesce(p_entry->>'source', 'voice'),
    coalesce((p_entry->>'sensitive')::boolean, false),
    coalesce(p_entry->'model_meta', '{}'::jsonb)
  )
  -- A self-write no-op forces RETURNING to yield the existing row on a
  -- retry, so the caller always gets an id back — no separate SELECT, no
  -- dependency on the transaction isolation level, no race with a concurrent
  -- duplicate. (xmax = 0) distinguishes a fresh insert from a dedupe so the
  -- app can say "already saved" instead of celebrating a write that did not
  -- happen. RLS: the conflicting row is by construction the caller's own
  -- (the arbiter index leads with user_id).
  on conflict (user_id, client_id) do update
    set client_id = excluded.client_id
  returning id, (xmax = 0) into v_id, v_inserted;

  if v_inserted then
    insert into public.logs
      (entry_id, user_id, category, value, unit, duration_min, details, occurred_on)
    select
      v_id,
      auth.uid(),
      (l->>'category')::public.category,
      (l->>'value')::numeric,
      l->>'unit',
      (l->>'duration_min')::integer,
      coalesce(l->'details', '{}'::jsonb),
      (l->>'occurred_on')::date
    from jsonb_array_elements(coalesce(p_logs, '[]'::jsonb)) as l;
  end if;

  return jsonb_build_object('id', v_id, 'inserted', v_inserted);
end;
$$;

-- Callable by signed-in users only (anonymous sign-ins are `authenticated`
-- with a real sub, so they are unaffected). Default PUBLIC execute would let
-- unauthenticated holders of the anon key burn compute on parsing jsonb.
revoke execute on function public.save_entry(jsonb, jsonb) from public, anon;
grant execute on function public.save_entry(jsonb, jsonb) to authenticated, service_role;
