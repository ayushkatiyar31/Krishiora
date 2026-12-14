export const locales = ["hi", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "hi";
export const localeHeader = "x-krishiora-locale";
export const preferenceCookie = "krishiora_locale";

export const regionalLocales = {
  hi: "hi-IN",
  en: "en-IN",
} satisfies Record<Locale, string>;

export function isLocale(value: unknown): value is Locale {
  return locales.some((locale) => locale === value);
}
