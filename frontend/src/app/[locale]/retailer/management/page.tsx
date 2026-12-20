import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { RetailerShopManagement } from "@/features/dashboard/retailer-shop-management";
import { isLocale } from "@/i18n/locales";
import { notFound } from "next/navigation";

export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const { auth } = await getMessages();
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth }}>
      <RetailerShopManagement locale={locale} language={locale === "hi" ? "हिन्दी" : "English"} />
    </NextIntlClientProvider>
  );
}
