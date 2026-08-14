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
  // outside the cascade, so clear it explicitly first.
  const { data: files } = await admin.storage.from('audio').list(user.id);
  if (files && files.length > 0) {
    await admin.storage.from('audio').remove(files.map((f) => `${user.id}/${f.name}`));
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error('delete-account failed', deleteError.message);
    return json({ ok: false, error: deleteError.message }, 500);
  }

  console.log(JSON.stringify({ fn: 'delete-account', ok: true }));
  return json({ ok: true });
});
