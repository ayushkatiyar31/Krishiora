import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { Activities } from "@/features/farms/activities";
export async function generateMetadata() {
  const { activities } = await getMessages();
  return { title: activities.title, robots: { index: false, follow: false } };
}
export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const { auth, farms, activities } = await getMessages();
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={{ auth, farms, activities }}
    >
      <Activities locale={locale} />
    </NextIntlClientProvider>
  );
}
