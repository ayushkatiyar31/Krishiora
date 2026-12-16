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
import { Homepage } from "@/features/home/homepage";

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
          ? landing.status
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

export async function PublicView({
  page,
  topic,
}: {
  page: PublicPage;
  topic?: string | string[];
}) {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const initialTopic =
    topic === "plan" ||
    topic === "care" ||
    topic === "trade" ||
    topic === "manage"
      ? topic
      : "all";
  return (
    <Homepage
      locale={locale}
      page={page}
      content={(await getMessages()).landing}
      initialTopic={initialTopic}
    />
  );
}
