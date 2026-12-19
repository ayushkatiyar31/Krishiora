import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { AdminAuthPage } from "@/features/admin/admin-access";
import en from "../../../../../messages/admin-login/en.json";
import hi from "../../../../../messages/admin-login/hi.json";

export async function generateMetadata() {
  const locale = await getLocale();
  return { title: { en: en.title, hi: hi.title }[isLocale(locale) ? locale : "hi"] + " · Krishiora", robots: { index: false, follow: false } };
}
export default async function Page() {
  const locale = await getLocale(); if (!isLocale(locale)) notFound();
  const copy = { en, hi }[locale];
  const origin = process.env.AUTH_API_ORIGIN ?? (process.env.NODE_ENV === "development" ? "http://localhost:4000" : "");
  return <AdminAuthPage locale={locale} apiOrigin={origin} copy={copy} mode="login" languageHref={`/${locale}/admin/login`} />;
}
