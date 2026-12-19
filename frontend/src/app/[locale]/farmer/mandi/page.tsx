import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { messages } from "@/config/messages";
import { locales, type Locale } from "@/i18n/locales";
import { FarmerMandi } from "@/features/markets/mandi";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!locales.includes(locale as Locale)) notFound();
  const language = locale as Locale;
  return { title: messages[language].mandi.title, robots: { index: false, follow: false } };
}
export default async function MandiPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!locales.includes(locale as Locale)) notFound();
  const language = locale as Locale;
  return <NextIntlClientProvider locale={language} messages={{ auth: messages[language].auth, mandi: messages[language].mandi }}><FarmerMandi locale={language} /></NextIntlClientProvider>;
}
