-- Privacy cluster (SPEC.md §6 "Storage", §9.1; audit findings B2/B3).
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
on conflict (id) do nothing;

drop policy if exists "own audio" on storage.objects;
create policy "own audio" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'audio'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'audio'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
