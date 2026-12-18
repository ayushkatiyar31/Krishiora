import en from "../../messages/en.json";
import farmsEn from "../../messages/farms/en.json";
import farmsHi from "../../messages/farms/hi.json";
import activitiesEn from "../../messages/activities/en.json";
import activitiesHi from "../../messages/activities/hi.json";
import authEn from "../../messages/auth/en.json";
import authHi from "../../messages/auth/hi.json";
import hi from "../../messages/hi.json";

import hindiLanding from "../../messages/home/hi.json";
import englishLanding from "../../messages/home/en.json";
import type { Locale } from "@/i18n/locales";

export const messages = {
  hi: { ...hi, landing: hindiLanding, auth: authHi, farms: farmsHi, activities: activitiesHi },
  en: { ...en, landing: englishLanding, auth: authEn, farms: farmsEn, activities: activitiesEn },
} satisfies Record<
  Locale,
  typeof hi & {
    landing: typeof hindiLanding;
    auth: typeof authHi;
    farms: typeof farmsHi;
    activities: typeof activitiesHi;
  }
>;

export const languageLabels = {
  hi: hindiLanding.language,
  en: englishLanding.language,
} satisfies Record<Locale, string>;
