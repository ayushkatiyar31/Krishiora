"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { House, LandPlot } from "lucide-react";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { RequireAccess } from "@/features/auth/access";
import { FarmReauthentication } from "@/features/farms/summary";
import { useSession } from "@/features/auth/session";
import { messages } from "@/config/messages";
import type { Locale } from "@/i18n/locales";
import { AuthError } from "@/services/auth";
import { Button } from "@/components/ui/button";
import { Checkbox, Select } from "@/components/ui/forms";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/display";
import { ConfirmationDialog } from "@/components/ui/interactive";
import { Records, Panel } from "./records";
import { Scenarios } from "./scenarios";
import { checkSnapshots, checkCapabilities, checkConditions, type Capabilities, type Conditions, type Head, type Snapshots } from "./types";
export function TwinPage({ locale }: { locale: Locale }) { return <RequireAccess locale={locale} permission="twins:manage:self">{u => u.scope === "regular" ? <Workspace key={u.id} locale={locale} /> : <FarmReauthentication page />}</RequireAccess>; }
function Workspace({ locale }: { locale: Locale }) {
  const t = messages[locale].twin, { store } = useSession();
  const [farms, setFarms] = useState<{ id: string; name: string }[]>(), [farmId, setFarm] = useState(""), [farmPage, setFarmPage] = useState(1), [farmTotal, setFarmTotal] = useState(0), [revision, setRevision] = useState(0), [error, setError] = useState("");
  const fail = useCallback((e: unknown) => { setError(e instanceof AuthError && e.status === 409 ? t.conflict : e instanceof AuthError && e.status === 429 ? `${t.limited} (${e.retry}s)` : t.error); }, [t]);
  useEffect(() => { let live = true; store.farms<{ items: { id: string; name: string }[]; total: number }>(`?page=${farmPage}&status=ACTIVE`).then(v => { if (live) { if (!Array.isArray(v.items)) throw Error(); setFarms(v.items); setFarmTotal(v.total); } }).catch(e => { if (live) fail(e); }); return () => { live = false; }; }, [store, revision, farmPage, fail]);
  return <DashboardLayout locale={locale} language={t.language} links={[{ href: `/${locale}/farmer/dashboard`, label: t.dashboard, icon: House }, { href: `/${locale}/farmer/farms`, label: t.farms, icon: LandPlot }]}>
    <header className="rounded-panel bg-secondary p-5 sm:p-8"><h1 className="page-title">{t.title}</h1><p className="mt-2 max-w-3xl">{t.intro}</p><p className="mt-3 text-sm">{t.availability}</p></header>
    {error && <ErrorState retry={{ label: t.retry, onClick: () => { setError(""); setRevision(n => n + 1); } }}>{error}</ErrorState>}
    {!farms && !error && <Skeleton label={t.loading} />}
    {farms && !farms.length && <EmptyState><p>{t.empty}</p><Link className="text-primary underline" href={`/${locale}/farmer/farms`}>{t.farms}</Link></EmptyState>}
    {farms && farms.length > 0 && <Panel title={t.farm}><Select label={t.farm} value={farmId} onChange={e => { setFarm(e.target.value); setError(""); }}><option value="">{t.selectFarm}</option>{farms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</Select><div className="flex flex-wrap gap-3"><Button variant="outline" disabled={farmPage === 1} onClick={() => { setFarm(""); setFarmPage(p => p - 1); }}>{t.previous}</Button><Button variant="outline" disabled={farmPage * 12 >= farmTotal} onClick={() => { setFarm(""); setFarmPage(p => p + 1); }}>{t.next}</Button></div></Panel>}
    {farmId && <FarmWorkspace key={`${farmId}:${locale}`} locale={locale} farmId={farmId} />}
  </DashboardLayout>;
}
function FarmWorkspace({ locale, farmId }: { locale: Locale; farmId: string }) {
  const t = messages[locale].twin, { store } = useSession();
  const [head, setHead] = useState<Head | null>(), [snapshots, setSnapshots] = useState<Snapshots>(), [conditions, setConditions] = useState<Conditions>(), [capability, setCapability] = useState<Capabilities>();
  const [cropNames, setCropNames] = useState<Record<string, string>>({});
  const [snapshotVersion, setSnapshotVersion] = useState(""), [parcel, setParcel] = useState(""), [page, setPage] = useState(1), [revision, setRevision] = useState(0), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [consent, setConsent] = useState(false), [weather, setWeather] = useState(false), [selected, setSelected] = useState<string[]>([]), [choices, setChoices] = useState<{ id: string; createdAt: string }[]>([]);
  const alive = useRef(true), generation = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; generation.current++; }; }, []);
  const fail = useCallback((e: unknown) => { if (alive.current) setError(e instanceof AuthError && e.status === 409 ? t.conflict : e instanceof AuthError && e.status === 429 ? `${t.limited} (${e.retry}s)` : t.error); }, [t]);
  useEffect(() => { let live = true; store.farms<{ masters: { _id: string; hi: string; en: string }[] }>(`/crops?farmId=${farmId}`).then(v => { if (live && Array.isArray(v.masters)) setCropNames(Object.fromEntries(v.masters.map(c => [c._id, c[locale]]))); }).catch(e => { if (live) fail(e); }); return () => { live = false; }; }, [store, farmId, locale, fail]);
  useEffect(() => {
    const token = ++generation.current; let live = true;
    (async () => {
      setLoading(true); setConditions(undefined);
      try {
        const caps = checkCapabilities(await store.twin<Capabilities>("/simulation-capabilities")); if (live && token === generation.current) setCapability(caps);
        let h: Head | null; try { h = await store.twin<Head>(`/${farmId}/consent`); } catch (e) { if (e instanceof AuthError && e.message === "TWIN_NOT_FOUND") h = null; else throw e; }
        if (!live || token !== generation.current) return; setHead(h); setSnapshots(undefined);
        if (h?.state === "ACTIVE") {
          const result = checkSnapshots(await store.twin<Snapshots>(`/${farmId}/snapshots?page=${page}`));
          if (!live || token !== generation.current) return; setSnapshots(result);
        }
      } catch (e) { if (live && token === generation.current) fail(e); } finally { if (live && token === generation.current) setLoading(false); }
    })(); return () => { live = false; };
  }, [farmId, store, page, revision, fail]);
  const snapshot = snapshots?.items.find(s => String(s.version) === snapshotVersion) ?? snapshots?.items[0];
  useEffect(() => { let live = true; setConditions(undefined); if (snapshot) store.twin<Conditions>(`/${farmId}/conditions?lang=${locale}&snapshotVersion=${snapshot.version}`).then(v => { if (live) setConditions(checkConditions(v)); }).catch(e => { if (live) fail(e); }); return () => { live = false; }; }, [store, farmId, locale, snapshot, fail]);
  async function action(work: () => Promise<void>) { setBusy(true); setError(""); setNotice(""); try { await work(); if (alive.current) { setNotice(t.saved); setRevision(n => n + 1); } } catch (e) { if (alive.current) { fail(e); setNotice(t.uncertain); } } finally { if (alive.current) setBusy(false); } }
  return <>
    {error && <ErrorState retry={{ label: t.refresh, onClick: () => { setError(""); setRevision(n => n + 1); } }}>{error}</ErrorState>}
    <p role="status">{notice}</p>{loading && <Skeleton label={t.loading} />}
    {head !== undefined && <Panel title={t.consentTitle}>
      {head?.state !== "ACTIVE" && <p>{t.noTwin}</p>}<p>{t.healthConsent}</p><p className="text-sm">{t.permissionChange}</p>
      <Checkbox label={t.consent} checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} />
      <Checkbox label={t.weatherConsent} checked={weather} disabled={busy} onChange={e => { setWeather(e.target.checked); setConsent(false); }} />
      <Button variant="outline" disabled={busy} onClick={() => void action(async () => {
        const [assessments, images] = await Promise.all([store.cropHealth<{ items: { id: string; createdAt: string; state: string; imageIds: string[] }[] }>("/assessments?page=1"), store.cropHealth<{ items: { id: string; cropDetails: { farmId?: string } }[] }>("/images?page=1")]);
        const ids = new Set(images.items.filter(i => i.cropDetails.farmId === farmId).map(i => i.id)); if (alive.current) setChoices(assessments.items.filter(a => a.state === "COMPLETED" && a.imageIds.length && a.imageIds.every(id => ids.has(id))));
      })}>{t.loadHealth}</Button>
      {choices.map(a => <Checkbox key={a.id} label={`${t.assessment} · ${a.createdAt.slice(0, 10)} · ${a.id.slice(-6)}`} checked={selected.includes(a.id)} disabled={busy || (!selected.includes(a.id) && selected.length >= 10)} onChange={e => { setSelected(ids => e.target.checked ? [...ids, a.id] : ids.filter(id => id !== a.id)); setConsent(false); }} />)}
      <div className="flex flex-wrap gap-3"><Button disabled={!consent || busy || loading} onClick={() => { setConsent(false); void action(async () => { const body = { farmId, consent: true, consentVersion: "twin-data-2", weatherConsent: weather, assessmentIds: selected }; if (head) await store.twin(`/${farmId}/consent`, { ...body, version: head.version }); else await store.twin("/", body); setSelected([]); setChoices([]); }); }}>{head ? t.grant : t.create}</Button>
      {head?.state === "ACTIVE" && <><Button variant="outline" disabled={busy || loading} onClick={() => void action(async () => { await store.twin(`/${farmId}/sync`, { version: head.version }); })}>{t.sync}</Button><ConfirmationDialog lang={locale} title={t.revoke} description={t.confirmRevoke} closeLabel={t.cancel} confirmLabel={t.revoke} trigger={<Button variant="outline" disabled={busy || loading}>{t.revoke}</Button>} onConfirm={() => void action(async () => { await store.twin(`/${farmId}/revoke`, { version: head.version }); if (alive.current) { setSnapshots(undefined); setConditions(undefined); setChoices([]); setSelected([]); setConsent(false); setWeather(false); } })} /></>}</div><p className="text-sm">{t.notAdvice}</p>
    </Panel>}
    {head?.state === "ACTIVE" && !loading && !snapshot && <EmptyState>{t.syncNeeded}</EmptyState>}
    {snapshot && head?.state === "ACTIVE" && <>
      <Panel title={t.history}><div className="grid gap-3 sm:grid-cols-2"><Select label={t.snapshot} value={String(snapshot.version)} disabled={busy} onChange={e => { setSnapshotVersion(e.target.value); setParcel(""); }}>
        {snapshots?.items.map(s => <option key={s.version} value={s.version}>{t.snapshot} {s.version} · {s.data.capturedAt.slice(0, 10)}</option>)}</Select><Select label={t.parcel} value={parcel} onChange={e => setParcel(e.target.value)}><option value="">{t.allParcels}</option>{snapshot.data.parcels.map(p => <option key={String(p.id)} value={String(p.id)}>{String(p.name)}</option>)}</Select></div><div className="flex flex-wrap gap-3"><Button variant="outline" disabled={page === 1 || busy} onClick={() => { setSnapshotVersion(""); setPage(p => p - 1); }}>{t.previous}</Button><Button variant="outline" disabled={!snapshots || page * 10 >= snapshots.total || busy} onClick={() => { setSnapshotVersion(""); setPage(p => p + 1); }}>{t.next}</Button><Button variant="outline" disabled={busy || loading} onClick={() => setRevision(n => n + 1)}>{t.refresh}</Button></div></Panel>
      <Records locale={locale} snapshot={snapshot} conditions={conditions?.version === snapshot.version ? conditions : undefined} parcelId={parcel} cropNames={cropNames} />
      <Scenarios key={`${farmId}:${snapshot.version}`} locale={locale} farmId={farmId} snapshot={snapshot} capability={capability} disabled={busy || loading} fail={fail} cropNames={cropNames} />
    </>}
  </>;
}
