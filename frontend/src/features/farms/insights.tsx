"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { House, LandPlot, Wheat, CalendarDays } from "lucide-react";
import { useTranslations } from "next-intl";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { RequireAccess } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/display";
import { Select } from "@/components/ui/forms";
import type { Locale } from "@/i18n/locales";
import { FarmReauthentication } from "./summary";

export type InsightsData = {
  farms: { id: string; name: string }[];
  totalFarms: number; totalParcels: number;
  area: { byUnit: Record<string, number>; hectares: number; complete: boolean };
  activeCrops: number; harvestedCrops: number;
  recordedYields: { unit: string; count: number; amount: number }[];
  upcomingActivities: number; overdueTasks: number;
  soilTests: number; labTests: number; irrigatedParcels: number;
  cropDistribution: { crop: string; name?: { en: string; hi: string }; count: number }[];
  seasons: { season: string; count: number }[];
  timeline: { id: string; crop: string; name?: { en: string; hi: string }; season: string; status: string; sowingDate: string; area: number; unit: string }[];
};
const seasonValues = ["KHARIF", "RABI", "ZAID", "OTHER"] as const;
const number = (value: number, locale: Locale) => new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", { maximumFractionDigits: 3 }).format(value);
export function FarmInsights({ locale }: { locale: Locale }) {
  return <RequireAccess locale={locale} permission="farms:manage:self">{(user) => user.scope === "regular" ? <InsightsView locale={locale} /> : <FarmReauthentication page />}</RequireAccess>;
}
function InsightsView({ locale }: { locale: Locale }) {
  const t = useTranslations("insights");
  const f = useTranslations("farms");
  const { store } = useSession();
  const root = `/${locale}/farmer/`;
  const [data, setData] = useState<InsightsData>();
  const [farmOptions, setFarmOptions] = useState<InsightsData["farms"]>([]);
  const [error, setError] = useState(false);
  const [farmId, setFarmId] = useState("");
  const [season, setSeason] = useState("");
  const [filters, setFilters] = useState({ farmId: "", season: "" });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let live = true;
    store.farms<InsightsData>("/insights?" + new URLSearchParams(Object.entries(filters).filter(([, value]) => value)))
      .then((value) => { if (live) { setData(value); setFarmOptions(value.farms); setError(false); } })
      .catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [store, filters, revision]);
  const cropName = (crop: { crop: string; name?: { en: string; hi: string } }) => crop.name?.[locale] ?? crop.crop;
  const max = Math.max(1, ...(data?.cropDistribution.map((row) => row.count) ?? []));
  return <DashboardLayout locale={locale} language={f("language")} links={[
    { href: root + "dashboard", label: t("dashboard"), icon: House },
    { href: root + "farms", label: f("title"), icon: LandPlot },
    { href: root + "crops", label: f("cropsTitle"), icon: Wheat },
    { href: root + "activities", label: t("upcoming"), icon: CalendarDays },
  ]}>
    <header className="rounded-panel bg-secondary p-5 sm:p-8"><h1 className="page-title">{t("title")}</h1><p className="mt-2 text-muted-foreground">{t("intro")}</p></header>
    <form className="grid gap-3 rounded-panel border border-border bg-card p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(event) => { event.preventDefault(); setData(undefined); setFilters({ farmId, season }); }}>
      <Select label={t("farm")} value={farmId} onChange={(event) => setFarmId(event.target.value)}><option value="">{t("all")}</option>{farmOptions.map((farm) => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</Select>
      <Select label={t("season")} value={season} onChange={(event) => setSeason(event.target.value)}><option value="">{t("all")}</option>{seasonValues.map((value) => <option key={value} value={value}>{t(value)}</option>)}</Select>
      <Button type="submit">{t("apply")}</Button>
    </form>
    {error && <ErrorState retry={{ label: t("retry"), onClick: () => { setError(false); setRevision((n) => n + 1); } }}>{t("error")}</ErrorState>}
    {!data && !error && <Skeleton label={t("loading")} />}
    {data && data.totalFarms === 0 && <EmptyState><p>{t("empty")}</p><Link href={root + "farms"} className="text-primary underline">{t("manage")}</Link></EmptyState>}
    {data && data.totalFarms > 0 && <>
      <section aria-label={t("title")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{([
        ["farms", data.totalFarms], ["parcels", data.totalParcels], ["active", data.activeCrops], ["harvested", data.harvestedCrops],
        ["upcoming", data.upcomingActivities], ["overdue", data.overdueTasks], ["soil", data.soilTests], ["irrigation", data.irrigatedParcels],
      ] as const).map(([label, value]) => <div key={label} className="border-b border-border bg-card p-4"><p className="text-sm text-muted-foreground">{t(label)}</p><p className="mt-2 text-3xl font-semibold text-primary">{number(value, locale)}</p></div>)}</section>
      <section className="rounded-panel border border-border bg-card p-5"><h2 className="card-title">{t("area")}</h2><p className="mt-2 text-lg font-semibold">{number(data.area.hectares, locale)} ha</p><ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">{Object.entries(data.area.byUnit).map(([unit, value]) => <li key={unit}>{number(value, locale)} {f(unit as "ACRE" | "HECTARE" | "BIGHA")}</li>)}</ul>{!data.area.complete && <p className="mt-2 text-muted-foreground">{t("partial")}</p>}</section>
      <div className="grid gap-5 lg:grid-cols-2"><section className="rounded-panel border border-border bg-card p-5"><h2 className="card-title">{t("distribution")}</h2>{data.cropDistribution.length ? <ul className="mt-5 grid gap-4">{data.cropDistribution.map((row) => <li key={row.crop}><div className="flex justify-between gap-3"><span>{cropName(row)}</span><span>{number(row.count, locale)}</span></div><div className="mt-1 h-2 bg-secondary"><div className="h-full bg-primary" style={{ width: `${row.count / max * 100}%` }} /></div></li>)}</ul> : <p className="mt-3">{t("noCrops")}</p>}</section>
      <section className="rounded-panel border border-border bg-card p-5"><h2 className="card-title">{t("seasonal")}</h2><ul className="mt-4 grid gap-3">{data.seasons.map((row) => <li key={row.season} className="flex justify-between border-b border-border pb-2"><span>{t(row.season as "KHARIF" | "RABI" | "ZAID" | "OTHER")}</span><strong>{number(row.count, locale)}</strong></li>)}</ul>{data.seasons.length === 0 && <p>{t("noCrops")}</p>}</section></div>
      <section className="rounded-panel border border-border bg-card p-5"><h2 className="card-title">{t("timeline")}</h2><ol className="mt-4 grid gap-3">{data.timeline.map((row) => <li key={row.id} className="flex flex-wrap justify-between gap-2 border-b border-border pb-3"><span><strong>{cropName(row)}</strong> · {t(row.season as "KHARIF" | "RABI" | "ZAID" | "OTHER")}</span><span>{row.sowingDate} · {t(row.status as "PLANNED" | "SOWN" | "GROWING" | "HARVESTED" | "FAILED" | "CANCELLED")}</span></li>)}</ol>{data.timeline.length === 0 && <p>{t("noCrops")}</p>}</section>
      <section className="flex flex-wrap gap-5 text-sm text-muted-foreground"><p>{t("lab")}: {number(data.labTests, locale)}</p><p>{t("yields")}: {data.recordedYields.length ? data.recordedYields.map((row) => `${number(row.amount, locale)} ${row.unit}`).join(" · ") : "—"}</p></section>
    </>}
  </DashboardLayout>;
}
