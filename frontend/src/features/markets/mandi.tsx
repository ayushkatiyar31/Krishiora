"use client";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, CalendarDays, ChartNoAxesColumnIncreasing, Store } from "lucide-react";
import { RequireAccess } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/display";
import { SearchInput, TextInput } from "@/components/ui/forms";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
import { AuthError } from "@/services/auth";

type Price = { commodity: string; variety: string; grade?: string; state: string; district: string; mandi: string; minimumPrice: number; maximumPrice: number; modalPrice: number; unit: "INR/QUINTAL"; reportingDate: string; source: string; freshness: "LATEST" | "OUTDATED"; matchesFarmerCrop: boolean };
type Result = { items: Price[]; page: number; pageSize: number; total: number; more: boolean; source: string; sourceCheckedAt: string | null; sourceStatus: "LIVE" | "CACHED" | "UNAVAILABLE"; stale: boolean; latestReportingDate: string | null; defaultLocation?: { state: string | null; district: string | null } };
type Filters = { state: string; district: string; mandi: string; commodity: string; variety: string; dateFrom: string; dateTo: string; search: string };
const blank: Filters = { state: "", district: "", mandi: "", commodity: "", variety: "", dateFrom: "", dateTo: "", search: "" };
const fmt = (n: number, locale: Locale) => new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", { maximumFractionDigits: 2 }).format(n);
const date = (value: string, locale: Locale) => new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(`${value}T00:00:00+05:30`));

export function FarmerMandi({ locale }: { locale: Locale }) {
  const t = useTranslations("mandi");
  return <RequireAccess locale={locale} permission="farms:manage:self">{(user) => user.scope === "regular" ? <MandiView locale={locale} /> : <main className="panel"><h1 className="section-title">{t("title")}</h1><p>{t("reauth")}</p></main>}</RequireAccess>;
}

