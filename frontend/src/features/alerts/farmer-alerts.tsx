"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CloudSun, Store, CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSession } from "@/features/auth/session";
import { RequireAccess } from "@/features/auth/access";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { EmptyState, ErrorState, Skeleton, Badge } from "@/components/ui/display";
import { Select } from "@/components/ui/forms";
import type { Locale } from "@/i18n/locales";

type Alert = { id: string; farmId: string; category: "WEATHER" | "MARKET"; severity: "INFO" | "WARNING" | "URGENT"; ruleCode: string; data: Record<string, string | number | string[]>; source: string; noticeType: "PLATFORM_NOTICE"; expiresAt: string; readAt: string | null; createdAt: string };
type Result = { items: Alert[]; unreadCount: number };
const route = (locale: Locale) => `/${locale}/farmer/`;

export function FarmerAlerts({ locale }: { locale: Locale }) {
  const t = useTranslations("alerts");
  return <RequireAccess locale={locale} permission="farms:manage:self">{(user) => user.scope === "regular" ? <AlertsView locale={locale} /> : <main className="panel"><h1 className="section-title">{t("title")}</h1></main>}</RequireAccess>;
}

function AlertsView({ locale }: { locale: Locale }) {
  const t = useTranslations("alerts");
  const { store } = useSession();
  const [result, setResult] = useState<Result>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState("");
  const [severity, setSeverity] = useState("");
  const [unread, setUnread] = useState(false);
  const [revision, setRevision] = useState(0);
  const load = useCallback(async () => {
    setLoading(true); setFailed(false);
    const query = new URLSearchParams();
    if (category) query.set("category", category);
    if (severity) query.set("severity", severity);
    if (unread) query.set("unread", "true");
    try { setResult(await store.alerts<Result>(`?${query.toString()}`)); }
    catch { setFailed(true); }
    finally { setLoading(false); }
  }, [store, category, severity, unread]);
  useEffect(() => { void load(); }, [load, revision]);
  const base = route(locale);
  const links = [{ href: base + "dashboard", label: t("dashboard"), icon: CloudSun }, { href: base + "alerts", label: t("notifications"), icon: Bell }];
  async function markRead(item: Alert) {
    try {
      await store.alerts(`/${encodeURIComponent(item.id)}/read`, {}, "PUT");
      setResult((current) => current && ({ ...current, unreadCount: Math.max(0, current.unreadCount - (item.readAt ? 0 : 1)), items: current.items.map((row) => row.id === item.id ? { ...row, readAt: new Date().toISOString() } : row) }));
    } catch { setFailed(true); }
  }
  const formatter = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  const dateOnly = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
  return <DashboardLayout locale={locale} language={t("language")} links={links}>
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
      <div><p className="caption">{t("notifications")}</p><h1 className="page-title mt-1">{t("title")}</h1><p className="mt-2 max-w-2xl text-muted-foreground">{t("intro")}</p></div>
      {result && <p aria-live="polite" className="font-semibold text-primary">{t("unreadCount", { count: new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN").format(result.unreadCount) })}</p>}
    </header>
    <section aria-label={t("category")} className="flex flex-wrap items-end gap-3 border-b border-border py-4">
      <div className="grid min-w-0 flex-1 basis-36 gap-1"><Select label={t("category")} value={category} onChange={(e) => setCategory(e.target.value)} className="w-full"><option value="">{t("all")}</option><option value="WEATHER">{t("weather")}</option><option value="MARKET">{t("market")}</option></Select></div>
      <div className="grid min-w-0 flex-1 basis-36 gap-1"><Select label={t("severity")} value={severity} onChange={(e) => setSeverity(e.target.value)} className="w-full"><option value="">{t("all")}</option><option value="INFO">{t("info")}</option><option value="WARNING">{t("warning")}</option><option value="URGENT">{t("urgent")}</option></Select></div>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium"><input type="checkbox" className="size-5 accent-primary" checked={unread} onChange={(e) => setUnread(e.target.checked)} />{t("unread")}</label>
    </section>
    {failed && <ErrorState retry={{ label: t("retry"), onClick: () => setRevision((n) => n + 1) }}>{t("error")}</ErrorState>}
    {loading && <Skeleton label={t("loading")} />}
    {!loading && !failed && result?.items.length === 0 && <EmptyState><div className="mx-auto grid size-12 place-items-center rounded-full bg-secondary text-primary"><Bell aria-hidden /></div><h2 className="card-title mt-3">{t("empty")}</h2></EmptyState>}
    {!loading && !failed && result && result.items.length > 0 && <ol className="divide-y divide-border border-y border-border">
      {result.items.map((item) => <li key={item.id} className={`grid gap-4 py-5 sm:grid-cols-[1fr_auto] sm:items-start ${item.readAt ? "" : "border-l-2 border-primary pl-4"}`}>
        <article>
          <div className="flex flex-wrap items-center gap-2"><Badge>{item.category === "WEATHER" ? t("weather") : t("market")}</Badge><Badge>{t(item.severity.toLowerCase() as "info" | "warning" | "urgent")}</Badge>{!item.readAt && <span className="size-2 rounded-full bg-primary" aria-hidden="true" />}</div>
          <p className="mt-3 font-semibold">{message(item, t)}</p>
          {typeof item.data.farmName === "string" && <p className="mt-1 text-sm text-muted-foreground">{t("farm", { name: item.data.farmName })}</p>}
          <p className="mt-1 text-xs text-muted-foreground">{t("source", { source: item.source })} · {t("updated", { date: formatter.format(new Date(item.createdAt)) })} · {t("expires", { date: formatter.format(new Date(item.expiresAt)) })}</p>
          {typeof item.data.date === "string" && <p className="mt-1 text-xs text-muted-foreground">{t("forecastDate", { date: dateOnly.format(new Date(`${item.data.date}T00:00:00+05:30`)) })}</p>}
          {typeof item.data.reportingDate === "string" && <p className="mt-1 text-xs text-muted-foreground">{t("reportDate", { date: dateOnly.format(new Date(`${item.data.reportingDate}T00:00:00+05:30`)) })}</p>}
          <p className="mt-2 text-xs font-medium text-muted-foreground">{t("platformNotice")}</p>
          <Link className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2" href={base + (item.category === "WEATHER" ? `weather?farmId=${encodeURIComponent(item.farmId)}` : `mandi?commodity=${encodeURIComponent(String(item.data.commodity ?? ""))}`)}>
            {item.category === "WEATHER" ? <CloudSun aria-hidden size={17} /> : <Store aria-hidden size={17} />}{item.category === "WEATHER" ? t("viewWeather") : t("viewMandi")}
          </Link>
        </article>
        {!item.readAt ? <button type="button" onClick={() => void markRead(item)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-border px-3 text-sm font-semibold transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"><CircleCheck aria-hidden size={17} />{t("markRead")}</button> : <span className="inline-flex items-center gap-2 text-sm text-muted-foreground"><CircleCheck aria-hidden size={16} />{t("read")}</span>}
      </li>)}
    </ol>}
  </DashboardLayout>;
}

function message(item: Alert, t: ReturnType<typeof useTranslations<"alerts">>) {
  const data = item.data;
  if (item.ruleCode === "HEAVY_RAIN") return t("rain", { value: Number(data.value) });
  if (item.ruleCode === "HIGH_WIND") return t("wind", { value: Number(data.value) });
  if (item.ruleCode === "HIGH_TEMPERATURE") return t("highTemp", { value: Number(data.value) });
  if (item.ruleCode === "LOW_TEMPERATURE") return t("lowTemp", { value: Number(data.value) });
  const commodity = String(data.commodity ?? "");
  const values = { commodity, change: Number(data.changePercent), mandi: String(data.mandi ?? ""), otherMandi: String(data.otherMandi ?? "") };
  if (item.ruleCode === "PRICE_INCREASE") return t("priceUp", values);
  if (item.ruleCode === "PRICE_DECREASE") return t("priceDown", values);
  return t("marketDifference", values);
}

export function AlertSummary({ locale }: { locale: Locale }) {
  const t = useTranslations("alerts");
  const { store, state } = useSession();
  const [count, setCount] = useState<number>();
  useEffect(() => {
    if (state.user?.scope !== "regular") return;
    let live = true;
    store.alerts<Result>("?unread=true").then((data) => { if (live) setCount(data.unreadCount); }).catch(() => undefined);
    return () => { live = false; };
  }, [store, state.user?.id, state.user?.scope]);
  return <Link href={`${route(locale)}alerts`} className="flex min-h-14 items-center justify-between gap-4 border-y border-border py-3 font-semibold transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"><span className="flex items-center gap-3"><Bell className="text-primary" aria-hidden />{t("notifications")}</span><span className="text-sm text-muted-foreground">{count === undefined ? "—" : t("unreadCount", { count: new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN").format(count) })}</span></Link>;
}
