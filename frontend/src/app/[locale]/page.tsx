import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMessages, getTranslations } from "next-intl/server";
import {
  defaultLocale,
  locales,
  isLocale,
  regionalLocales,
} from "@/i18n/locales";
import { localizedPath } from "@/i18n/navigation";
import { Homepage } from "@/features/home/homepage";

type Props = PageProps<"/[locale]">;
async function getLocale({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return locale;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations();
  const title = t("seo.title");
  const description = t("landing.description");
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
  const canonical = origin && origin + localizedPath(locale);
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
              locales.map((code) => [code, origin + localizedPath(code)]),
            ),
            "x-default": origin + localizedPath(defaultLocale),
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

export default async function HomePage(props: Props) {
  const { topic } = await props.searchParams;
  const initialTopic =
    topic === "plan" ||
    topic === "care" ||
    topic === "trade" ||
    topic === "manage"
      ? topic
      : "all";
  return (
    <Homepage
      locale={await getLocale(props)}
      content={(await getMessages()).landing}
      initialTopic={initialTopic}
    />
  );
}