function MandiView({ locale }: { locale: Locale }) {
  const t = useTranslations("mandi");
  const auth = useTranslations("auth");
  const requestedCommodity = useSearchParams().get("commodity") ?? "";
  const { store } = useSession();
  const [draft, setDraft] = useState<Filters>(() => ({ ...blank, commodity: requestedCommodity }));
  const [filters, setFilters] = useState<Filters>(() => ({ ...blank, commodity: requestedCommodity }));
  const [data, setData] = useState<Result>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"error" | "unavailable" | false>(false);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const load = useCallback(() => {
    let live = true;
    setLoading(true); setError(false);
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    query.set("page", String(page)); query.set("pageSize", "50");
    store.markets<Result>("?" + query).then((value) => { if (live) { setData(value); setDraft((current) => current.state || current.district || filters.state || filters.district ? current : { ...current, state: value.defaultLocation?.state ?? "", district: value.defaultLocation?.district ?? "" }); setLoading(false); } }).catch((reason: unknown) => { if (live) { setError(reason instanceof AuthError && [502, 503].includes(reason.status) ? "unavailable" : "error"); setLoading(false); } });
    return () => { live = false; };
  }, [store, filters, page, revision]);
  useEffect(() => load(), [load]);
  const currency = (n: number) => `â‚¹${fmt(n, locale)}`;
  const first = data?.items[0];
  const trend = useMemo(() => {
    if (!data || data.items.length < 2) return null;
    const key = first && `${first.commodity}|${first.variety}|${first.mandi}`;
    const rows = data.items.filter((item) => `${item.commodity}|${item.variety}|${item.mandi}` === key).sort((a, b) => a.reportingDate.localeCompare(b.reportingDate));
    if (rows.length < 2) return null;
    const values = rows.map((item) => item.modalPrice);
    const low = Math.min(...values), high = Math.max(...values);
    const points = values.map((value, i) => `${values.length < 2 ? 0 : i * 100 / (values.length - 1)},${high === low ? 50 : 100 - (value - low) * 100 / (high - low)}`).join(" ");
    return { rows, points, first: values[0], last: values.at(-1)!, change: values.at(-1)! - values[0] };
  }, [data, first]);
  const comparisons = first ? data?.items.filter((item) => item.commodity === first.commodity && item.variety === first.variety && item.reportingDate === first.reportingDate).sort((a, b) => a.modalPrice - b.modalPrice) ?? [] : [];
  function submit(event: FormEvent) { event.preventDefault(); setPage(1); setFilters({ ...draft }); }
  const root = `/${locale}/farmer/`;
  return <DashboardLayout locale={locale} language={auth("language")} links={[
    { href: root + "dashboard", label: t("dashboard"), icon: Store },
    { href: root + "farms", label: t("farms"), icon: Store },
    { href: root + "weather", label: t("weather"), icon: Store },
    { href: root + "mandi", label: t("markets"), icon: Store },
  ]}>
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
      <div><p className="caption">{t("eyebrow")}</p><h1 className="page-title mt-1">{t("title")}</h1><p className="mt-2 max-w-3xl text-muted-foreground">{t("intro")}</p></div>
      {data && <p className="text-sm text-muted-foreground">{t("page", { page: data.page, total: data.total })}</p>}
    </header>
    <form onSubmit={submit} className="grid gap-3 border-b border-border py-5 sm:grid-cols-2 xl:grid-cols-4">
      <TextInput label={t("state")} value={draft.state} maxLength={100} onChange={(e) => setDraft({ ...draft, state: e.target.value })} />
      <TextInput label={t("district")} value={draft.district} maxLength={100} onChange={(e) => setDraft({ ...draft, district: e.target.value })} />
      <TextInput label={t("mandi")} value={draft.mandi} maxLength={120} onChange={(e) => setDraft({ ...draft, mandi: e.target.value })} />
      <TextInput label={t("commodity")} value={draft.commodity} maxLength={120} onChange={(e) => setDraft({ ...draft, commodity: e.target.value })} />
      <TextInput label={t("variety")} value={draft.variety} maxLength={120} onChange={(e) => setDraft({ ...draft, variety: e.target.value })} />
      <SearchInput label={t("search")} value={draft.search} maxLength={100} onChange={(e) => setDraft({ ...draft, search: e.target.value })} />
      <label className="grid min-w-0 gap-1"><span className="field-label">{t("from")}</span><input className="control" type="date" value={draft.dateFrom} onChange={(e) => setDraft({ ...draft, dateFrom: e.target.value })} /></label>
      <label className="grid min-w-0 gap-1"><span className="field-label">{t("to")}</span><input className="control" type="date" value={draft.dateTo} onChange={(e) => setDraft({ ...draft, dateTo: e.target.value })} /></label>
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4"><Button type="submit" disabled={loading}>{t("apply")}</Button><Button type="button" variant="outline" disabled={loading} onClick={() => { setDraft(blank); setFilters(blank); setPage(1); }}>{t("clear")}</Button></div>
    </form>
    {error && <ErrorState retry={{ label: t("retry"), onClick: () => setRevision((v) => v + 1) }}>{t(error)}</ErrorState>}
    {loading && <Skeleton label={t("loading")} />}
    {!loading && !error && data && <>
      {data.stale && <p role="status" className="border-l-4 border-warning bg-secondary px-4 py-3 text-sm">{t("stale")} {t("unavailable")}</p>}
      {data.sourceStatus === "CACHED" && !data.stale && <p role="status" className="text-sm text-muted-foreground">{t("cached")}</p>}
      {data.items.length === 0 ? <EmptyState><h2 className="card-title">{t("empty")}</h2></EmptyState> : <>
        {data.items.some((item) => item.matchesFarmerCrop) && <p className="text-sm font-semibold text-primary">{t("prioritized")}</p>}
        <section aria-label={t("title")} className="divide-y divide-border border-y border-border">
          {data.items.map((item, index) => <article key={`${item.state}/${item.district}/${item.mandi}/${item.commodity}/${item.variety}/${item.reportingDate}/${index}`} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(85px,.55fr))] sm:items-center">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-x-2 gap-y-1"><h2 className="font-semibold">{item.commodity}</h2>{item.matchesFarmerCrop && <span className="text-xs font-semibold text-primary">{t("prioritized")}</span>}</div><p className="text-sm text-muted-foreground">{item.variety}{item.grade ? ` Â· ${item.grade}` : ""} Â· {item.mandi}, {item.district}, {item.state}</p><p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><CalendarDays aria-hidden size={14} />{t("reported")}: {date(item.reportingDate, locale)} <span className={item.freshness === "LATEST" ? "text-success" : "text-warning"}>Â· {t(item.freshness === "LATEST" ? "latest" : "outdated")}</span></p></div>
            {([[t("min"), item.minimumPrice], [t("modal"), item.modalPrice], [t("max"), item.maximumPrice]] as const).map(([label, amount]) => <div key={label} className="flex justify-between gap-2 text-sm sm:block"><p className="text-muted-foreground">{label}</p><p className="font-semibold">{currency(amount)} <span className="text-xs font-normal text-muted-foreground">{t("unit")}</span></p></div>)}
          </article>)}
        </section>
        <p className="text-sm text-muted-foreground">{t("freshness")}</p>
        {trend ? <section className="grid gap-4 border-y border-border py-5 sm:grid-cols-[1fr_2fr] sm:items-center"><div><h2 className="card-title flex items-center gap-2"><ChartNoAxesColumnIncreasing aria-hidden />{t("history")}</h2><p className="mt-2 text-sm">{t("change")}: {trend.change === 0 ? t("noChange") : <><span aria-hidden>{trend.change > 0 ? <ArrowUp className="inline" size={16} /> : <ArrowDown className="inline" size={16} />}</span> {trend.change > 0 ? t("up") : t("down")} {currency(Math.abs(trend.change))}</>}</p></div><div><svg role="img" aria-label={t("history")} viewBox="0 0 100 100" preserveAspectRatio="none" className="h-28 w-full overflow-visible"><polyline points={trend.points} fill="none" stroke="var(--color-primary)" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg><div className="flex justify-between text-xs text-muted-foreground"><span>{date(trend.rows[0].reportingDate, locale)}</span><span>{date(trend.rows.at(-1)!.reportingDate, locale)}</span></div></div></section> : <p className="border-y border-border py-4 text-sm text-muted-foreground">{t("noHistory")}</p>}
        {comparisons.length > 1 && <section className="py-4"><h2 className="card-title">{t("comparison")}</h2><ul className="mt-3 divide-y divide-border border-y border-border">{comparisons.map((row) => <li key={row.mandi} className="flex justify-between gap-3 py-3"><span>{row.mandi}, {row.district}</span><strong>{currency(row.modalPrice)} {t("unit")}</strong></li>)}</ul></section>}
        <footer className="border-t border-border pt-3 text-xs text-muted-foreground">
          <a href="https://data.gov.in/" target="_blank" rel="noreferrer" className="underline underline-offset-4">{t("source", { source: data.source })}</a>
          {data.sourceCheckedAt ? <span> · {t("sourceChecked", { time: new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(data.sourceCheckedAt)) })}</span> : null}
        </footer>
        <nav aria-label={t("title")} className="flex justify-between gap-3"><Button variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>{t("previous")}</Button><Button variant="outline" disabled={!data.more || loading} onClick={() => setPage((p) => p + 1)}>{t("next")}</Button></nav>
      </>}
    </>}
  </DashboardLayout>;
}

