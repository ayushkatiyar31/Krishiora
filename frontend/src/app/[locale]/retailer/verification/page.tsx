import { RetailerVerificationPage } from "@/features/dashboard/retailer-verification";
import type { Locale } from "@/i18n/locales";
import { getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";

export default async function Page({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const { auth } = await getMessages();
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth }}>
      <RetailerVerificationPage
        locale={locale}
        language={locale === "hi" ? "हिन्दी" : "English"}
      />
    </NextIntlClientProvider>
  );
}
