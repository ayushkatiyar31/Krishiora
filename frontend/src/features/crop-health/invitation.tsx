import Link from "next/link";
import { Leaf, ArrowRight } from "lucide-react";
import { messages } from "@/config/messages";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
export function CropHealthInvitation({ locale }: { locale: Locale }) { const t = messages[locale].cropHealth; return <section className="group grid min-w-0 gap-4 rounded-panel border border-border bg-card p-5 shadow-panel sm:p-6 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center"><span className="flex size-12 items-center justify-center rounded-control bg-secondary text-primary"><Leaf aria-hidden size={26} /></span><div><h2 className="card-title">{t.title}</h2><p className="mt-2 text-muted-foreground">{t.invitation}</p><p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t.availability}</p></div><Link prefetch={false} href={`/${locale}/farmer/crop-health`} className={buttonVariants({ className: "w-full gap-2 md:w-auto" })}>{t.open}<ArrowRight aria-hidden size={18} /></Link></section>; }
