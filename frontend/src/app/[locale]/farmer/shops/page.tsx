import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { messages } from "@/config/messages";
import { locales, type Locale } from "@/i18n/locales";
import { FarmerShops } from "@/features/shops/farmer-shops";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!locales.includes(locale as Locale)) notFound();
  return { title: messages[locale as Locale].shops.title, robots: { index: false, follow: false } };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!locales.includes(locale as Locale)) notFound();
  const language = locale as Locale;
  return <NextIntlClientProvider locale={language} messages={{ auth: messages[language].auth, shops: messages[language].shops }}><FarmerShops locale={language} /></NextIntlClientProvider>;
}
