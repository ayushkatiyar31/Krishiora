import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { RetailerDashboard } from "@/features/dashboard/retailer-dashboard";

export async function generateMetadata() {
  const { auth, brand } = await getMessages();
  return {
    title: auth.shopDashboard + " · " + brand.name,
    robots: { index: false, follow: false },
  };
}
export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const { auth, ui, landing } = await getMessages();
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth }}>
      <RetailerDashboard
        locale={locale}
        language={ui.language}

        upcoming={landing.upcoming}
      />
    </NextIntlClientProvider>
  );
}
