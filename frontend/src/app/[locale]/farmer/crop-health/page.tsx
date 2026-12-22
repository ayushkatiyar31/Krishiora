import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { messages } from "@/config/messages";
import { FarmerCropHealth } from "@/features/crop-health/page";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) { const { locale } = await params; if (!isLocale(locale)) notFound(); return { title: messages[locale].cropHealth.title, robots: { index: false, follow: false } }; }
export default async function CropHealthPage({ params }: { params: Promise<{ locale: string }> }) { const { locale } = await params; if (!isLocale(locale)) notFound(); return <NextIntlClientProvider locale={locale} messages={{ auth: messages[locale].auth, cropHealth: messages[locale].cropHealth }}><FarmerCropHealth locale={locale} /></NextIntlClientProvider>; }
