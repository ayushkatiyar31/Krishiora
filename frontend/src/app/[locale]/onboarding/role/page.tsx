import { getLocale, getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { RolePicker } from "@/features/onboarding/role-picker";

export async function generateMetadata() {
  const { auth, brand } = await getMessages();
  return { title: auth.chooseRole + " · " + brand.name };
}
export default async function Page() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  return <RolePicker locale={locale} />;
}
