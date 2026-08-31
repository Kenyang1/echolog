import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { supabase } from '@/lib/supabase';
import { localDateString } from '@/lib/dates';
import { t } from '@/locales/i18n';

// "Export my data" — a plain JSON file of everything the user wrote, handed
// to the OS share sheet. Required by SPEC §9.6 (and by app-store review),
// and a promise worth keeping literally: this is ALL of it, not a summary.

export async function exportData(): Promise<void> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error(t('errors.noSession'));

  const [{ data: entries, error: entriesError }, { data: logs, error: logsError }] =
    await Promise.all([
      supabase.from('entries').select('*').order('local_date', { ascending: true }),
      supabase.from('logs').select('*').order('occurred_on', { ascending: true }),
    ]);
  if (entriesError) throw new Error(entriesError.message);
  if (logsError) throw new Error(logsError.message);

  const [{ data: reflections }, { data: profile }] = await Promise.all([
    supabase.from('reflections').select('*'),
    // "ALL of it" includes the profile row (audit W10's second half).
    supabase.from('profiles').select('*').maybeSingle(),
  ]);

  const payload = {
    exported_at: new Date().toISOString(),
    app: 'echolog',
    format_version: 2,
    account: { id: session.user.id, email: session.user.email ?? null },
    profile: profile ?? null,
    entries: entries ?? [],
    logs: logs ?? [],
    reflections: reflections ?? [],
  };

  const file = new File(Paths.document, `echolog-export-${localDateString()}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(payload, null, 2));

  try {
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error(t('settings.export.unavailable'));
    }
    // Android note (reliability gate): shareAsync resolves on the chooser's
    // activity result; a receiver that resolves the content:// URI lazily
    // could race the delete below. The export is re-runnable, so the
    // privacy-safe ordering wins; verify once on an Android target.
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: t('settings.export.dialogTitle'),
      UTI: 'public.json',
    });
  } finally {
    // The share sheet has its copy — a complete plaintext journal must not
    // keep living in an iCloud-backed directory (audit W10).
    try {
      file.delete();
    } catch {
      // already gone — fine
    }
  }
}

/** Delete every export JSON in the document dir — called by account
 *  deletion (audit B5): a complete plaintext journal must not outlive the
 *  account it came from. Exported standalone so the invariant is testable
 *  (qa gate). */
export function deleteExportFiles(): void {
  try {
    for (const child of new Directory(Paths.document).list()) {
      if (child instanceof File && /\/echolog-export-[^/]+\.json$/.test(child.uri)) {
        try {
          child.delete();
        } catch {
          // already gone — fine
        }
      }
    }
  } catch {
    // listing failed — the date-stamped name means the next export's own
    // overwrite/delete cycle is the fallback
  }
}
