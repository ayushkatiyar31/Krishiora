import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { messages } from "@/config/messages";
import { locales, type Locale } from "@/i18n/locales";
import { DemandPage } from "@/features/demand/page";
export async function generateMetadata({params}:{params:Promise<{locale:string}>}) {const {locale}=await params;if(!locales.includes(locale as Locale))notFound();return {title:messages[locale as Locale].demand.title,robots:{index:false,follow:false}};}
export default async function Page({params}:{params:Promise<{locale:string}>}) {const {locale}=await params;if(!locales.includes(locale as Locale))notFound();const l=locale as Locale;return <NextIntlClientProvider locale={l} messages={{auth:messages[l].auth}}><DemandPage locale={l}/></NextIntlClientProvider>;}
