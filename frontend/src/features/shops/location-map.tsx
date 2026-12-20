"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/forms";
import { validCoordinates, type Point } from "./coordinates";
import "leaflet/dist/leaflet.css";

export function LocationMap({ point, onSelect }: { point: Point | null; onSelect?: (point: Point) => void }) {
  const t = useTranslations("shops");
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<{ label: string; point: Point }[]>([]);
  const container = useRef<HTMLDivElement>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const lastSearch = useRef(0);
  useEffect(() => {
    if (!enabled || !container.current) return;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    import("leaflet").then((L) => {
      if (disposed || !container.current) return;
      const map = L.map(container.current, { scrollWheelZoom: false, zoomControl: false }).setView(point ? [point.latitude, point.longitude] : [23, 79], point ? 14 : 5);
      L.control.zoom({ zoomInTitle: t("zoomIn"), zoomOutTitle: t("zoomOut") }).addTo(map);
      const tiles = L.tileLayer(process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19, referrerPolicy: "strict-origin-when-cross-origin",
      }).addTo(map);
      const timer = setTimeout(() => setFailed(true), 12000);
      let tileFailed = false;
      tiles.on("loading", () => { tileFailed = false; });
      tiles.on("load", () => { clearTimeout(timer); setFailed(tileFailed); });
      tiles.on("tileerror", () => { tileFailed = true; setFailed(true); });
      if (point) L.circleMarker([point.latitude, point.longitude], { radius: 10 }).addTo(map);
      if (select.current) map.on("click", (event: import("leaflet").LeafletMouseEvent) => {
        if (validCoordinates(event.latlng.lat, event.latlng.lng)) select.current?.({ latitude: event.latlng.lat, longitude: event.latlng.lng });
      });
      cleanup = () => { clearTimeout(timer); map.remove(); };
    }).catch(() => setFailed(true));
    return () => { disposed = true; cleanup?.(); };
  }, [enabled, point?.latitude, point?.longitude, t]);
  async function search() {
    if (busy || query.trim().length < 3 || Date.now() - lastSearch.current < 1500) return;
    lastSearch.current = Date.now();
    setBusy(true); setFailed(false); setResults([]);
    try {
      const url = new URL(process.env.NEXT_PUBLIC_GEOCODER_URL || "https://photon.komoot.io/api/");
      url.searchParams.set("q", query.trim()); url.searchParams.set("limit", "5");
      const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!Array.isArray(data.features)) throw Error();
      const matches: { label: string; point: Point }[] = [];
      for (const item of data.features.slice(0, 5)) {
        const [longitude, latitude] = item.geometry?.coordinates ?? [];
        if (!validCoordinates(latitude, longitude)) continue;
        const label = [item.properties?.name, item.properties?.city, item.properties?.state, item.properties?.country].filter((value) => typeof value === "string").join(", ");
        if (label) matches.push({ label, point: { latitude, longitude } });
      }
      setResults(matches);
      if (!matches.length) setFailed(true);
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  return <section className="grid gap-3" aria-label={t("map")}>
    <p className="text-sm text-muted-foreground">{t("mapPrivacy")}</p>
    {onSelect && <><TextInput label={t("addressSearch")} value={query} maxLength={200} onChange={(event) => setQuery(event.target.value)} /><Button type="button" onClick={search} loading={busy} disabled={query.trim().length < 3}>{t("searchAddress")}</Button><ul>{results.map((item, index) => <li key={index}><Button type="button" variant="ghost" onClick={() => { onSelect(item.point); setResults([]); }}>{item.label}</Button></li>)}</ul></>}
    <Button type="button" variant="outline" onClick={() => { setFailed(false); setEnabled(!enabled); }}>{t(enabled ? "hideMap" : "loadMap")}</Button>
    {enabled && <><div ref={container} role="region" aria-label={t("map")} className="relative z-0 h-80 w-full rounded-control border border-border [&_.leaflet-control-zoom_a]:!h-11 [&_.leaflet-control-zoom_a]:!w-11 [&_.leaflet-control-zoom_a]:!leading-[44px]" />{onSelect && <p>{t("pickHint")}</p>}</>}
    {failed && <p role="status">{t("mapError")}</p>}
  </section>;
}
