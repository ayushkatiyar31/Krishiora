import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { TwinPage } from "@/features/twin/page";
export async function generateMetadata() { const { twin } = await getMessages(); return { title: twin.title, robots: { index: false, follow: false } }; }
export default async function Page() {
  const locale = await getLocale(); if (!isLocale(locale)) notFound();
  const { twin, auth } = await getMessages();
  return <NextIntlClientProvider locale={locale} messages={{ twin, auth }}><TwinPage locale={locale} /></NextIntlClientProvider>;
}
