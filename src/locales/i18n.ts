import en from '@/locales/en.json';

type LeafPaths<T> = {
  [Key in keyof T & string]: T[Key] extends string
    ? Key
    : T[Key] extends Record<string, unknown>
      ? `${Key}.${LeafPaths<T[Key]>}`
      : never;
}[keyof T & string];

export type TranslationKey = LeafPaths<typeof en>;
export type TranslationValues = Record<string, string | number>;

export const languageTag = en.meta.languageTag;

export function t(key: TranslationKey, values: TranslationValues = {}): string {
  const value = key
    .split('.')
    .reduce<unknown>((node, segment) => {
      if (typeof node !== 'object' || node === null || !(segment in node)) return undefined;
      return (node as Record<string, unknown>)[segment];
    }, en);

  if (typeof value !== 'string') {
    if (__DEV__) console.warn(`[i18n] Missing English translation: ${key}`);
    return key;
  }

  return value.replace(/\{\{(\w+)\}\}/g, (match, name: string) => {
    const replacement = values[name];
    return replacement === undefined ? match : String(replacement);
  });
}
