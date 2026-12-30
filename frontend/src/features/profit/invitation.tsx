import Link from "next/link";
import { Wallet } from "lucide-react";
import { messages } from "@/config/messages";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
export function ProfitInvitation({ locale }: {
    locale: Locale;
}) { const t = messages[locale].profit; return <section className="grid min-w-0 gap-4 rounded-panel border border-border bg-card p-5 shadow-panel sm:p-6 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center"><Wallet size={32} aria-hidden className="text-primary"/><div><h2 className="card-title">{t.title}</h2><p className="mt-2 max-w-3xl">{t.intro}</p></div><Link prefetch={false} className={buttonVariants()} href={`/${locale}/farmer/profit`}>{t.open}</Link></section>; }
