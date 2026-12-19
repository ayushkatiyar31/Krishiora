import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/locales";
import { RetailerVerifications } from "@/features/admin/retailer-verifications";

export default async function Page({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const origin = process.env.AUTH_API_ORIGIN ?? (process.env.NODE_ENV === "development" ? "http://localhost:4000" : "");
  return <RetailerVerifications locale={locale} apiOrigin={origin} languageHref={`/${locale === "hi" ? "en" : "hi"}/admin/retailer-verifications`} />;
}
