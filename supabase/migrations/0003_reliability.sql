-- Reliability hardening (SPEC.md §11 Phase 2 item 3; audit 2026-08-22 finding B6).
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

alter table entries add column client_id text;

create unique index entries_user_client_uidx
  on entries (user_id, client_id);

create or replace function public.save_entry(p_entry jsonb, p_logs jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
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
    coalesce(
      (select array_agg(x) from jsonb_array_elements_text(p_entry->'mood_labels') as t(x)),
      '{}'::text[]
    ),
    coalesce(p_entry->>'source', 'voice'),
    coalesce((p_entry->>'sensitive')::boolean, false),
    coalesce(p_entry->'model_meta', '{}'::jsonb)
  )
  on conflict (user_id, client_id) do nothing
  returning id into v_id;

  if v_id is null then
    -- The same capture already landed (this is a retry): idempotent no-op.
    -- Its logs were written in the same transaction as the original entry.
    select id into v_id
      from public.entries
      where user_id = auth.uid() and client_id = p_entry->>'client_id';
    return v_id;
  end if;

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

  return v_id;
end;
$$;
