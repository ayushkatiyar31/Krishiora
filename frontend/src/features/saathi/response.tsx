"use client";
import { memo, useState } from "react";
import Markdown from "react-markdown";
import { useTranslations } from "next-intl";
import { Copy, ExternalLink, Info, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
import type { Answer, Category, FarmContext } from "./types";
const body = "space-y-3 leading-relaxed [overflow-wrap:anywhere] [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1 [&_pre]:whitespace-pre-wrap [&_pre]:rounded-control [&_pre]:bg-muted [&_pre]:p-3 [&_code]:break-all [&_h3]:font-semibold [&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:pl-3";
export const SafeMarkdown = memo(function SafeMarkdown({ children }: { children: string }) {
  return <div className={body}><Markdown skipHtml allowedElements={["p", "strong", "em", "ul", "ol", "li", "blockquote", "pre", "code", "br", "h3", "hr"]} unwrapDisallowed>{children}</Markdown></div>;
});
export function publicSourceUrl(value: string) {
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined; } catch { return undefined; }
}
export function ContextDetails({ context, locale, now }: { context: FarmContext; locale: Locale; now: number }) {
  const t = useTranslations("saathi");
  const format = (value: string) => new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(value));
  if (Date.parse(context.expiresAt) <= now) return <p className="text-warning">{t("stale")}</p>;
  return <details className="rounded-control border border-border bg-background p-3">
    <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2">{t("freshness")}</summary>
    <p className="mt-3 text-sm">{t("selectedAt", { date: format(context.selectedAt) })} · {t("validUntil", { date: format(context.expiresAt) })}</p>
    <p className="my-3 text-sm text-muted-foreground">{t("uncertain")}</p>
    {!context.facts.length && <p>{t("noContext")}</p>}
    <ul className="grid gap-3">{context.facts.map((fact) => <li key={fact.id} className="border-t border-border pt-3 text-sm">
      <p className="font-semibold">[{fact.id}] {t.has(`category.${fact.category}`) ? t(`category.${fact.category as Category}`) : t("source")}</p>
      <p>{t("source")}: {fact.source === "Farmer-maintained record" ? t("recordSource") : fact.source === "Krishiora platform notice" ? t("platformSource") : fact.source}</p>
      <p>{t("asOf", { date: format(fact.asOf) })}</p><p>{t("validUntil", { date: format(fact.validUntil) })}</p>
    </li>)}</ul>
    {(context.gaps.length > 0 || context.truncated) && <p className="mt-3 text-warning">{t("missing")}</p>}
    <p className="mt-2 text-sm text-muted-foreground">{t("contextLimit")}</p>
    {context.scope.farmId && /^[a-f\d]{24}$/i.test(context.scope.farmId) && <a className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4" href={`/${locale}/farmer/farms/${context.scope.farmId}`}>{t("viewFarm")}</a>}
  </details>;
}
const labels = ["EDUCATIONAL", "CLARIFICATION", "ABSTAIN", "EXPERT_REQUIRED", "REFUSED", "GROUNDED", "INSUFFICIENT_KNOWLEDGE", "PERSONALIZED_RECORDS"] as const;
const knowledge = ["GROUNDED", "INSUFFICIENT_KNOWLEDGE", "NOT_CONFIGURED", "NOT_QUERIED"] as const;
export function Reply({ answer, locale, now }: { answer: Answer; locale: Locale; now: number }) {
  const t = useTranslations("saathi"), [copy, setCopy] = useState<"copied" | "copyFailed">();
  if (answer.context && Date.parse(answer.context.expiresAt) <= now) return <p role="status" className="flex items-start gap-2 text-warning"><Clock3 className="shrink-0" aria-hidden size={20} />{t("stale")}</p>;
  const status = labels.find((s) => s === answer.status) ?? "EDUCATIONAL";
  const k = knowledge.find((s) => s === answer.knowledge?.status);
  async function copyReply() {
    const citations = (answer.citations ?? []).map((c) => `${c.title} · ${c.publisher} · ${c.publishedAt ?? t("unknownDate")} · ${t("page", { page: c.page })}\n${publicSourceUrl(c.url) ?? ""}`);
    const snapshot = answer.context ? `${t("selectedAt", { date: answer.context.selectedAt })}\n${t("validUntil", { date: answer.context.expiresAt })}\n${t("uncertain")}` : "";
    try { await navigator.clipboard.writeText([answer.explanation, answer.disclaimer, snapshot, ...citations].filter(Boolean).join("\n\n")); setCopy("copied"); } catch { setCopy("copyFailed"); }
  }
  return <div className="grid min-w-0 gap-4" lang={answer.language}>
    <p lang={locale} className={`flex items-center gap-2 text-sm font-semibold ${status === "EXPERT_REQUIRED" || status === "REFUSED" ? "text-warning" : "text-primary"}`}><Info size={18} aria-hidden />{t(`labels.${status}`)}</p>
    <SafeMarkdown>{answer.explanation}</SafeMarkdown>
    {k && <p lang={locale} className="text-sm text-muted-foreground">{t(`knowledge.${k}`)}</p>}
    {answer.citations && answer.citations.length > 0 && <details lang={locale} className="rounded-control border border-border p-3">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2">{t("sources")}</summary>
      <p className="my-3 text-sm text-muted-foreground">{t("sourceNotice")}</p>
      <ol className="grid gap-4">{answer.citations.map((citation, i) => { const href = publicSourceUrl(citation.url); return <li className="grid gap-1 border-t border-border pt-3 text-sm" key={i}>
        {href ? <a href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4"><ExternalLink aria-hidden className="shrink-0" size={16} />{citation.title}</a> : <p>{citation.title} · {t("sourceUnavailable")}</p>}
        <p>{citation.publisher}</p><p>{citation.publishedAt ? t("published", { date: citation.publishedAt }) : t("unknownDate")} · {t("page", { page: citation.page })}</p>
        <blockquote lang={citation.language} className="border-l-2 border-border pl-3 leading-relaxed">{citation.quote}</blockquote>
      </li>; })}</ol>
    </details>}
    {answer.context && <div lang={locale}><ContextDetails context={answer.context} locale={locale} now={now} /></div>}
    <p className="border-t border-border pt-3 text-sm text-muted-foreground">{answer.disclaimer}</p>
    <div lang={locale}><Button variant="ghost" onClick={() => void copyReply()}><Copy size={17} aria-hidden />{t("copy")}</Button>{copy && <p role="status" className="text-sm">{t(copy)}</p>}</div>
  </div>;
}
