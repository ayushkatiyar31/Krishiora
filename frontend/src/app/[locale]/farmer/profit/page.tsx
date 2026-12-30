import {NextIntlClientProvider} from "next-intl";
import {notFound} from "next/navigation";
import {messages} from "@/config/messages";
import {locales,type Locale} from "@/i18n/locales";
import {ProfitPage} from "@/features/profit/page";
export async function generateMetadata({params}:{params:Promise<{locale:string}>}){const {locale}=await params;if(!locales.includes(locale as Locale))notFound();return {title:messages[locale as Locale].profit.title,robots:{index:false,follow:false}};}
export default async function Page({params}:{params:Promise<{locale:string}>}){const {locale}=await params;if(!locales.includes(locale as Locale))notFound();const l=locale as Locale;return <NextIntlClientProvider locale={l} messages={{auth:messages[l].auth,farms:messages[l].farms}}><ProfitPage locale={l}/></NextIntlClientProvider>;}
