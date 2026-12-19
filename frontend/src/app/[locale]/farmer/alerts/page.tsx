import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { FarmerAlerts } from "@/features/alerts/farmer-alerts";

export async function generateMetadata() {
  const { alerts, brand } = await getMessages();
  return { title: alerts.title + " · " + brand.name, robots: { index: false, follow: false } };
}
export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const { auth, alerts } = await getMessages();
  return <NextIntlClientProvider locale={locale} messages={{ auth, alerts }}><FarmerAlerts locale={locale} /></NextIntlClientProvider>;
}
