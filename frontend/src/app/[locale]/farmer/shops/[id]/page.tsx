import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { messages } from "@/config/messages";
import { locales, type Locale } from "@/i18n/locales";
import { ShopDetails } from "@/features/shops/shop-details";
export const metadata = { title: "Krishiora", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  if (!locales.includes(locale as Locale) || !/^[a-f0-9]{24}$/i.test(id)) notFound();
  const language = locale as Locale;
  return <NextIntlClientProvider locale={language} messages={{ auth: messages[language].auth, shops: messages[language].shops }}><ShopDetails locale={language} id={id} /></NextIntlClientProvider>;
}
