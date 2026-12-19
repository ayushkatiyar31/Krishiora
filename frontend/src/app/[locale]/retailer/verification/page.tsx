import { RetailerVerificationPage } from "@/features/dashboard/retailer-verification";
import type { Locale } from "@/i18n/locales";

export default async function Page({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  return (
    <RetailerVerificationPage
      locale={locale}
      language={locale === "hi" ? "हिन्दी" : "English"}
    />
  );
}
