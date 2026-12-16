import { getLocale, getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { RetailerOnboarding } from "@/features/onboarding/retailer-form";

export async function generateMetadata() {
  const { auth, brand } = await getMessages();
  return { title: auth.retailerTitle + " · " + brand.name };
}
export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  return <RetailerOnboarding locale={locale} />;
}
