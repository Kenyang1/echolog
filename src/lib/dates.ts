import { languageTag, t } from '@/locales/i18n';

export function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  } catch {
    return 'UTC';
  }
}

/** YYYY-MM-DD in the device's local timezone (never UTC — see SPEC.md edge case 13). */
export function localDateString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** e.g. "Saturday, July 26" */
export function friendlyDate(d: Date = new Date()): string {
  return d.toLocaleDateString(languageTag, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

/** e.g. "SUNDAY · JULY 26" — for the letterspaced eyebrow label. */
export function eyebrowDate(d: Date = new Date()): string {
  const weekday = d.toLocaleDateString(languageTag, { weekday: 'long' });
  const month = d.toLocaleDateString(languageTag, { month: 'long' });
  return t('formats.sectionDate', { weekday, month, day: d.getDate() }).toUpperCase();
}
