import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";

export default async function LocaleLayout({
  params,
  children,
}: LayoutProps<"/[locale]">) {
  if (!isLocale((await params).locale)) notFound();
  return children;
}
