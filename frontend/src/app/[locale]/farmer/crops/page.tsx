import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { Crops } from "@/features/farms/crops";
export async function generateMetadata() {
  const { farms } = await getMessages();
  return { title: farms.cropsTitle, robots: { index: false, follow: false } };
}
export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const { auth, farms } = await getMessages();
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth, farms }}>
      <Crops locale={locale} />
    </NextIntlClientProvider>
  );
}
