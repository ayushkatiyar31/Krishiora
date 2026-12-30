"use client";
import { useEffect, useState, useRef } from "react";
import { House, Wallet } from "lucide-react";
import { messages } from "@/config/messages";
import type { Locale } from "@/i18n/locales";
import { RequireAccess } from "@/features/auth/access";
import { FarmReauthentication } from "@/features/farms/summary";
import { useSession } from "@/features/auth/session";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Select, TextInput, Checkbox } from "@/components/ui/forms";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/display";
import { ConfirmationDialog } from "@/components/ui/interactive";
import { RecordForm } from "./record-form";
import { BudgetForm, ScenarioForm, OutcomeView } from "./budget-form";
import { categories, code, DateField, inr, Panel, useOperation, type Store, type Entry, type Budget, type Outcome } from "./shared";
type Filters = {
    search: string;
    from: string;
    to: string;
    kind: string;
    category: string;
    archived: boolean;
};
type Audit = {
    version: number;
    action: string;
    at: string;
    before: {
        amount?: string;
        title?: string;
    } | null;
    after: {
        amount?: string;
        title?: string;
    };
};
export function ProfitPage({ locale }: {
    locale: Locale;
}) { return <RequireAccess locale={locale} permission="profit:manage:self">{u => u.scope === "regular" ? <Workspace key={`${u.id}:${locale}`} locale={locale}/> : <FarmReauthentication page/>}</RequireAccess>; }
function Workspace({ locale }: {
    locale: Locale;
}) { const t = messages[locale].profit, { store } = useSession(), [farms, setFarms] = useState<{
    id: string;
    name: string;
}[]>([]), [page, setPage] = useState(1), [total, setTotal] = useState(0), [farm, setFarm] = useState(""), [rev, setRev] = useState(0), [loading, setLoading] = useState(true), [failed, setFailed] = useState(false); useEffect(() => { let live = true; setLoading(true); setFailed(false); store.farms<{
    items: typeof farms;
    total: number;
}>(`?status=ACTIVE&page=${page}`).then(r => { if (live) {
    setFarms(r.items);
    setTotal(r.total);
    setLoading(false);
} }).catch(() => { if (live) {
    setLoading(false);
    setFailed(true);
} }); return () => { live = false; }; }, [store, page, rev]); return <DashboardLayout locale={locale} language={messages[locale].auth.language} links={[{ href: `/${locale}/farmer/dashboard`, label: messages[locale].auth.dashboard, icon: House }, { href: `/${locale}/farmer/profit`, label: t.title, icon: Wallet }]}><header><h1 className="page-title">{t.title}</h1><p className="mt-3">{t.intro}</p><p className="mt-3 text-sm text-muted-foreground">{t.notice}</p></header>{loading ? <Skeleton label={t.loading}/> : <Panel title={t.farm}><Select label={t.farm} value={farm} onChange={e => setFarm(e.target.value)}><option value="">{t.choose}</option>{farms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</Select>{failed ? <ErrorState>{t.error}</ErrorState> : !farms.length && <EmptyState>{t.empty}</EmptyState>}<div className="flex flex-wrap gap-3"><Button variant="outline" disabled={page <= 1} onClick={() => { setFarm(""); setPage(n => n - 1); }}>{t.previous}</Button><Button variant="outline" disabled={page * 12 >= total} onClick={() => { setFarm(""); setPage(n => n + 1); }}>{t.next}</Button><Button variant="outline" onClick={() => setRev(n => n + 1)}>{t.retry}</Button></div></Panel>}{farm && !failed && <FarmWorkspace key={farm} locale={locale} store={store} farm={farm}/>}</DashboardLayout>; }
function FarmWorkspace({ locale, store, farm }: {
    locale: Locale;
    store: Store;
    farm: string;
}) { const t = messages[locale].profit, [tab, setTab] = useState("records"); return <><nav aria-label={t.title} className="flex flex-wrap gap-3">{["records", "analytics", "budgets"].map(v => <Button key={v} variant={tab === v ? "primary" : "outline"} aria-pressed={tab === v} onClick={() => setTab(v)}>{t[v as "records" | "analytics" | "budgets"]}</Button>)}</nav>{tab === "records" ? <Records locale={locale} store={store} farm={farm}/> : tab === "analytics" ? <Analytics locale={locale} store={store} farm={farm}/> : <Budgets locale={locale} store={store} farm={farm}/>}</>; }
function Records({ locale, store, farm }: {
    locale: Locale;
    store: Store;
    farm: string;
}) {
    const t = messages[locale].profit, op = useOperation(locale), [filters, setFilters] = useState<Filters>({ search: "", from: "", to: "", kind: "", category: "", archived: false }), [applied, setApplied] = useState(filters), [page, setPage] = useState(1), [rev, setRev] = useState(0), [data, setData] = useState<{
        items: Entry[];
        more: boolean;
    }>(), [editor, setEditor] = useState<Entry | "new">(), [history, setHistory] = useState<{
        items: Audit[];
        more: boolean;
    }>(), [historyEntry, setHistoryEntry] = useState(""), [hp, setHp] = useState(1), [loading, setLoading] = useState(false), [historyError, setHistoryError] = useState(false);
    useEffect(() => { let live = true; setLoading(true); setData(undefined); const q = new URLSearchParams({ farmId: farm, page: String(page), pageSize: "10", archived: String(applied.archived), ...Object.fromEntries(Object.entries(applied).filter(([k, v]) => k !== "archived" && v).map(([k, v]) => [k, String(v)])) }); store.profit<typeof data>("/records?" + q).then(r => { if (live) {
        setData(r);
        setLoading(false);
    } }).catch(() => { if (live)
        setLoading(false); }); return () => { live = false; }; }, [store, farm, applied, page, rev]);
    useEffect(() => { if (!historyEntry)
        return; let live = true; setHistory(undefined); setHistoryError(false); store.profit<{
        items: Audit[];
        more: boolean;
    }>(`/records/${historyEntry}/history?page=${hp}`).then(v => { if (live)
        setHistory(v); }).catch(() => { if (live)
        setHistoryError(true); }); return () => { live = false; }; }, [store, historyEntry, hp, rev]);
    const refresh = () => { setEditor(undefined); setHistory(undefined); setHistoryEntry(""); setRev(n => n + 1); };
    return <Panel title={t.records}>{op.error && <ErrorState>{op.error}</ErrorState>}<form onSubmit={e => { e.preventDefault(); setPage(1); setApplied({ ...filters }); }} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><TextInput label={t.search} maxLength={100} value={filters.search} onChange={e => setFilters({ ...filters, search: e.target.value })}/><DateField label={t.from} value={filters.from} onChange={e => setFilters({ ...filters, from: e.target.value })}/><DateField label={t.to} value={filters.to} onChange={e => setFilters({ ...filters, to: e.target.value })}/><Select label={t.kind} value={filters.kind} onChange={e => setFilters({ ...filters, kind: e.target.value })}><option value="">{t.all}</option><option value="EXPENSE">{t.expense}</option><option value="REVENUE">{t.revenue}</option></Select><Select label={t.category} value={filters.category} onChange={e => setFilters({ ...filters, category: e.target.value })}><option value="">{t.all}</option>{[...categories, "HARVEST_SALE"].map(c => <option key={c} value={c}>{code(c, locale)}</option>)}</Select><Checkbox label={t.archived} checked={filters.archived} onChange={e => setFilters({ ...filters, archived: e.target.checked })}/><Button type="submit">{t.apply}</Button></form><div className="flex flex-wrap gap-3"><Button onClick={() => { setEditor("new"); setHistory(undefined); }}>{t.add}</Button><Button variant="outline" onClick={refresh}>{t.retry}</Button></div>
 {editor && <Panel title={editor === "new" ? t.add : t.edit}><RecordForm key={editor === "new" ? `new-${rev}` : `${editor.id}-${editor.version}`} locale={locale} store={store} farm={farm} entry={editor === "new" ? undefined : editor} onDone={refresh}/><Button variant="outline" onClick={() => setEditor(undefined)}>{t.cancel}</Button></Panel>}
 {loading && <Skeleton label={t.loading}/>} {!loading && !data && <ErrorState>{t.error}</ErrorState>}{data && !data.items.length && <EmptyState>{t.empty}</EmptyState>}{data?.items.map(r => <article key={r.id} className="grid gap-3 border-t border-border py-4 sm:grid-cols-[minmax(0,1fr)_auto]"><div><h3 className="card-title">{code(r.category, locale)}</h3><p>{r.date} · {r.kind === "EXPENSE" ? t.expense : t.revenue}</p><p className="mt-1 font-semibold">{inr(r.amount, locale)}</p>{r.quantity && <p>{r.quantity} {code(r.quantityUnit ?? "", locale)} × {inr(r.unitPrice, locale)}</p>}<p className="whitespace-pre-wrap break-words text-sm">{r.notes}</p></div><div className="flex min-w-0 flex-wrap items-center gap-2">{!r.archived && <><Button variant="outline" onClick={() => setEditor(r)}>{t.edit}</Button><ConfirmationDialog trigger={<Button variant="outline" disabled={op.busy}>{t.archive}</Button>} title={t.confirm} description={t.archiveNote} closeLabel={t.cancel} confirmLabel={t.archive} lang={locale} onConfirm={() => { void op.run(() => store.profit(`/records/${r.id}/archive`, { version: r.version })).then(v => { if (v)
        refresh(); }); }}/></>}<Button variant="outline" onClick={() => { setHistoryEntry(r.id); setHp(1); setHistory(undefined); }}>{t.history}</Button>{!r.archived && <Receipts locale={locale} store={store} entry={r} onDone={refresh}/>}</div></article>)}
 <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={page <= 1 || loading} onClick={() => setPage(n => n - 1)}>{t.previous}</Button><Button variant="outline" disabled={!data?.more || loading} onClick={() => setPage(n => n + 1)}>{t.next}</Button></div>{historyEntry && historyError && <ErrorState>{t.error}</ErrorState>}{historyEntry && !history && !historyError && <Skeleton label={t.loading}/>} {history && <Panel title={t.history}><AuditTable locale={locale} items={history.items}/><Pager locale={locale} page={hp} more={history.more} setPage={setHp}/></Panel>}</Panel>;
}
function Receipts({ locale, store, entry, onDone }: {
    locale: Locale;
    store: Store;
    entry: Entry;
    onDone: () => void;
}) { const t = messages[locale].profit, op = useOperation(locale), [file, setFile] = useState<File>(), urls = useRef<string[]>([]); useEffect(() => () => { urls.current.forEach(URL.revokeObjectURL); }, []); return <details className="min-w-0 max-w-full"><summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">{t.receipt}</summary><div className="grid min-w-0 max-w-xs gap-3 py-3">{op.error && <ErrorState>{op.error}</ErrorState>}<label className="grid min-w-0 gap-1"><span>{t.receipt}</span><input className="w-full min-w-0 max-w-full text-sm" type="file" accept="image/jpeg,image/png" onChange={e => setFile(e.target.files?.[0])}/></label><Button disabled={!file || op.busy} onClick={() => { void op.run(async () => { if (!file || file.size > 2097152 || !["image/jpeg", "image/png"].includes(file.type))
    throw new Error(); const data = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onerror = reject; r.onload = () => resolve(String(r.result)); r.readAsDataURL(file); }); return store.profit(`/records/${entry.id}/receipt`, { version: entry.version, receipt: data }, "PUT"); }).then(v => { if (v)
    onDone(); }); }}>{t.upload}</Button>{entry.hasReceipt && <><Button variant="outline" disabled={op.busy} onClick={() => { void op.run(() => store.profitReceipt(entry.id)).then(blob => { if (!blob)
    return; const u = URL.createObjectURL(blob); urls.current.push(u); const a = document.createElement("a"); a.href = u; a.download = "receipt.jpg"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }); }}>{t.download}</Button><Button variant="outline" disabled={op.busy} onClick={() => { void op.run(() => store.profit(`/records/${entry.id}/receipt`, { version: entry.version, receipt: null }, "PUT")).then(v => { if (v)
    onDone(); }); }}>{t.remove}</Button></>}</div></details>; }
