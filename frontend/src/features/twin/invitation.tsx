import Link from "next/link";
import { Sprout, ArrowRight } from "lucide-react";
import { messages } from "@/config/messages";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
export function TwinInvitation({ locale }: { locale: Locale }) {
  const t = messages[locale].twin;
  return <section className="grid min-w-0 gap-4 rounded-panel border border-border bg-card p-5 shadow-panel sm:p-6 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center"><Sprout aria-hidden className="text-primary" size={32} /><div><h2 className="card-title">{t.title}</h2><p className="mt-2">{t.invitation}</p><p className="mt-2 text-sm text-muted-foreground">{t.availability}</p></div><Link prefetch={false} href={`/${locale}/farmer/twin`} className={buttonVariants({ className: "w-full md:w-auto" })}>{t.open}<ArrowRight aria-hidden size={18} /></Link></section>;
}
