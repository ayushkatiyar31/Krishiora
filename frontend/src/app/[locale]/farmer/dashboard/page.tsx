import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { FarmerDashboard } from "@/features/dashboard/farmer-dashboard";

export async function generateMetadata() {
  const { auth, brand } = await getMessages();
  return {
    title: auth.dashboard + " · " + brand.name,
    robots: { index: false, follow: false },
  };
}
export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const { auth, ui, landing, farms, activities, weather, mandi, alerts, saathi } = await getMessages();
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth, farms, activities, weather, mandi, alerts, saathi: { title: saathi.title, intro: saathi.intro } }}>
      <FarmerDashboard
        locale={locale}
        language={ui.language}
        modules={landing.modules}
        upcoming={landing.upcoming}
      />
    </NextIntlClientProvider>
  );
}
