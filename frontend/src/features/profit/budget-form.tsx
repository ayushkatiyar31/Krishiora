"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { messages } from "@/config/messages";
import { Button } from "@/components/ui/button";
import { TextInput, Select } from "@/components/ui/forms";
import { ErrorState } from "@/components/ui/display";
import { AuthError } from "@/services/auth";
import type { Locale } from "@/i18n/locales";
import { categories, code, DateField, inr, today, useOperation, Panel, type Store, type Budget, type Assumptions, type Outcome } from "./shared";
type Draft = {
    expenses: Record<string, string>;
    quantity: string;
    unit: string;
    price: string;
};
const scaled = (v: number | null, s: number) => { if (v === null)
    return ""; const n = BigInt(v), d = BigInt(10) ** BigInt(s); return `${n / d}.${String(n % d).padStart(s, "0")}`; };
const draft = (a?: Assumptions): Draft => ({ expenses: Object.fromEntries(categories.map(c => [c, a?.expenses.find(e => e.category === c) ? scaled(a.expenses.find(e => e.category === c)!.amountPaise, 2) : ""])), quantity: a ? scaled(a.yieldMilli, 3) : "", unit: a?.yieldUnit ?? a?.priceUnit ?? "KG", price: a ? scaled(a.pricePaise, 2) : "" });
const payload = (d: Draft) => ({ expenses: categories.filter(c => d.expenses[c] !== "").map(category => ({ category, amount: d.expenses[category] })), ...(d.quantity ? { expectedYield: { quantity: d.quantity, unit: d.unit } } : {}), ...(d.price ? { assumedPrice: { amount: d.price, unit: d.unit } } : {}) });
function AssumptionFields({ locale, value, onChange }: {
    locale: Locale;
    value: Draft;
    onChange: (d: Draft) => void;
}) { const t = messages[locale].profit; return <><p className="sm:col-span-2 text-sm">{t.planned}</p>{categories.map(c => <TextInput key={c} label={code(c, locale)} inputMode="decimal" value={value.expenses[c]} onChange={e => onChange({ ...value, expenses: { ...value.expenses, [c]: e.target.value } })}/>)}<TextInput label={t.yield} inputMode="decimal" value={value.quantity} onChange={e => onChange({ ...value, quantity: e.target.value })}/><Select label={t.unit} value={value.unit} onChange={e => onChange({ ...value, unit: e.target.value })}>{["KG", "QUINTAL", "TONNE"].map(c => <option key={c} value={c}>{code(c, locale)}</option>)}</Select><TextInput label={t.price} inputMode="decimal" value={value.price} onChange={e => onChange({ ...value, price: e.target.value })}/></>; }
export function BudgetForm({ locale, store, farm, budget, onDone }: {
    locale: Locale;
    store: Store;
    farm: string;
    budget?: Budget;
    onDone: () => void;
}) {
    const t = messages[locale].profit, op = useOperation(locale), [title, setTitle] = useState(budget?.title ?? ""), [from, setFrom] = useState(budget?.from ?? today()), [to, setTo] = useState(budget?.to ?? today()), [crop, setCrop] = useState(budget?.cropId ?? ""), [season, setSeason] = useState(budget?.season ?? "RABI"), [assumed, setAssumed] = useState(() => draft(budget?.assumptions)), [masters, setMasters] = useState<{
        _id: string;
        en: string;
        hi: string;
    }[]>([]), [uncertain, setUncertain] = useState(false), [mastersError, setMastersError] = useState(false), [revision, setRevision] = useState(0), frozen = useRef<object | null>(null), uuid = useRef<string | null>(null);
    useEffect(() => { let live = true; setMastersError(false); store.farms<{
        masters: typeof masters;
    }>(`/crops?farmId=${farm}`).then(v => { if (live)
        setMasters(v.masters); }).catch(() => { if (live)
        setMastersError(true); }); return () => { live = false; }; }, [store, farm, revision]);
    async function submit(e: FormEvent) { e.preventDefault(); const r = await op.run(async () => { uuid.current ??= crypto.randomUUID(); const body = frozen.current ?? { title, from, to, assumptions: payload(assumed), ...(budget ? { version: budget.version } : { requestId: uuid.current, farmId: farm, cropId: crop, season }) }; frozen.current = body; try {
        return await store.profit<Budget>("/budgets" + (budget ? "/" + budget.id : ""), body, budget ? "PUT" : "POST");
    }
    catch (e) {
        if (e instanceof AuthError && e.status >= 400 && e.status < 500) {
            frozen.current = null;
            setUncertain(false);
        }
        else
            setUncertain(true);
        throw e;
    } }); if (r)
        onDone(); }
    return <form onSubmit={submit} className="space-y-4">{mastersError && <ErrorState retry={{ label: t.retry, onClick: () => setRevision(n => n + 1) }}>{t.error}</ErrorState>}{op.error && <ErrorState>{op.error}</ErrorState>}{uncertain && <p role="status">{t.uncertain}</p>}<fieldset disabled={op.busy || uncertain} className="grid min-w-0 gap-3 sm:grid-cols-2"><TextInput label={t.budgetName} required maxLength={100} value={title} onChange={e => setTitle(e.target.value)}/><Select label={t.crop} required disabled={Boolean(budget)} value={crop} onChange={e => setCrop(e.target.value)}><option value="">{t.choose}</option>{masters.map(c => <option key={c._id} value={c._id}>{c[locale]}</option>)}</Select><Select label={t.season} disabled={Boolean(budget)} value={season} onChange={e => setSeason(e.target.value)}>{["KHARIF", "RABI", "ZAID", "OTHER"].map(c => <option key={c} value={c}>{code(c, locale)}</option>)}</Select><DateField label={t.from} required value={from} onChange={e => setFrom(e.target.value)}/><DateField label={t.to} required value={to} onChange={e => setTo(e.target.value)}/><AssumptionFields locale={locale} value={assumed} onChange={setAssumed}/></fieldset><Button type="submit" disabled={op.busy}>{uncertain ? t.retry : t.save}</Button></form>;
}
export function OutcomeView({ locale, value }: {
    locale: Locale;
    value: Outcome;
}) { const t = messages[locale].profit; return <dl className="grid gap-3 sm:grid-cols-2">{[[t.planned, value.estimatedExpenseINR], [t.hypRevenue, value.hypotheticalRevenueINR], [t.hypNet, value.hypotheticalNetINR], [t.breakEven, value.breakEven?.priceINR]].map(([label, v]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="font-semibold">{inr(v, locale)} {label === t.breakEven && value.breakEven ? `/ ${code(value.breakEven.unit, locale)}` : ""}</dd></div>)}</dl>; }
export function ScenarioForm({ locale, store, budget, onDone }: {
    locale: Locale;
    store: Store;
    budget: Budget;
    onDone: () => void;
}) { const t = messages[locale].profit, op = useOperation(locale), [cases, setCases] = useState({ WORST: draft(), BASELINE: draft(), BEST: draft() }), [uncertain, setUncertain] = useState(false), frozen = useRef<object | null>(null), uuid = useRef<string | null>(null); async function submit(e: FormEvent) { e.preventDefault(); const r = await op.run(async () => { uuid.current ??= crypto.randomUUID(); const body = frozen.current ?? { version: budget.version, requestId: uuid.current, cases: Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, payload(v)])) }; frozen.current = body; try {
    return await store.profit("/budgets/" + budget.id + "/scenarios", body);
}
catch (e) {
    if (e instanceof AuthError && e.status >= 400 && e.status < 500) {
        frozen.current = null;
        setUncertain(false);
    }
    else
        setUncertain(true);
    throw e;
} }); if (r)
    onDone(); } return <Panel title={t.scenario}><p>{t.assumptionNotice}</p>{op.error && <ErrorState>{op.error}</ErrorState>}{uncertain && <p>{t.uncertain}</p>}<form onSubmit={submit} className="space-y-4">{(["WORST", "BASELINE", "BEST"] as const).map(k => <fieldset key={k} disabled={op.busy || uncertain} className="grid gap-3 rounded-panel border border-border p-4 sm:grid-cols-2"><legend className="px-2 font-semibold">{k === "WORST" ? t.worst : k === "BASELINE" ? t.baseline : t.best}</legend><AssumptionFields locale={locale} value={cases[k]} onChange={v => setCases({ ...cases, [k]: v })}/></fieldset>)}<Button type="submit" disabled={op.busy}>{uncertain ? t.retry : t.save}</Button></form></Panel>; }