export function MandiSummary({ locale }: { locale: Locale }) {
  const t = useTranslations("mandi");
  const { store, state } = useSession();
  const [data, setData] = useState<Pick<Result, "items" | "stale">>();
  useEffect(() => {
    if (state.user?.scope !== "regular") return;
    let live = true;
    store.markets<Result>("/summary").then((value) => { if (live) setData(value); }).catch(() => undefined);
    return () => { live = false; };
  }, [store, state.user?.id, state.user?.scope]);
  const root = `/${locale}/farmer/`;
  return <section className="flex flex-wrap items-center justify-between gap-4 border-y border-border py-4">
    <div><h2 className="font-semibold">{t("dashboardSummary")}</h2>{data?.items.length ? <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{data.items.slice(0, 3).map((item) => <li key={`${item.mandi}${item.commodity}${item.reportingDate}`} className="text-sm"><strong>{item.commodity}</strong> Â· {item.mandi}: â‚¹{fmt(item.modalPrice, locale)} {t("unit")} <span className="text-muted-foreground">({date(item.reportingDate, locale)})</span></li>)}</ul> : <p className="mt-1 text-sm text-muted-foreground">{t("summaryUnavailable")}</p>}</div>
    <Link href={root + "mandi"} className="min-h-11 content-center font-semibold text-primary underline-offset-4 hover:underline">{t("viewAll")} â†’</Link>
  </section>;
}
