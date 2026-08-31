-- Privacy cluster (SPEC.md §6 "Storage", §9.1; audit findings B2/B3).
-- Run in the Supabase SQL editor (or `supabase db push` once linked) — and
-- run BEFORE deploying the delete-account function, whose sweep now fails
-- closed on a missing bucket. Post-apply check (policy DDL on
-- storage.objects can 42501 on some projects):
--   select policyname from pg_policies
--     where schemaname = 'storage' and tablename = 'objects';
-- Any pre-existing storage.objects policy for this bucket found there that
-- is not "own audio" should be dropped by name — permissive policies
-- OR-combine.
--
-- The private `audio` bucket and its ownership policy, created BEFORE any
-- upload path ships (B3's fix direction: never let the first upload land in
-- an unpoliced bucket). Objects live at {user_id}/{entry_id}.m4a; the policy
-- scopes every operation to the first path segment matching the caller.
--
-- Size/type limits are enforced by the bucket itself: ~2 minutes of m4a is
-- well under 5 MiB, so anything larger is not a take this app produced.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'audio',
  'audio',
  false,
  5242880, -- 5 MiB
  array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/mp4a-latm']
)
-- DO UPDATE, not DO NOTHING (security gate): if an 'audio' bucket already
-- exists (delete-account has referenced one since Phase 1), the security
-- properties — private, capped, mime-limited — must be APPLIED, not
-- silently skipped while the migration reports success.
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Depth is part of the contract: exactly {user_id}/{file}. Without the
-- array_length guard a client could create {uid}/sub/x.m4a, which lists as
-- an unremovable folder row and would survive the account-deletion sweep
-- (edge-function + security gates).
drop policy if exists "own audio" on storage.objects;
create policy "own audio" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'audio'
    and (storage.foldername(name))[1] = auth.uid()::text
    and array_length(storage.foldername(name), 1) = 1
  )
  with check (
    bucket_id = 'audio'
    and (storage.foldername(name))[1] = auth.uid()::text
    and array_length(storage.foldername(name), 1) = 1
  );

-- entries.audio_path is client-writable text under the own-entries policy;
-- bound it to the row's own prefix (mirrors entries_client_id_len from
-- 0003). A foreign path was already harmless — every consumer is RLS-scoped
-- — but a constraint beats a convention. All existing rows are null.
do $$ begin
  alter table public.entries add constraint entries_audio_path_own
    check (
      audio_path is null
      or (audio_path like user_id::text || '/%'
          and audio_path not like '%/%/%') -- agrees with the policy's depth rule
    );
exception when duplicate_object then null; end $$;
