import { supabase } from '@/lib/supabase';

// Anonymous → permanent conversion keeps the SAME user id, so every entry,
// log, and the profile row survive untouched (Supabase anonymous-users guide).
// With email confirmations ON the conversion completes when the link is
// clicked; the words are safe on this device either way.

export class AccountExistsError extends Error {
  constructor() {
    super('an account with this email already exists');
  }
}

export type CreateAccountResult = 'converted' | 'confirmation-sent';

export async function createAccount(
  email: string,
  password: string
): Promise<CreateAccountResult> {
  const { data, error } = await supabase.auth.updateUser({ email, password });
  if (error) {
    if (
      error.code === 'email_exists' ||
      error.code === 'email_address_taken' ||
      /already.*(registered|exists|taken)/i.test(error.message)
    ) {
      throw new AccountExistsError();
    }
    throw new Error(error.message);
  }

  const user = data.user;
  // Confirmations off: email lands immediately and is_anonymous flips.
  if (user.email && user.is_anonymous === false) return 'converted';
  // Confirmations on: new_email holds the pending address until the link is
  // clicked; the session stays valid and local data stays put.
  return 'confirmation-sent';
}

/** Sign in to an EXISTING account. Replaces the current (anonymous) session —
 *  callers must warn first if this device holds anonymous entries, because
 *  those rows stay with the abandoned anonymous user (MVP: no merge). */
export async function signInExisting(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
}

/** Sign out; AuthProvider observes SIGNED_OUT and boots a fresh anonymous
 *  session so the app never runs without one. */
export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}
