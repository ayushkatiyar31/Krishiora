import en from "../../messages/en.json";
import hi from "../../messages/hi.json";

import hindiLanding from "../../messages/home/hi.json";
import englishLanding from "../../messages/home/en.json";
import type { Locale } from "@/i18n/locales";

export const messages = {
  hi: { ...hi, landing: hindiLanding },
  en: { ...en, landing: englishLanding },
} satisfies Record<Locale, typeof hi & { landing: typeof hindiLanding }>;

export const languageLabels = {
  hi: hindiLanding.language,
  en: englishLanding.language,
} satisfies Record<Locale, string>;
