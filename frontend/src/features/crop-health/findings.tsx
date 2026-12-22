"use client";
import { useTranslations } from "next-intl";
import type { Locale } from "@/i18n/locales";
import type { Assessment, Guidance } from "./types";
import { publicSourceUrl } from "@/features/saathi/response";
export const panel = "min-w-0 rounded-panel border border-border bg-card p-4 sm:p-6";
export function Findings({ assessment, guidance, now, locale }: { assessment: Assessment; guidance?: Guidance; now: number; locale: Locale }) {
  const t = useTranslations("cropHealth"), r = assessment.result;
  const date = (v: string) => new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(v));
  const fresh = r && Date.parse(assessment.expiresAt) > now && (!r.context.snapshot || Date.parse(r.context.snapshot.expiresAt) > now);
  if (!fresh) return <p role="status" className={panel}>{t("stale")}</p>;
  return <section className={panel} aria-label={t("result")} lang={assessment.language}>
    <h2 className="section-title">{t("result")}</h2><p className="mt-2 font-semibold text-primary">{r.findingLabel}</p><p className="mt-2 font-semibold text-warning">{t("uncertainty")}</p><p className="mt-2 text-sm leading-relaxed">{r.disclaimer}</p>
    <div className="mt-5 grid gap-4 md:grid-cols-2">{r.images.map((i) => <section key={i.imageIndex} className="rounded-control border border-border p-4"><h3 className="font-semibold">{t("preview", { number: i.imageIndex + 1 })}</h3><p className="mt-2 text-sm">{t("quality")}: {i.imageQualityLabel}</p><ul className="mt-2 list-disc space-y-2 pl-5">{i.observations.map((o) => <li key={o.code}>{o.text}</li>)}</ul></section>)}</div>
    <h3 className="mt-5 font-semibold">{t("causes")}</h3><ul className="mt-2 list-disc space-y-2 pl-5">{r.possibleCauses.map((c) => <li key={c.code}>{c.text}</li>)}</ul>
    <h3 className="mt-5 font-semibold">{t("questions")}</h3><ul className="mt-2 list-disc space-y-2 pl-5">{r.followUpQuestions.map((q) => <li key={q.code}>{q.text}</li>)}</ul>
    {r.context.snapshot && <details className="mt-5 rounded-control border border-border p-3"><summary className="min-h-11 cursor-pointer content-center font-semibold focus-visible:outline-2">{t("freshness")}</summary><ul className="mt-3 space-y-3">{r.context.snapshot.facts.map((f) => <li key={f.id}><p>{f.text}</p><p className="mt-1 text-sm text-muted-foreground">{f.source} · {date(f.asOf)}</p></li>)}</ul>{r.context.snapshot.gaps.length > 0 && <p className="mt-3">{t("contextGap")}</p>}</details>}
    {guidance && (!guidance.contextExpiresAt || Date.parse(guidance.contextExpiresAt) > now) && <section aria-label={t("guidance")} className="mt-6 border-t border-border pt-5"><h3 className="card-title">{t("guidance")}</h3><p className="mt-2 text-sm">{guidance.disclaimer}</p><p className="mt-2 font-medium">{guidance.expertNotice}</p>{guidance.sections.map((s) => <section className="mt-4" key={s.code}><h4 className="font-semibold">{s.title}</h4>{s.items.length ? s.items.map((item, i) => { const c = item.citation, url = publicSourceUrl(c.url); return <div key={i} className="mt-2 border-l-2 border-primary pl-3"><blockquote className="leading-relaxed">{item.text}</blockquote><p className="mt-2 text-sm">{c.publisher} · {c.publishedAt ? t("published", { date: date(c.publishedAt) }) : t("unknownDate")} · {t("page", { number: c.page })}</p>{url && <a className="site-link mt-2 inline-flex min-h-11 items-center font-semibold" href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{c.title}</a>}</div>; }) : <p className="mt-2 text-sm text-muted-foreground">{s.missingKnowledge ?? t("noGuidance")}</p>}</section>)}</section>}
  </section>;
}
