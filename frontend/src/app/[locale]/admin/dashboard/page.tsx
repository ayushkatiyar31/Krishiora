import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { AdminAuthPage } from "@/features/admin/admin-access";
import adminEn from "../../../../../messages/admin/en.json";
import adminHi from "../../../../../messages/admin/hi.json";
import securityEn from "../../../../../messages/admin-login/en.json";
import securityHi from "../../../../../messages/admin-login/hi.json";

export async function generateMetadata() {
  const locale = await getLocale();
  return { title: { en: adminEn.title, hi: adminHi.title }[isLocale(locale) ? locale : "hi"] + " · Krishiora", robots: { index: false, follow: false } };
}
export default async function AdminPage() {
  const locale = await getLocale(); if (!isLocale(locale)) notFound();
  const admin = { en: adminEn, hi: adminHi }[locale], security = { en: securityEn, hi: securityHi }[locale];
  const origin = process.env.AUTH_API_ORIGIN ?? (process.env.NODE_ENV === "development" ? "http://localhost:4000" : "");
  const languageHref = `/${locale === "hi" ? "en" : "hi"}/admin/dashboard`;
  return <AdminAuthPage locale={locale} apiOrigin={origin} copy={{ ...admin, ...security }} mode="dashboard" languageHref={languageHref} />;
}
