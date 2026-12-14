import { headers } from "next/headers";
import type {} from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { messages } from "@/config/messages";
import { defaultLocale, isLocale, localeHeader } from "./locales";
import { indiaTimeZone } from "./format";

declare module "next-intl" {
  interface AppConfig {
    Messages: typeof messages.hi;
  }
}

export default getRequestConfig(async ({ locale: override }) => {
  const requested = override ?? (await headers()).get(localeHeader);
  const locale = isLocale(requested) ? requested : defaultLocale;
  return { locale, messages: messages[locale], timeZone: indiaTimeZone };
});
