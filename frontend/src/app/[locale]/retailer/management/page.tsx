import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { RetailerShopManagement } from "@/features/dashboard/retailer-shop-management";
import { isLocale } from "@/i18n/locales";
import { notFound } from "next/navigation";

export async function generateMetadata() {
  const { auth, brand } = await getMessages();
  return {
    title: (auth.shopManagement ?? "Shop management") + " · " + brand.name,
    robots: { index: false, follow: false },
  };
}

export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const { auth, shops } = await getMessages();
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth, shops }}>
      <RetailerShopManagement locale={locale} language={locale === "hi" ? "हिन्दी" : "English"} />
    </NextIntlClientProvider>
  );
}
