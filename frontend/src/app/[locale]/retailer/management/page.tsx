import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { RetailerShopManagement } from "@/features/dashboard/retailer-shop-management";
import type { Locale } from "@/i18n/locales";

export default async function Page({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const { auth } = await getMessages();
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth }}>
      <RetailerShopManagement locale={locale} language={locale === "hi" ? "हिन्दी" : "English"} />
    </NextIntlClientProvider>
  );
}
