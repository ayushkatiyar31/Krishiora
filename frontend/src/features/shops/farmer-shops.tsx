"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { House, MapPin, Store, ShieldCheck } from "lucide-react";
import { RequireAccess } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { Button } from "@/components/ui/button";
import { TextInput, Select } from "@/components/ui/forms";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/display";
import type { Listing, Farm } from "@/features/farms/types";
import type { Locale } from "@/i18n/locales";
import { parseCoordinates, validCoordinates, type Point } from "./coordinates";
import { LocationMap } from "./location-map";

const categories = ["SEEDS", "FERTILISERS", "CROP_PROTECTION", "TOOLS", "IRRIGATION", "PLANTS", "ANIMAL_FEED", "OTHER", "CONSULTATION", "DELIVERY"] as const;
type Category = (typeof categories)[number];
type Shop = { id: string; shopName: string; businessCategory: string; state: string; district: string; villageCity: string; address: string; serviceCategories: Category[]; availability: "AVAILABLE" | "LIMITED" | "UNAVAILABLE"; distanceMeters: number; businessVerificationStatus: "VERIFIED" };
type Result = { items: Shop[]; total: number; page: number; pageSize: number; radiusKm: number };

export function FarmerShops({ locale }: { locale: Locale }) {
  return <RequireAccess locale={locale} permission="shops:discover:verified" roles={["FARMER"]}>{(user) => user.scope === "regular" ? <ShopSearch locale={locale} /> : null}</RequireAccess>;
}

