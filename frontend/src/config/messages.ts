import profitEn from "../../messages/profit/en.json";
import profitHi from "../../messages/profit/hi.json";
import demandEn from "../../messages/demand/en.json";
import demandHi from "../../messages/demand/hi.json";
import en from "../../messages/en.json";
import twinEn from "../../messages/twin/en.json";
import twinHi from "../../messages/twin/hi.json";
import farmsEn from "../../messages/farms/en.json";
import farmsHi from "../../messages/farms/hi.json";
import activitiesEn from "../../messages/activities/en.json";
import activitiesHi from "../../messages/activities/hi.json";
import insightsEn from "../../messages/insights/en.json";
import insightsHi from "../../messages/insights/hi.json";
import weatherEn from "../../messages/weather/en.json";
import weatherHi from "../../messages/weather/hi.json";
import mandiEn from "../../messages/mandi/en.json";
import mandiHi from "../../messages/mandi/hi.json";
import alertsEn from "../../messages/alerts/en.json";
import alertsHi from "../../messages/alerts/hi.json";
import shopsEn from "../../messages/shops/en.json";
import shopsHi from "../../messages/shops/hi.json";
import saathiEn from "../../messages/saathi/en.json";
import saathiHi from "../../messages/saathi/hi.json";
import cropHealthEn from "../../messages/crop-health/en.json";
import cropHealthHi from "../../messages/crop-health/hi.json";
import authEn from "../../messages/auth/en.json";
import authHi from "../../messages/auth/hi.json";
import hi from "../../messages/hi.json";

import hindiLanding from "../../messages/home/hi.json";
import englishLanding from "../../messages/home/en.json";
import type { Locale } from "@/i18n/locales";

export const messages = {
  hi: { ...hi, profit: profitHi, demand: demandHi, twin: twinHi, landing: hindiLanding, auth: authHi, farms: farmsHi, activities: activitiesHi, insights: insightsHi, weather: weatherHi, mandi: mandiHi, alerts: alertsHi, shops: shopsHi, saathi: saathiHi, cropHealth: cropHealthHi },
  en: { ...en, profit: profitEn, demand: demandEn, twin: twinEn, landing: englishLanding, auth: authEn, farms: farmsEn, activities: activitiesEn, insights: insightsEn, weather: weatherEn, mandi: mandiEn, alerts: alertsEn, shops: shopsEn, saathi: saathiEn, cropHealth: cropHealthEn },
} satisfies Record<
  Locale,
  typeof hi & {
    landing: typeof hindiLanding;
    profit: typeof profitHi;
    demand: typeof demandHi;
    twin: typeof twinHi;
    auth: typeof authHi;
    farms: typeof farmsHi;
    activities: typeof activitiesHi;
    insights: typeof insightsHi;
    weather: typeof weatherHi;
    mandi: typeof mandiHi;
    alerts: typeof alertsHi;
    shops: typeof shopsHi;
    saathi: typeof saathiHi;
    cropHealth: typeof cropHealthHi;
  }
>;

export const languageLabels = {
  hi: hindiLanding.language,
  en: englishLanding.language,
} satisfies Record<Locale, string>;
