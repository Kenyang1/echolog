// delete-account — erases the caller's account and everything in it.
// Required by SPEC §9.6 and App Store guideline 5.1.1(v).
//
// Two clients on purpose: the caller's JWT proves WHO is asking (no user id
// is accepted from the request body — that would let anyone delete anyone),
// and the service-role client does the deleting. Entries, logs, reflections,
// and the profile row cascade from auth.users.
//
// Request:  POST {}  (Authorization: Bearer <user jwt>)
// Response: { ok: true } | { ok: false, error: string }

import { createClient } from 'jsr:@supabase/supabase-js@2';

import { handleOptions, json } from '../_shared/cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ ok: false, error: 'missing authorization' }, 401);

  const asUser = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: userError,
  } = await asUser.auth.getUser();
  if (userError || !user) return json({ ok: false, error: 'not signed in' }, 401);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // Stored audio (only present when the user opted into retention) lives
  // outside the cascade, so clear it explicitly first. Paginated and
  // VERIFIED (audit B13): list() defaults to 100 objects, and a sweep that
  // fails must abort BEFORE deleteUser — voice files must never become
  // untraceable survivors of a "deleted" account. Removal shifts the
  // window, so each pass re-lists from the start; the pass cap is a
  // runaway backstop far above any real archive.
  // Error logs carry .name only: a storage message can embed the object key,
  // which contains the user id (edge-function gate; §9.5 adjacent).
  const PAGE = 100;
  for (let pass = 0; pass < 1000; pass++) {
    const { data: files, error: listError } = await admin.storage
      .from('audio')
      .list(user.id, { limit: PAGE });
    if (listError) {
      console.error('delete-account storage list failed', listError.name ?? 'error');
      return json({ ok: false, error: "couldn't clear stored audio" }, 500);
    }
    if (!files || files.length === 0) break;
    // Folder placeholder rows (id: null) are not removable objects; if only
    // those remain, stop — the verification below fails closed on them
    // (edge-function gate: remove() no-ops on them with error: null).
    const removable = files.filter((f) => f.id !== null);
    if (removable.length === 0) break;
    const { data: removed, error: removeError } = await admin.storage
      .from('audio')
      .remove(removable.map((f) => `${user.id}/${f.name}`));
    if (removeError) {
      console.error('delete-account storage remove failed', removeError.name ?? 'error');
      return json({ ok: false, error: "couldn't clear stored audio" }, 500);
    }
    // A 200 that deleted nothing means no progress is possible — reach the
    // fail-closed verification below in two round trips, not a thousand.
    if (!removed || removed.length === 0) break;
  }

  // VERIFIED, for real this time (audit B13): the prefix must actually be
  // empty before the account goes. A silent partial removal, a nested
  // survivor, or cap exhaustion all land here and abort — voice files must
  // never become untraceable survivors of a deleted account.
  const { data: leftover, error: verifyError } = await admin.storage
    .from('audio')
    .list(user.id, { limit: 1 });
  if (verifyError || (leftover && leftover.length > 0)) {
    console.error(
      'delete-account sweep incomplete',
      verifyError ? (verifyError.name ?? 'error') : 'objects remain'
    );
    return json({ ok: false, error: "couldn't clear stored audio" }, 500);
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    // Stable copy to the client (audit B14); .name only in the log — a
    // wrapped Postgres detail can embed "Key (user_id)=(<uuid>)".
    console.error('delete-account failed', deleteError.name ?? 'error');
    return json({ ok: false, error: "couldn't delete the account" }, 500);
  }

  console.log(JSON.stringify({ fn: 'delete-account', ok: true }));
  return json({ ok: true });
});
