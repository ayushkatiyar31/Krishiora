import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { paths, type PublicPage } from "./routes";
import { getMessages, getTranslations } from "next-intl/server";
import {
  defaultLocale,
  locales,
  isLocale,
  regionalLocales,
} from "@/i18n/locales";
import { localizedPath } from "@/i18n/navigation";

export async function publicMetadata(page: PublicPage): Promise<Metadata> {
  const locale = await getLocale();
  if (!isLocale(locale)) return {};
  const path = paths[page];
  const t = await getTranslations();
  const { landing, brand } = await getMessages();
  const title =
    page === "top" ? t("seo.title") : landing[page] + " \u00b7 " + brand.name;
  const description =
    page === "farmers"
      ? landing.farmerIntro
      : page === "retailers"
        ? landing.retailerIntro
        : page === "services"
          ? landing.serviceSeo
          : landing.description;
  const origin =
    process.env.SITE_ORIGIN ||
    (process.env.NODE_ENV === "development"
      ? "http://localhost:3000"
      : undefined);
  if (
    origin &&
    (!/^https?:\/\//.test(origin) || new URL(origin).origin !== origin)
  ) {
    throw new Error(
      "SITE_ORIGIN must be an HTTP(S) origin without a trailing slash.",
    );
  }
  const canonical = origin && origin + localizedPath(locale, path);
  const ogLocale = (code: typeof locale) =>
    regionalLocales[code].replace("-", "_");
  return {
    title,
    description,
    alternates: origin
      ? {
          canonical,
          languages: {
            ...Object.fromEntries(
              locales.map((code) => [code, origin + localizedPath(code, path)]),
            ),
            "x-default": origin + localizedPath(defaultLocale, path),
          },
        }
      : undefined,
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      locale: ogLocale(locale),
      alternateLocale: locales.filter((code) => code !== locale).map(ogLocale),
    },
  };
}

export async function publicContent() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  return { locale, content: (await getMessages()).landing };
}
