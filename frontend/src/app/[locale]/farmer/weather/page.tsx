import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { FarmerWeather } from "@/features/farms/weather";
import { locales } from "@/i18n/locales";
import { messages } from "@/config/messages";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!locales.includes(locale as (typeof locales)[number])) notFound();
  const language = locale as (typeof locales)[number];
  return { title: messages[language].weather.title, robots: { index: false, follow: false } };
}

export default async function WeatherPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!locales.includes(locale as (typeof locales)[number])) notFound();
  const language = locale as (typeof locales)[number];
  return <NextIntlClientProvider locale={language} messages={{ weather: messages[language].weather, farms: messages[language].farms, auth: messages[language].auth }}><FarmerWeather locale={language} /></NextIntlClientProvider>;
}
