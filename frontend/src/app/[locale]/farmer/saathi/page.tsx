import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { messages } from "@/config/messages";
import { FarmerSaathi } from "@/features/saathi/chat";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return { title: messages[locale].saathi.title, robots: { index: false, follow: false } };
}
export default async function SaathiPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <NextIntlClientProvider locale={locale} messages={{ auth: messages[locale].auth, saathi: messages[locale].saathi }}><FarmerSaathi locale={locale} /></NextIntlClientProvider>;
}
