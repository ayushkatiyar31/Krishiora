"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CloudSun, Droplets, Wind } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSession } from "@/features/auth/session";
import { RequireAccess } from "@/features/auth/access";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/display";
import { Select } from "@/components/ui/forms";
import type { Locale } from "@/i18n/locales";

type Forecast = {
  location: { farmId: string; farmName: string; label: string; accuracy: "FARM_COORDINATES" | "DISTRICT" };
  source: string; fetchedAt: string; freshUntil: string; stale: boolean;
  current: { at: string; temperatureC: number; humidityPercent: number; windSpeedMs: number; description: string | null; precipitationMm: number | null };
  hourly: { at: string; temperatureC: number; humidityPercent: number; precipitationProbability: number | null; precipitationMm: number | null; windSpeedMs: number }[];
  daily: { date: string; minC: number; maxC: number; humidityPercent: number; precipitationProbability: number | null; precipitationMm: number | null; windSpeedMs: number }[];
};
type FarmList = { farms: { id: string; name: string }[] };
const fmt = (value: number, locale: Locale, digits = 0) => new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", { maximumFractionDigits: digits }).format(value);
const date = (value: string, locale: Locale, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", options).format(new Date(value));

export function FarmerWeather({ locale }: { locale: Locale }) {
  const t = useTranslations("weather");
  return <RequireAccess locale={locale} permission="farms:manage:self">{(user) => user.scope === "regular" ? <WeatherView locale={locale} /> : <main className="panel"><h1 className="section-title">{t("title")}</h1><p>{t("reauth")}</p></main>}</RequireAccess>;
}
function WeatherView({ locale }: { locale: Locale }) {
  const t = useTranslations("weather");
  const { store } = useSession();
  const requestedFarm = useSearchParams().get("farmId") ?? "";
  const [farms, setFarms] = useState<FarmList["farms"]>([]);
  const [farmId, setFarmId] = useState(requestedFarm);
  const [forecast, setForecast] = useState<Forecast>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    store.farms<FarmList>("/insights").then((data) => {
      if (!live) return;
      setFarms(data.farms);
      setFarmId((old) => data.farms.some((farm) => farm.id === old) ? old : data.farms[0]?.id || "");
      if (data.farms.length === 0) setLoading(false);
    }).catch(() => { if (live) { setError(true); setLoading(false); } });
    return () => { live = false; };
  }, [store]);
  useEffect(() => {
    if (!farmId) return;
    let live = true; setLoading(true); setError(false); setForecast(undefined);
    store.farms<Forecast>(`/${encodeURIComponent(farmId)}/weather?lang=${locale}`).then((data) => { if (live) { setForecast(data); setLoading(false); } }).catch(() => { if (live) { setError(true); setLoading(false); } });
    return () => { live = false; };
  }, [store, farmId, revision, locale]);
  const root = `/${locale}/farmer/`;
  return <DashboardLayout locale={locale} language={t("language")} links={[
    { href: root + "dashboard", label: t("dashboard"), icon: CloudSun },
    { href: root + "farms", label: t("farms"), icon: Droplets },
    { href: root + "weather", label: t("title"), icon: CloudSun },
  ]}>
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
      <div><p className="caption">{t("eyebrow")}</p><h1 className="page-title mt-1">{t("title")}</h1><p className="mt-2 text-muted-foreground">{t("intro")}</p></div>
      {farms.length > 0 && <Select label={t("chooseFarm")} value={farmId} onChange={(event) => setFarmId(event.target.value)}>{farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</Select>}
    </header>
    {error && <ErrorState retry={{ label: t("retry"), onClick: () => { setError(false); setRevision((x) => x + 1); } }}>{t("unavailable")}</ErrorState>}
    {loading && <Skeleton label={t("loading")} />}
    {!loading && !error && farms.length === 0 && <EmptyState><h2 className="card-title">{t("noFarms")}</h2><Link className="mt-3 inline-block text-primary underline" href={root + "farms"}>{t("addFarm")}</Link></EmptyState>}
    {!loading && !error && farms.length > 0 && !forecast && <EmptyState><h2 className="card-title">{t("unavailable")}</h2><p className="mt-2">{t("setupHint")}</p></EmptyState>}
    {forecast && <div className="grid gap-6">
      <section className="grid gap-5 border-b border-border pb-6 md:grid-cols-[1.1fr_1fr] md:items-end">
        <div><div className="flex items-center gap-2 text-primary"><CloudSun aria-hidden /><span className="font-semibold">{forecast.location.farmName}</span></div><p className="mt-1 text-sm text-muted-foreground">{forecast.location.label} · {t(forecast.location.accuracy)}</p><p className="mt-6 text-6xl font-semibold tracking-tight text-primary sm:text-7xl">{fmt(forecast.current.temperatureC, locale)}°</p><p className="mt-2 text-lg">{forecast.current.description ?? t("notReported")}</p></div>
        <dl className="grid grid-cols-3 gap-3 border-t border-border pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
          <div><dt className="text-sm text-muted-foreground">{t("humidity")}</dt><dd className="mt-1 font-semibold">{fmt(forecast.current.humidityPercent, locale)}%</dd></div>
          <div><dt className="text-sm text-muted-foreground">{t("wind")}</dt><dd className="mt-1 font-semibold">{fmt(forecast.current.windSpeedMs, locale, 1)} m/s</dd></div>
          <div><dt className="text-sm text-muted-foreground">{t("rain")}</dt><dd className="mt-1 font-semibold">{forecast.current.precipitationMm === null ? t("notReported") : `${fmt(forecast.current.precipitationMm, locale, 1)} mm`}</dd></div>
        </dl>
      </section>
      {forecast.stale && <p role="status" className="text-sm text-warning">{t("stale", { time: date(forecast.fetchedAt, locale, { dateStyle: "short", timeStyle: "short" }) })}</p>}
      <section><div className="flex flex-wrap items-end justify-between gap-2"><h2 className="section-title">{t("sevenDay")}</h2><p className="text-sm text-muted-foreground">{t("rainUnits")}</p></div>
        <div className="mt-4 divide-y divide-border border-y border-border">{forecast.daily.map((day) => <article key={day.date} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 py-4 sm:grid-cols-[1.2fr_1fr_1fr_1fr_1fr] sm:items-center">
          <h3 className="font-semibold">{date(day.date, locale, { weekday: "short", month: "short", day: "numeric" })}</h3>
          <p className="text-sm">{fmt(day.minC, locale)}° / {fmt(day.maxC, locale)}°</p>
          <p className="flex items-center gap-1 text-sm text-primary"><Droplets aria-hidden size={16} /> {day.precipitationProbability === null ? t("notReported") : `${fmt(day.precipitationProbability, locale)}%`}</p>
          <p className="text-sm text-muted-foreground">{day.precipitationMm === null ? t("notReported") : `${fmt(day.precipitationMm, locale, 1)} mm`}</p>
          <p className="hidden text-sm text-muted-foreground sm:block">{t("humidityShort")} {fmt(day.humidityPercent, locale)}%</p>
        </article>)}</div>
      </section>
      <section><h2 className="section-title">{t("hourly")}</h2><div className="mt-4 flex gap-3 overflow-x-auto pb-3">{forecast.hourly.map((hour) => <article key={hour.at} className="min-w-28 border-l-2 border-primary pl-3"><h3 className="text-sm font-semibold">{date(hour.at, locale, { hour: "numeric" })}</h3><p className="mt-2 text-lg font-semibold">{fmt(hour.temperatureC, locale)}°</p><p className="mt-1 flex items-center gap-1 text-sm text-primary"><Droplets aria-hidden size={14} />{hour.precipitationProbability === null ? t("notReported") : `${fmt(hour.precipitationProbability, locale)}%`}</p><p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Wind aria-hidden size={13} />{fmt(hour.windSpeedMs, locale, 1)} m/s</p></article>)}</div></section>
      <footer className="border-t border-border pt-3 text-xs text-muted-foreground"><p><a href="https://openweathermap.org/" target="_blank" rel="noreferrer" className="underline underline-offset-4">{t("source", { source: forecast.source })}</a> · {t("updated", { time: date(forecast.fetchedAt, locale, { dateStyle: "medium", timeStyle: "short" }) })}</p><p className="mt-1">{t("accuracyNote")}</p></footer>
    </div>}
  </DashboardLayout>;
}

