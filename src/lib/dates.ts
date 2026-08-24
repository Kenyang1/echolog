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

/** YYYY-MM-DD of an instant in a specific IANA zone (audit W22): an outbox
 *  item recorded in Tokyo and drained in LA still files under its Tokyo day.
 *  Falls back to the device zone if the stored zone is unknown — a slightly
 *  wrong day beats a lost save. */
export function localDateStringInZone(epochMs: number, timeZone: string): string {
  try {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(epochMs));
  } catch {
    return localDateString(new Date(epochMs));
  }
}

/** The previous calendar day of a YYYY-MM-DD string, DST-safe: anchored at
 *  noon so a spring-forward clock shift can't skip or repeat a day
 *  (SPEC.md edge cases 13/14; centralized per audit W28). */
export function shiftBackOneDay(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return localDateString(d);
}

/** Edge case 13: entries captured between midnight and 4am may belong to
 *  yesterday — the Review screen offers a "log this for yesterday?" toggle.
 *  Resolved in the CAPTURE zone when one is stored (audit W22 residual):
 *  1am in Tokyo is late-night even when reviewed after landing in LA. */
export function isLateNight(epochMs: number, timeZone?: string): boolean {
  if (timeZone) {
    try {
      const hour = Number(
        new Intl.DateTimeFormat('en-US', {
          timeZone,
          hour: 'numeric',
          hourCycle: 'h23',
        }).format(new Date(epochMs))
      );
      if (Number.isFinite(hour)) return hour < 4;
    } catch {
      // unknown zone — fall through to the device clock
    }
  }
  return new Date(epochMs).getHours() < 4;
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