function ShopSearch({ locale }: { locale: Locale }) {
  const t = useTranslations("shops");
  const auth = useTranslations("auth");
  const { store } = useSession();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmError, setFarmError] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [radius, setRadius] = useState("10");
  const [category, setCategory] = useState("");
  const [point, setPoint] = useState<Point | null>(null);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  useEffect(() => {
    let live = true;
    async function loadFarms() {
      const collected: Farm[] = [];
      let currentPage = 1;
      let total = Infinity;
      while (collected.length < total) {
        const data = await store.farms<Listing<Farm>>(`?page=${currentPage}&pageSize=50`);
        collected.push(...data.items);
        total = data.total;
        if (!data.items.length) break;
        currentPage++;
      }
      if (live) setFarms(collected.filter((farm) => farm.status === "ACTIVE" && validCoordinates(farm.latitude ?? NaN, farm.longitude ?? NaN)));
    }
    loadFarms().catch(() => { if (live) setFarmError(t("savedFarmError")); });
    return () => { live = false; };
  }, [store, t]);
  useEffect(() => {
    if (!point) return;
    let live = true;
    const query = new URLSearchParams({ latitude: String(point.latitude), longitude: String(point.longitude), radiusKm: radius, page: String(page), pageSize: "20" });
    if (category) query.set("serviceCategory", category);
    setLoading(true); setError("");
    store.shops<Result>("/nearby?" + query).then((data) => { if (live) setResult(data); }).catch(() => { if (live) setError(t("error")); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [store, point, radius, category, page, t]);
  function submit(event: FormEvent) { event.preventDefault(); const chosen = parseCoordinates(latitude, longitude); if (!chosen) { setLocationMessage(t("invalid")); return; } setLocationMessage(""); setPage(1); setPoint(chosen); }
  function useDevice() {
    if (!navigator.geolocation) { setLocationMessage(t("unavailable")); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => { setLatitude(String(coords.latitude)); setLongitude(String(coords.longitude)); setLocationMessage(""); setPage(1); setPoint({ latitude: coords.latitude, longitude: coords.longitude }); }, (failure) => setLocationMessage(t(failure.code === 1 ? "denied" : "unavailable")), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }
  const root = `/${locale}/farmer/`;
  return <DashboardLayout locale={locale} language={auth("language")} links={[{ href: root + "dashboard", label: t("dashboard"), icon: House }, { href: root + "farms", label: t("farms"), icon: MapPin }, { href: root + "shops", label: t("title"), icon: Store }]}>
    <header className="border-b border-border pb-5"><h1 className="page-title">{t("title")}</h1><p className="mt-2 max-w-2xl text-muted-foreground">{t("intro")}</p></header>
    <section className="grid gap-5 py-5" aria-label={t("location")}>
      <LocationMap point={null} onSelect={(chosen) => { setLatitude(String(chosen.latitude)); setLongitude(String(chosen.longitude)); setLocationMessage(""); setPage(1); setPoint(chosen); }} />
      <div><Button type="button" variant="outline" onClick={useDevice}><MapPin aria-hidden size={18} />{t("useDevice")}</Button><p className="mt-2 text-sm text-muted-foreground">{t("deviceHint")}</p></div>
      {locationMessage && <p role="alert" className="text-error">{locationMessage}</p>}
      {farmError && <p role="status" className="text-muted-foreground">{farmError}</p>}
      {farms.length > 0 && <Select label={t("savedFarm")} value="" onChange={(event) => { const farm = farms.find((item) => item.id === event.target.value); if (farm && farm.latitude !== undefined && farm.longitude !== undefined) { setLatitude(String(farm.latitude)); setLongitude(String(farm.longitude)); setLocationMessage(""); setPage(1); setPoint({ latitude: farm.latitude, longitude: farm.longitude }); } }}><option value="">{t("chooseFarm")}</option>{farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.name} · {farm.village}</option>)}</Select>}
      <h2 className="card-title">{t("manual")}</h2>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><TextInput label={t("latitude")} inputMode="decimal" value={latitude} onChange={(event) => setLatitude(event.target.value)} required /><TextInput label={t("longitude")} inputMode="decimal" value={longitude} onChange={(event) => setLongitude(event.target.value)} required /><Select label={t("radius")} value={radius} onChange={(event) => { setRadius(event.target.value); setPage(1); }}><option value="5">5 km</option><option value="10">10 km</option><option value="25">25 km</option><option value="50">50 km</option></Select><Select label={t("category")} value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}><option value="">{t("allCategories")}</option>{categories.map((item) => <option key={item} value={item}>{t(item)}</option>)}</Select><div className="sm:col-span-2 xl:col-span-4"><Button type="submit">{t("search")}</Button></div></form>
    </section>
    {!point && <EmptyState>{t("locationNeeded")}</EmptyState>}
    {loading && <Skeleton label={t("loading")} />}
    {error && <ErrorState retry={{ label: t("retry"), onClick: () => setPoint(point && { ...point }) }}>{error}</ErrorState>}
    {!loading && !error && result && <section aria-label={t("title")} className="grid gap-4">{result.items.length === 0 ? <EmptyState>{t("empty")}</EmptyState> : result.items.map((shop) => <article key={shop.id} className="rounded-panel border border-border bg-card p-4 transition-shadow hover:shadow-md sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="card-title"><a className="underline underline-offset-4" href={`/${locale}/farmer/shops/${shop.id}`}>{shop.shopName}</a></h2><p className="mt-1 text-sm text-muted-foreground">{shop.address}, {shop.villageCity}, {shop.district}, {shop.state}</p></div><span className="inline-flex items-center gap-1 text-sm font-semibold text-success"><ShieldCheck aria-hidden size={18} />{t("verified")}</span></div><p className="mt-3 font-medium">{t("distance", { distance: new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", { maximumFractionDigits: 1 }).format(shop.distanceMeters / 1000) })}</p><p className="mt-1 text-sm text-muted-foreground">{t(shop.availability === "AVAILABLE" ? "available" : shop.availability === "LIMITED" ? "limited" : "notAvailable")}</p><div className="mt-3 flex flex-wrap gap-2" aria-label={t("services")}>{shop.serviceCategories.map((service) => <span key={service} className="rounded-full border border-border px-3 py-1 text-sm">{t(service)}</span>)}</div></article>)}<nav aria-label={t("page", { page: result.page, pages: Math.max(1, Math.ceil(result.total / result.pageSize)) })} className="flex items-center justify-between gap-3"><Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("previous")}</Button><span>{t("page", { page: result.page, pages: Math.max(1, Math.ceil(result.total / result.pageSize)) })}</span><Button type="button" variant="outline" disabled={page * result.pageSize >= result.total} onClick={() => setPage(page + 1)}>{t("next")}</Button></nav></section>}
  </DashboardLayout>;
}
