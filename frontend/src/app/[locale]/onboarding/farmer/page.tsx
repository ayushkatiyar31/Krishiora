import { getLocale, getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { FarmerOnboarding } from "@/features/onboarding/farmer-form";

export async function generateMetadata() {
  const { auth, brand } = await getMessages();
  return { title: auth.farmerTitle + " · " + brand.name };
}
export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  return <FarmerOnboarding locale={locale} />;
}
