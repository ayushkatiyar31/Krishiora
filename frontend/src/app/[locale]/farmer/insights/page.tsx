import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { FarmInsights } from "@/features/farms/insights";
export async function generateMetadata() { const { insights } = await getMessages(); return { title: insights.title, robots: { index: false, follow: false } }; }
export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const { insights, farms, auth } = await getMessages();
  return <NextIntlClientProvider locale={locale} messages={{ insights, farms, auth }}><FarmInsights locale={locale} /></NextIntlClientProvider>;
}
