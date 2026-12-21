"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, MessagesSquare, ShieldCheck } from "lucide-react";
import { useSession } from "@/features/auth/session";
import { saathiApi } from "@/services/saathi";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";

export function SaathiDiscoveryCard({ locale }: { locale: Locale }) {
  const t = useTranslations("saathi"), { store } = useSession();
  const [status, setStatus] = useState<"checking" | "ready" | "records" | "disabled" | "error">("checking");
  useEffect(() => {
    let active = true;
    void saathiApi(store.saathi).capabilities().then((caps) => {
      if (active) setStatus(caps.available ? "ready" : caps.personalization.available ? "records" : "disabled");
    }).catch(() => { if (active) setStatus("error"); });
    return () => { active = false; };
  }, [store]);
  return <section aria-labelledby="saathi-discovery-title" className="group relative min-w-0 overflow-hidden rounded-panel border border-border bg-card shadow-panel">
    <div className="absolute inset-y-0 left-0 w-1 bg-primary" aria-hidden />
    <div className="grid gap-5 p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-control bg-secondary text-primary"><MessagesSquare size={26} aria-hidden /></span>
        <div className="min-w-0"><p className="mb-1 text-sm font-semibold text-primary">{t("discovery.eyebrow")}</p><h2 id="saathi-discovery-title" className="card-title">{t("title")}</h2><p className="mt-2 max-w-2xl text-muted-foreground">{t("intro")}</p><p role="status" className="mt-3 text-sm font-medium">{t(`discovery.${status}`)}</p></div>
      </div>
      <a href={`/${locale}/farmer/saathi`} className={buttonVariants({ className: "w-full gap-2 sm:w-auto" })}>{t("discovery.open")}<ArrowRight size={18} aria-hidden className="motion-safe:transition-transform group-hover:translate-x-0.5" /></a>
    </div>
    <p className="flex items-start gap-2 border-t border-border bg-secondary px-5 py-3 text-sm leading-relaxed sm:px-6"><ShieldCheck aria-hidden size={18} className="mt-0.5 shrink-0 text-primary" />{t("discovery.safety")}</p>
  </section>;
}
