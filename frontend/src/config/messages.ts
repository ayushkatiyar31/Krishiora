import en from "../../messages/en.json";
import authEn from "../../messages/auth/en.json";
import authHi from "../../messages/auth/hi.json";
import hi from "../../messages/hi.json";

import hindiLanding from "../../messages/home/hi.json";
import englishLanding from "../../messages/home/en.json";
import type { Locale } from "@/i18n/locales";

export const messages = {
  hi: { ...hi, landing: hindiLanding, auth: authHi },
  en: { ...en, landing: englishLanding, auth: authEn },
} satisfies Record<
  Locale,
  typeof hi & { landing: typeof hindiLanding; auth: typeof authHi }
>;

export const languageLabels = {
  hi: hindiLanding.language,
  en: englishLanding.language,
} satisfies Record<Locale, string>;
