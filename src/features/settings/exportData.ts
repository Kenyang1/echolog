import { File, Paths } from 'expo-file-system';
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

  const { data: reflections } = await supabase.from('reflections').select('*');

  const payload = {
    exported_at: new Date().toISOString(),
    app: 'echolog',
    format_version: 1,
    account: { id: session.user.id, email: session.user.email ?? null },
    entries: entries ?? [],
    logs: logs ?? [],
    reflections: reflections ?? [],
  };

  const file = new File(Paths.document, `echolog-export-${localDateString()}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(payload, null, 2));

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error(t('settings.export.unavailable'));
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: t('settings.export.dialogTitle'),
    UTI: 'public.json',
  });
}
