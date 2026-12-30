"use client";
import { formatINR } from "./money";
import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { messages } from "@/config/messages";
import type { Locale } from "@/i18n/locales";
import { AuthError } from "@/services/auth";
import type { useSession } from "@/features/auth/session";
export type Store = ReturnType<typeof useSession>["store"];
export const categories = ["SEEDS", "FERTILIZERS", "LABOUR", "IRRIGATION", "MACHINERY", "TRANSPORTATION", "OTHER"] as const;
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export function inr(value: string | null | undefined, locale: Locale) { return formatINR(value, locale, messages[locale].profit.unknown); }
export function code(value: string, locale: Locale) { return (messages[locale].profit.codes as Record<string, string>)[value] ?? value; }
export function DateField({ label, ...p }: {
    label: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) { return <label className="grid min-w-0 gap-1"><span className="field-label">{label}</span><input className="control min-w-0 w-full" type="date" {...p}/></label>; }
export type Entry = {
    id: string;
    farmId: string;
    parcelId: string | null;
    cropId: string | null;
    cropCycleId: string | null;
    kind: string;
    category: string;
    date: string;
    notes: string;
    amount: string;
    quantity: string | null;
    quantityUnit: string | null;
    unitPrice: string | null;
    version: number;
    archived: boolean;
    hasReceipt: boolean;
};
export type Budget = {
    id: string;
    title: string;
    farmId: string;
    cropId: string;
    cropCycleId: string | null;
    season: string;
    from: string;
    to: string;
    version: number;
    archived: boolean;
    assumptions: Assumptions;
    estimates: Outcome;
};
export type Assumptions = {
    expenses: {
        category: string;
        amountPaise: number;
    }[];
    yieldMilli: number | null;
    yieldUnit: string | null;
    pricePaise: number | null;
    priceUnit: string | null;
};
export type Outcome = {
    estimatedExpenseINR: string | null;
    hypotheticalRevenueINR: string | null;
    hypotheticalNetINR: string | null;
    breakEven: {
        priceINR: string;
        unit: string;
    } | null;
};
export function useOperation(locale: Locale) { const t = messages[locale].profit, [busy, setBusy] = useState(false), [error, setError] = useState(""), live = useRef(true); useEffect(() => { live.current = true; return () => { live.current = false; }; }, []); async function run<T>(fn: () => Promise<T>) { setBusy(true); setError(""); try {
    const result = await fn();
    return live.current ? result : undefined;
}
catch (e) {
    if (live.current)
        setError(e instanceof AuthError ? e.status === 409 ? t.conflict : e.status === 400 ? t.invalid : e.message === "PROFIT_RECEIPTS_UNAVAILABLE" ? t.storage : t.error : t.error);
    return undefined;
}
finally {
    if (live.current)
        setBusy(false);
} } return { busy, error, run }; }
export function Panel({ title, children }: {
    title: string;
    children: React.ReactNode;
}) { return <section className="min-w-0 space-y-4 border-t border-border py-5"><h2 className="section-title">{title}</h2>{children}</section>; }
