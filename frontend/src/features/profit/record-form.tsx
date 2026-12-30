"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { messages } from "@/config/messages";
import type { Locale } from "@/i18n/locales";
import { Button } from "@/components/ui/button";
import { TextInput, Select, Textarea } from "@/components/ui/forms";
import { ErrorState } from "@/components/ui/display";
import { AuthError } from "@/services/auth";
import { categories, code, DateField, today, useOperation, type Entry, type Store } from "./shared";
type Cycle = {
    id?: string;
    _id?: string;
    crop: string;
    parcelId: string;
    season: string;
};
export function RecordForm({ locale, store, farm, entry, onDone }: {
    locale: Locale;
    store: Store;
    farm: string;
    entry?: Entry;
    onDone: () => void;
}) {
    const t = messages[locale].profit, op = useOperation(locale), [kind, setKind] = useState(entry?.kind ?? "EXPENSE"), [category, setCategory] = useState(entry?.category ?? "SEEDS"), [date, setDate] = useState(entry?.date ?? today()), [amount, setAmount] = useState(entry?.amount ?? ""), [quantity, setQuantity] = useState(entry?.quantity ?? ""), [unit, setUnit] = useState(entry?.quantityUnit ?? "KG"), [rate, setRate] = useState(entry?.unitPrice ?? ""), [notes, setNotes] = useState(entry?.notes ?? ""), [parcel, setParcel] = useState(entry?.parcelId ?? ""), [crop, setCrop] = useState(entry?.cropId ?? ""), [cycle, setCycle] = useState(entry?.cropCycleId ?? ""), [options, setOptions] = useState<{
        parcels: {
            _id: string;
            name: string;
            farmId: string;
            status: string;
        }[];
        masters: {
            _id: string;
            en: string;
            hi: string;
        }[];
        items: Cycle[];
    }>({ parcels: [], masters: [], items: [] }), [cyclePage, setCyclePage] = useState(1), [more, setMore] = useState(false), [optionsError, setOptionsError] = useState(false), [revision, setRevision] = useState(0);
    const frozen = useRef<object | null>(null), requestId = useRef<string | null>(null), [uncertain, setUncertain] = useState(false);
    useEffect(() => { let live = true; setOptionsError(false); store.farms<typeof options & {
        more: boolean;
    }>(`/crops?farmId=${encodeURIComponent(farm)}&page=${cyclePage}`).then(v => { if (live) {
        setOptions(v);
        setMore(v.more);
    } }).catch(() => { if (live) {
        setOptions({ parcels: [], masters: [], items: [] });
        setOptionsError(true);
    } }); return () => { live = false; }; }, [store, farm, cyclePage, revision]);
    async function save(e: FormEvent) { e.preventDefault(); const result = await op.run(async () => { if (!requestId.current)
        requestId.current = crypto.randomUUID(); const body = frozen.current ?? { kind, category: kind === "REVENUE" ? "HARVEST_SALE" : category, date, notes, ...(kind === "EXPENSE" ? { amount } : { quantity, quantityUnit: unit, unitPrice: rate }), ...(entry ? { version: entry.version } : { requestId: requestId.current, farmId: farm, ...(parcel ? { parcelId: parcel } : {}), ...(crop ? { cropId: crop } : {}), ...(cycle ? { cropCycleId: cycle } : {}) }) }; frozen.current = body; try {
        return await store.profit<Entry>("/records" + (entry ? "/" + entry.id : ""), body, entry ? "PUT" : "POST");
    }
    catch (e) {
        if (e instanceof AuthError && e.status >= 400 && e.status < 500) {
            frozen.current = null;
            setUncertain(false);
        }
        else
            setUncertain(true);
        throw e;
    } }); if (result)
        onDone(); }
    return <form onSubmit={save} className="space-y-4"><p className="text-sm text-muted-foreground">{t.readOnly}</p>{optionsError && <ErrorState retry={{ label: t.retry, onClick: () => setRevision(n => n + 1) }}>{t.error}</ErrorState>}{op.error && <ErrorState>{op.error}</ErrorState>}{uncertain && <p role="status">{t.uncertain}</p>}<fieldset disabled={op.busy || uncertain} className="grid min-w-0 gap-3 sm:grid-cols-2"><Select label={t.kind} value={kind} disabled={Boolean(entry)} onChange={e => setKind(e.target.value)}><option value="EXPENSE">{t.expense}</option><option value="REVENUE">{t.revenue}</option></Select>{kind === "EXPENSE" && <Select label={t.category} value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option key={c} value={c}>{code(c, locale)}</option>)}</Select>}<DateField label={t.date} value={date} max={today()} required onChange={e => setDate(e.target.value)}/>{kind === "EXPENSE" ? <TextInput label={t.amount} inputMode="decimal" required value={amount} onChange={e => setAmount(e.target.value)}/> : <><TextInput label={t.quantity} inputMode="decimal" required value={quantity} onChange={e => setQuantity(e.target.value)}/><Select label={t.unit} value={unit} onChange={e => setUnit(e.target.value)}>{["KG", "QUINTAL", "TONNE"].map(u => <option key={u} value={u}>{code(u, locale)}</option>)}</Select><TextInput label={t.rate} inputMode="decimal" required value={rate} onChange={e => setRate(e.target.value)}/></>}
 {!entry && <><Select label={t.parcel} value={parcel} onChange={e => { setParcel(e.target.value); setCycle(""); }}><option value="">{t.none}</option>{options.parcels.filter(p => String(p.farmId) === farm && p.status === "ACTIVE").map(p => <option key={p._id} value={p._id}>{p.name}</option>)}</Select><Select label={t.crop} value={crop} onChange={e => { setCrop(e.target.value); setCycle(""); }}><option value="">{t.none}</option>{options.masters.map(c => <option key={c._id} value={c._id}>{c[locale]}</option>)}</Select><Select label={t.cycle} value={cycle} onChange={e => { const c = options.items.find(c => (c.id ?? c._id) === e.target.value); setCycle(e.target.value); if (c) {
        setParcel(String(c.parcelId));
        setCrop(c.crop);
    } }}><option value="">{t.none}</option>{options.items.filter(c => (!parcel || String(c.parcelId) === parcel) && (!crop || c.crop === crop)).map(c => <option key={c.id ?? c._id} value={c.id ?? c._id}>{c.crop} · {code(c.season, locale)} · {(c.id ?? c._id)?.slice(-6)}</option>)}</Select><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={cyclePage <= 1} onClick={() => setCyclePage(p => p - 1)}>{t.previous}</Button><Button type="button" variant="outline" disabled={!more} onClick={() => setCyclePage(p => p + 1)}>{t.next}</Button></div></>}
 <Textarea label={t.notes} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)}/></fieldset><Button type="submit" disabled={op.busy}>{uncertain ? t.retry : t.save}</Button></form>;
}
