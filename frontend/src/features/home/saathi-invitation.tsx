import Link from "next/link";
import { ArrowRight, MessagesSquare } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
import type { HomeContent } from "./content";

export function SaathiInvitation({ locale, copy }: { locale: Locale; copy: HomeContent["saathiDiscovery"] }) {
  return <div className="group grid gap-4 rounded-panel border border-border bg-card p-5 shadow-panel sm:p-6 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center">
    <span className="flex size-12 items-center justify-center rounded-control bg-secondary text-primary"><MessagesSquare size={26} aria-hidden /></span>
    <div><p className="text-sm font-semibold text-primary">{copy.label}</p><h2 className="card-title mt-1">{copy.title}</h2><p className="mt-2 max-w-2xl text-muted-foreground">{copy.description}</p><p className="mt-2 text-sm text-muted-foreground">{copy.status}</p></div>
    <Link prefetch={false} href={`/${locale}/farmer/saathi`} className={buttonVariants({ className: "w-full gap-2 md:w-auto" })}>{copy.open}<ArrowRight size={18} aria-hidden className="motion-safe:transition-transform group-hover:translate-x-0.5" /></Link>
  </div>;
}