type Metric = {
    key: string;
    expenseINR: string;
    revenueINR: string;
    netProfitLossINR: string | null;
    profitMarginPercent: {
        decimal: string;
    } | null;
    costPerAcreINR: {
        decimal: string;
    } | null;
    costPerKgYieldINR: {
        decimal: string;
    } | null;
    breakEvenSellingPriceINRPerKg: {
        decimal: string;
    } | null;
};
function Analytics({ locale, store, farm }: {
    locale: Locale;
    store: Store;
    farm: string;
}) { const t = messages[locale].profit, [group, setGroup] = useState("CROP"), [from, setFrom] = useState(""), [to, setTo] = useState(""), [query, setQuery] = useState(""), [page, setPage] = useState(1), [data, setData] = useState<{
    items: Metric[];
    more: boolean;
}>(), [summary, setSummary] = useState<Metric>(), [error, setError] = useState(false), [revision, setRevision] = useState(0), [cropNames, setCropNames] = useState<Record<string, string>>({}); useEffect(() => { let live = true; store.farms<{
    masters: {
        _id: string;
        en: string;
        hi: string;
    }[];
}>(`/crops?farmId=${farm}`).then(r => { if (live)
    setCropNames(Object.fromEntries(r.masters.map(m => [m._id, m[locale]]))); }).catch(() => undefined); return () => { live = false; }; }, [store, farm, locale]); useEffect(() => { let live = true; setData(undefined); setError(false); const q = `farmId=${farm}${query}&page=${page}&pageSize=10`; Promise.all([store.profit<{
        items: Metric[];
        more: boolean;
    }>(`/analytics?${q}&groupBy=${group}`), store.profit<{
        items: Metric[];
    }>(`/analytics?farmId=${farm}${query}&groupBy=FARM`)]).then(([r, s]) => { if (live) {
    setData(r);
    setSummary(s.items[0]);
} }).catch(() => { if (live)
    setError(true); }); return () => { live = false; }; }, [store, farm, query, group, page, revision]); return <Panel title={t.analytics}><p>{t.basis}</p><form className="grid gap-3 sm:grid-cols-3" onSubmit={e => { e.preventDefault(); setPage(1); setQuery((from ? `&from=${from}` : "") + (to ? `&to=${to}` : "")); setRevision(n => n + 1); }}><DateField label={t.from} value={from} onChange={e => setFrom(e.target.value)}/><DateField label={t.to} value={to} onChange={e => setTo(e.target.value)}/><Button type="submit">{t.apply}</Button></form>{error ? <ErrorState retry={{ label: t.retry, onClick: () => setRevision(n => n + 1) }}>{t.error}</ErrorState> : !data ? <Skeleton label={t.loading}/> : <><dl className="grid gap-4 sm:grid-cols-4">{[[t.expense, summary?.expenseINR], [t.revenue, summary?.revenueINR], [t.net, summary?.netProfitLossINR]].map(([label, v]) => <div key={label}><dt>{label}</dt><dd className="card-title">{inr(v, locale)}</dd></div>)}<div><dt>{t.margin}</dt><dd className="card-title">{summary?.profitMarginPercent ? summary.profitMarginPercent.decimal + "%" : t.unknown}</dd></div></dl><Select label={t.analytics} value={group} onChange={e => { setGroup(e.target.value); setPage(1); }}><option value="CROP">{t.cropProfit}</option><option value="CATEGORY">{t.categoryChart}</option><option value="MONTH">{t.monthly}</option></Select>{!data.items.length && <EmptyState>{t.empty}</EmptyState>}<FinanceBars locale={locale} items={data.items} names={cropNames}/>{data.items.map(r => <article key={r.key} className="border-t border-border py-3"><h3 className="font-semibold">{cropNames[r.key] ?? code(r.key, locale)}</h3><dl className="grid gap-3 sm:grid-cols-3">{[[t.expense, r.expenseINR], [t.revenue, r.revenueINR], [t.net, r.netProfitLossINR], [t.costAcre, r.costPerAcreINR?.decimal], [t.costYield, r.costPerKgYieldINR?.decimal], [t.breakEven, r.breakEvenSellingPriceINRPerKg?.decimal]].map(([label, v]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd>{inr(v, locale)}</dd></div>)}</dl></article>)}<Pager locale={locale} page={page} more={data.more} setPage={setPage}/></>}</Panel>; }
function FinanceBars({ locale, items, names }: {
    locale: Locale;
    items: Metric[];
    names: Record<string, string>;
}) { const t = messages[locale].profit, max = items.reduce((m, r) => [r.expenseINR, r.revenueINR].reduce((v, s) => { const n = BigInt(s.replace(".", "")); return n > v ? n : v; }, m), BigInt(1)); return <figure className="space-y-3"><figcaption className="font-semibold">{t.expense} / {t.revenue}</figcaption>{items.map(r => <div key={r.key} className="space-y-1"><p>{names[r.key] ?? code(r.key, locale)}</p>{[[t.expense, r.expenseINR], [t.revenue, r.revenueINR]].map(([label, v]) => <div key={label}><p className="text-sm">{label}: {inr(v, locale)}</p><div aria-hidden className="h-2 bg-muted"><div className={label === t.expense ? "h-2 bg-primary" : "h-2 bg-muted-foreground"} style={{ width: `${Number(BigInt(v!.replace(".", "")) * BigInt(10000) / max) / 100}%` }}/></div></div>)}</div>)}</figure>; }
type Detail = Budget & {
    actual: {
        remainingBudgetINR: string | null;
        actualExpenseINR: string;
        categoryComparisons: {
            category: string;
            plannedINR: string;
            recordedActualINR: string;
            remainingINR: string;
        }[];
        unplannedActualExpenses: {
            category: string;
            recordedActualINR: string;
        }[];
    };
    historicalMarket: {
        items: {
            commodity: string;
            variety: string;
            unit: string;
            modalPrice: number;
            reportingDate: string;
            source: string;
        }[];
    };
};
function Budgets({ locale, store, farm }: {
    locale: Locale;
    store: Store;
    farm: string;
}) {
    const t = messages[locale].profit, op = useOperation(locale), [data, setData] = useState<{
        items: Budget[];
        more: boolean;
    }>(), [page, setPage] = useState(1), [rev, setRev] = useState(0), [editing, setEditing] = useState<Budget | "new">(), [detail, setDetail] = useState<Detail>(), [archived, setArchived] = useState(false), [scenarios, setScenarios] = useState<{
        items: {
            _id: string;
            result: {
                budget: Budget;
                cases: (Outcome & {
                    label: string;
                })[];
            };
        }[];
        more: boolean;
    }>(), [hp, setHp] = useState(1), [loadFailed, setLoadFailed] = useState(false), [scenarioError, setScenarioError] = useState(false);
    useEffect(() => { let live = true; setData(undefined); setLoadFailed(false); store.profit<typeof data>(`/budgets?farmId=${farm}&page=${page}&archived=${archived}`).then(r => { if (live)
        setData(r); }).catch(() => { if (live)
        setLoadFailed(true); }); return () => { live = false; }; }, [store, farm, page, archived, rev]);
    useEffect(() => { if (!detail)
        return; let live = true; setScenarios(undefined); setScenarioError(false); store.profit<typeof scenarios>(`/budgets/${detail.id}/scenarios?page=${hp}`).then(v => { if (live)
        setScenarios(v); }).catch(() => { if (live)
        setScenarioError(true); }); return () => { live = false; }; }, [store, detail, hp]);
    const refresh = () => { setEditing(undefined); setDetail(undefined); setScenarios(undefined); setRev(n => n + 1); };
    return <Panel title={t.budgets}>{op.error && <ErrorState>{op.error}</ErrorState>}<p>{t.assumptionNotice}</p><div className="flex flex-wrap gap-3"><Button onClick={() => setEditing("new")}>{t.budgetNew}</Button><Button variant="outline" onClick={refresh}>{t.retry}</Button><Checkbox label={t.archived} checked={archived} onChange={e => { setArchived(e.target.checked); setPage(1); refresh(); }}/></div>{editing && <Panel title={editing === "new" ? t.budgetNew : t.edit}><BudgetForm key={editing === "new" ? `new-${rev}` : `${editing.id}-${editing.version}`} locale={locale} store={store} farm={farm} budget={editing === "new" ? undefined : editing} onDone={refresh}/><Button variant="outline" onClick={() => setEditing(undefined)}>{t.cancel}</Button></Panel>}
 {!data ? loadFailed ? <ErrorState>{t.error}</ErrorState> : <Skeleton label={t.loading}/> : !data.items.length ? <EmptyState>{t.empty}</EmptyState> : data.items.map(b => <article key={b.id} className="space-y-3 border-t border-border py-4"><h3 className="card-title">{b.title}</h3><p>{code(b.season, locale)} · {b.from} — {b.to}</p><OutcomeView locale={locale} value={b.estimates}/><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { void op.run(() => store.profit<Detail>(`/budgets/${b.id}`)).then(v => { if (v) {
        setDetail(v);
        setHp(1);
    } }); }}>{t.details}</Button>{!b.archived && <><Button variant="outline" onClick={() => setEditing(b)}>{t.edit}</Button><ConfirmationDialog trigger={<Button variant="outline" disabled={op.busy}>{t.archive}</Button>} title={t.confirm} description={t.archiveNote} closeLabel={t.cancel} confirmLabel={t.archive} lang={locale} onConfirm={() => { void op.run(() => store.profit(`/budgets/${b.id}/archive`, { version: b.version })).then(v => { if (v)
        refresh(); }); }}/></>}</div></article>)}<Pager locale={locale} page={page} more={data?.more ?? false} setPage={setPage}/>
 {detail && <Panel title={detail.title}><p>{t.actual}: {inr(detail.actual.actualExpenseINR, locale)}</p><p>{t.remaining}: {inr(detail.actual.remainingBudgetINR, locale)}</p>{detail.actual.categoryComparisons.map(c => <p key={c.category}>{code(c.category, locale)} · {t.planned}: {inr(c.plannedINR, locale)} · {t.actual}: {inr(c.recordedActualINR, locale)} · {t.remaining}: {inr(c.remainingINR, locale)}</p>)}{detail.actual.unplannedActualExpenses.map(c => <p key={c.category}>{code(c.category, locale)} · {t.actual}: {inr(c.recordedActualINR, locale)}</p>)}<Panel title={t.market}>{!detail.historicalMarket.items.length ? <p>{t.unknown}</p> : detail.historicalMarket.items.map((r, i) => <p key={i}>{r.commodity} · {r.variety} · {r.modalPrice} {r.unit} · {r.reportingDate} · {t.source}: {r.source}</p>)}</Panel>{!detail.archived && <ScenarioForm key={`${detail.id}-${detail.version}`} locale={locale} store={store} budget={detail} onDone={() => { void op.run(() => store.profit<Detail>(`/budgets/${detail.id}`)).then(v => { if (v) {
        setDetail(v);
        setRev(n => n + 1);
    } }); }}/>}<Panel title={t.scenarios}>{scenarioError ? <ErrorState>{t.error}</ErrorState> : !scenarios && <Skeleton label={t.loading}/>} {scenarios?.items.map(s => <article key={s._id} className="space-y-4 border-t border-border py-3"><h3 className="font-semibold">{s.result.budget.title} · {t.version} {s.result.budget.version}</h3>{s.result.cases.map(c => <section key={c.label}><h4 className="font-semibold">{c.label === "WORST" ? t.worst : c.label === "BASELINE" ? t.baseline : t.best}</h4><OutcomeView locale={locale} value={c}/></section>)}</article>)}{scenarios && !scenarios.items.length && <p>{t.empty}</p>}<Pager locale={locale} page={hp} more={scenarios?.more ?? false} setPage={setHp}/></Panel></Panel>}</Panel>;
}
function AuditTable({ locale, items }: {
    locale: Locale;
    items: Audit[];
}) { const t = messages[locale].profit; return <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">{t.history}</caption><thead><tr>{[t.version, t.action, t.date, t.amount].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{items.map(r => <tr key={r.version} className="border-t border-border"><td className="p-2">{r.version}</td><td className="p-2">{code(r.action, locale)}</td><td className="p-2">{r.at}</td><td className="p-2">{inr(r.before?.amount, locale)} → {inr(r.after.amount, locale)}</td></tr>)}</tbody></table></div>; }
function Pager({ locale, page, more, setPage }: {
    locale: Locale;
    page: number;
    more: boolean;
    setPage: (v: number) => void;
}) { const t = messages[locale].profit; return <div className="flex flex-wrap gap-3"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t.previous}</Button><span className="content-center">{page}</span><Button variant="outline" disabled={!more} onClick={() => setPage(page + 1)}>{t.next}</Button></div>; }
