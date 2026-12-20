"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { RequireAccess, canViewDashboard } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { DashboardLayout } from "./dashboard-layout";
import { Button } from "@/components/ui/button";
import { TextInput, Select, Checkbox } from "@/components/ui/forms";
import type { Locale } from "@/i18n/locales";
import type { Identity, RetailerShop } from "@/services/auth";
import { LocationMap } from "@/features/shops/location-map";
import { parseCoordinates } from "@/features/shops/coordinates";
import { Store, Settings } from "lucide-react";

type Props = { locale: Locale; language: string };
const days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

export function RetailerShopManagement(props: Props) {
  return (
    <RequireAccess locale={props.locale} permission="retailer-profile:read:self">
      {(user) => canViewDashboard(user, "RETAILER") ? <Shop user={user} {...props} /> : null}
    </RequireAccess>
  );
}

function Shop({ locale, language }: Props & { user: Identity }) {
  const t = useTranslations("auth");
  const locationText = useTranslations("shops");
  const { store } = useSession();
  const [data, setData] = useState<RetailerShop | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  useEffect(() => {
    store.readRetailerShop().then((value) => { setData(value); setLatitude(value.shop.location ? String(value.shop.location.latitude) : ""); setLongitude(value.shop.location ? String(value.shop.location.longitude) : ""); }).catch((e) => setError(e instanceof Error ? e.message : "UNAVAILABLE"));
  }, [store]);

  async function saveLocation(event: FormEvent) {
    event.preventDefault();
    if (!data) return;
    const point = parseCoordinates(latitude, longitude);
    if (!point) { setLocationMessage(locationText("invalid")); return; }
    setBusy(true); setLocationMessage("");
    try { await store.updateShopLocation({ ...point, shopVersion: data.shop.shopVersion }); setData(await store.readRetailerShop()); setLocationMessage(locationText("locationSaved")); }
    catch { setLocationMessage(locationText("locationError")); }
    finally { setBusy(false); }
  }
  function useDevice() {
    if (!navigator.geolocation) { setLocationMessage(locationText("unavailable")); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => { setLatitude(String(coords.latitude)); setLongitude(String(coords.longitude)); setLocationMessage(""); }, (failure) => setLocationMessage(locationText(failure.code === 1 ? "denied" : "unavailable")), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!data) return;
    setBusy(true); setError("");
    try {
      const { businessVerificationStatus, ...profileInput } = data.profile;
      // Verification status is server-owned; never submit it as editable profile data.
      if (businessVerificationStatus !== "VERIFIED" && data.shop.publicVisible) return;
      await store.updateRetailerShop({
        ...profileInput,
        openingHours: data.shop.openingHours,
        serviceCategories: data.shop.serviceCategories,
        availability: data.shop.availability,
        publicVisible: data.shop.publicVisible,
        profileVersion: data.profile.profileVersion,
        shopVersion: data.shop.shopVersion,
      });
      setData(await store.readRetailerShop());
    } catch (e) { setError(e instanceof Error ? e.message : "UNAVAILABLE"); }
    finally { setBusy(false); }
  }

  if (!data) return <main className="p-6"><p role="status">{t("loading")}</p>{error && <p role="alert">{error}</p>}</main>;
  const p = data.profile, s = data.shop;
  const setProfile = (key: string, value: string) => setData({ ...data, profile: { ...data.profile, [key]: value } });
  const root = "/" + locale + "/retailer";
  return (
    <DashboardLayout locale={locale} language={language} navigationLabel={t("shopDashboard")} links={[
      { href: root + "/dashboard", label: t("shopDashboard"), icon: Store },
      { href: root + "/management", label: t("shopManagement"), icon: Settings },
    ]}>
      <div className="grid gap-6">
        <header><h1 className="page-title">{t("shopManagement")}</h1><p className="secondary-copy mt-2">{t("shopManagementIntro")}</p></header>
        {error && <p role="alert" className="text-error">{error}</p>}
        <LocationMap point={parseCoordinates(latitude, longitude)} onSelect={(point) => { setLatitude(String(point.latitude)); setLongitude(String(point.longitude)); }} />
        <form onSubmit={saveLocation} className="grid gap-4 rounded-panel border border-border bg-card p-5 sm:p-6">
          <div><h2 className="card-title">{locationText("shopLocation")}</h2><p className="mt-1 text-sm text-muted-foreground">{locationText("shopLocationHint")}</p></div>
          <Button type="button" variant="outline" onClick={useDevice}><Store aria-hidden size={18} />{locationText("useDevice")}</Button>
          <div className="grid gap-3 sm:grid-cols-2"><TextInput label={locationText("latitude")} inputMode="decimal" value={latitude} onChange={(e) => setLatitude(e.target.value)} required /><TextInput label={locationText("longitude")} inputMode="decimal" value={longitude} onChange={(e) => setLongitude(e.target.value)} required /></div>
          <Button type="submit" loading={busy}>{locationText("saveLocation")}</Button>
          {locationMessage && <p role="status">{locationMessage}</p>}
        </form>
        <form onSubmit={submit} className="grid gap-5 rounded-panel border border-border bg-card p-5 sm:p-6">
          <h2 className="card-title">{t("shopIdentity")}</h2>
          <TextInput label={t("shopName")} value={p.shopName} onChange={(e) => setProfile("shopName", e.target.value)} required />
          <TextInput label={t("contactNumber")} value={p.contactNumber} onChange={(e) => setProfile("contactNumber", e.target.value)} required />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextInput label={t("state")} value={p.state} onChange={(e) => setProfile("state", e.target.value)} required />
            <TextInput label={t("district")} value={p.district} onChange={(e) => setProfile("district", e.target.value)} required />
            <TextInput label={t("villageCity")} value={p.villageCity} onChange={(e) => setProfile("villageCity", e.target.value)} required />
            <TextInput label={t("pinCode")} value={p.pinCode} onChange={(e) => setProfile("pinCode", e.target.value)} required />
          </div>
          <TextInput label={t("address")} value={p.address} onChange={(e) => setProfile("address", e.target.value)} required />
          <h2 className="card-title">{t("openingHours")}</h2>
          <div className="grid gap-3">
            {days.map((day) => {
              const hour = s.openingHours.find((v) => v.day === day) ?? { day, open: "09:00", close: "18:00", closed: false };
              const update = (patch: Partial<(typeof s.openingHours)[number]>) => setData({ ...data, shop: { ...s, openingHours: days.map((d) => d === day ? { ...hour, ...patch } : s.openingHours.find((v) => v.day === d) ?? { day: d, open: "09:00", close: "18:00", closed: false }) } });
              return <div key={day} className="grid items-end gap-2 rounded-control border border-border p-3 sm:grid-cols-[7rem_1fr_1fr_auto]">
                <strong>{day === "MON" ? t("day_MON") : day === "TUE" ? t("day_TUE") : day === "WED" ? t("day_WED") : day === "THU" ? t("day_THU") : day === "FRI" ? t("day_FRI") : day === "SAT" ? t("day_SAT") : t("day_SUN")}</strong>
                <label className="field-label">{t("opens")}<input type="time" value={hour.open ?? ""} disabled={hour.closed} onChange={(e) => update({ open: e.target.value })} className="control mt-1" /></label>
                <label className="field-label">{t("closes")}<input type="time" value={hour.close ?? ""} disabled={hour.closed} onChange={(e) => update({ close: e.target.value })} className="control mt-1" /></label>
                <Checkbox label={t("closed")} checked={hour.closed} onChange={(e) => update({ closed: e.target.checked })} />
              </div>;
            })}
          </div>
          <h2 className="card-title">{t("shopServices")}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {["SEEDS","FERTILISERS","CROP_PROTECTION","TOOLS","IRRIGATION","PLANTS","ANIMAL_FEED","OTHER","CONSULTATION","DELIVERY"].map((category) =>
              <Checkbox key={category} label={category === "SEEDS" ? t("SEEDS") : category === "FERTILISERS" ? t("FERTILISERS") : category === "CROP_PROTECTION" ? t("CROP_PROTECTION") : category === "TOOLS" ? t("TOOLS") : category === "IRRIGATION" ? t("IRRIGATION") : category === "PLANTS" ? t("PLANTS") : category === "ANIMAL_FEED" ? t("ANIMAL_FEED") : category === "OTHER" ? t("OTHER") : category === "CONSULTATION" ? t("CONSULTATION") : t("DELIVERY")} checked={s.serviceCategories.includes(category)} onChange={(e) => setData({ ...data, shop: { ...s, serviceCategories: e.target.checked ? [...s.serviceCategories, category] : s.serviceCategories.filter((v) => v !== category) } })} />
            )}
          </div>
          <Select label={t("availability")} value={s.availability} onChange={(e) => setData({ ...data, shop: { ...s, availability: e.target.value as "AVAILABLE" | "LIMITED" | "UNAVAILABLE" } })}>
            <option value="AVAILABLE">{t("available")}</option><option value="LIMITED">{t("limited")}</option><option value="UNAVAILABLE">{t("unavailable")}</option>
          </Select>
          <Checkbox label={t("publicVisible")} checked={s.publicVisible} onChange={(e) => setData({ ...data, shop: { ...s, publicVisible: e.target.checked } })} disabled={p.businessVerificationStatus !== "VERIFIED"} />
          {p.businessVerificationStatus !== "VERIFIED" && <p className="caption">{t("visibilityRequiresVerified")}</p>}
          <p className="caption">{t("sensitiveChangeNote")}</p>
          <Button type="submit" loading={busy} mobileFull>{t("saveShop")}</Button>
        </form>
      </div>
    </DashboardLayout>
  );
}
