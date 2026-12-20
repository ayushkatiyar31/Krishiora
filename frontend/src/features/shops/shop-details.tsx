"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Store } from "lucide-react";
import { RequireAccess } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { ErrorState, Skeleton } from "@/components/ui/display";
import { LocationMap } from "./location-map";
import type { Locale } from "@/i18n/locales";
type Detail = { id: string; shopName: string; address: string; villageCity: string; district: string; state: string; serviceCategories: ("SEEDS" | "FERTILISERS" | "CROP_PROTECTION" | "TOOLS" | "IRRIGATION" | "PLANTS" | "ANIMAL_FEED" | "OTHER" | "CONSULTATION" | "DELIVERY")[]; availability: string; openingHours: { day: "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN"; open: string | null; close: string | null; closed: boolean }[]; location: { coordinates: [number, number] } | null };
export function ShopDetails({ locale, id }: { locale: Locale; id: string }) {
  return <RequireAccess locale={locale} permission="shops:discover:verified" roles={["FARMER"]}>{() => <Details locale={locale} id={id} />}</RequireAccess>;
}
function Details({ locale, id }: { locale: Locale; id: string }) {
  const t = useTranslations("shops"); const auth = useTranslations("auth");
  const { store } = useSession(); const [data, setData] = useState<Detail | null>(null); const [error, setError] = useState(false); const [retry, setRetry] = useState(0);
  useEffect(() => { let live = true; setError(false); setData(null); store.shops<Detail>("/" + id).then((value) => { if (live) setData(value); }).catch(() => { if (live) setError(true); }); return () => { live = false; }; }, [store, id, retry]);
  return <DashboardLayout locale={locale} language={auth("language")} links={[{ href: `/${locale}/farmer/shops`, label: t("title"), icon: Store }]}>
    {error ? <ErrorState retry={{ label: t("retry"), onClick: () => setRetry(retry + 1) }}>{t("detailError")}</ErrorState> : !data ? <Skeleton label={t("loading")} /> : <article className="grid gap-5"><header><h1 className="page-title">{data.shopName}</h1><p className="text-success">{t("verified")}</p></header><p>{[data.address, data.villageCity, data.district, data.state].join(", ")}</p><p>{t(data.availability === "AVAILABLE" ? "available" : data.availability === "LIMITED" ? "limited" : "notAvailable")}</p><h2 className="card-title">{t("services")}</h2><ul>{data.serviceCategories.map((category) => <li key={category}>{t(category)}</li>)}</ul><h2 className="card-title">{t("hours")}</h2>{data.openingHours.length ? <ul>{data.openingHours.map((hour) => <li key={hour.day}>{auth(`day_${hour.day}`)}: {hour.closed ? auth("closed") : `${hour.open} – ${hour.close}`}</li>)}</ul> : <p>{t("hoursUnknown")}</p>}{data.location ? <><LocationMap point={{ latitude: data.location.coordinates[1], longitude: data.location.coordinates[0] }} /><a className="control inline-flex items-center" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${data.location.coordinates[1]},${data.location.coordinates[0]}`}>{t("directions")}</a><p className="text-sm">{t("directionsPrivacy")}</p></> : <p>{t("noCoordinates")}</p>}</article>}
  </DashboardLayout>;
}