export function WeatherSummary({ locale }: { locale: Locale }) {
  const t = useTranslations("weather");
  const { store, state } = useSession();
  const [item, setItem] = useState<Forecast>();
  useEffect(() => {
    if (state.user?.scope !== "regular") return;
    let live = true;
    store.farms<FarmList>("/insights").then((data) => data.farms[0] ? store.farms<Forecast>(`/${encodeURIComponent(data.farms[0].id)}/weather?lang=${locale}`) : undefined).then((data) => { if (live && data) setItem(data); }).catch(() => undefined);
    return () => { live = false; };
  }, [store, locale, state.user?.id, state.user?.scope]);
  return <section className="flex flex-wrap items-center justify-between gap-4 border-y border-border py-4">
    <div className="flex items-center gap-4">{item ? <><CloudSun aria-hidden className="text-primary" size={26} /><div><p className="font-semibold">{item.location.farmName} · {fmt(item.current.temperatureC, locale)}°C</p><p className="text-sm text-muted-foreground">{item.current.description ?? t("notReported")} · {t("humidity")} {fmt(item.current.humidityPercent, locale)}%</p></div></> : <p className="text-sm text-muted-foreground">{t("summaryUnavailable")}</p>}</div>
    <Link href={`/${locale}/farmer/weather`} className="font-semibold text-primary underline-offset-4 hover:underline">{t("viewWeather")} →</Link>
  </section>;
}
