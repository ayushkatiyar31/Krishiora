"use client";

import { useEffect, useState, type FormEvent } from "react";
import { DashboardFrame } from "@/features/dashboard/dashboard-frame";
import { ShieldCheck, Search, Store } from "lucide-react";
import type { Locale } from "@/i18n/locales";

type Application = {
  id: string;
  status: string;
  legalName: string;
  registrationNumber?: string | null;
  gstNumber?: string | null;
  submittedAt?: string;
  reviewVersion: number;
  account?: { fullName?: string; phoneNumber?: string };
  profile?: { shopName?: string; ownerName?: string; state?: string; district?: string; villageCity?: string };
  licences: { type: string; number: string; authority: string; state: string; expiry: string }[];
  documents: { id: string; kind: string; filename: string; mimeType: string; size: number }[];
  reviewNote?: string | null;
  statusHistory?: { status: string; at: string; note?: string }[];
};

async function request<T>(origin: string, path: string, method = "GET", body?: object) {
  const response = await fetch(origin + path, {
    method,
    credentials: "include",
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json", "X-Krishiora-CSRF": "1" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? undefined : await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof data?.code === "string" ? data.code : "ADMIN_AUTH_UNAVAILABLE");
  return data as T;
}

const copy = {
  hi: {
    title: "खुदरा सत्यापन", loading: "जाँच हो रही है...", search: "खोजें", status: "स्थिति",
    pending: "समीक्षा बाकी", approved: "सत्यापित", rejected: "अस्वीकृत", corrections: "सुधार चाहिए",
    approve: "स्वीकृत करें", reject: "अस्वीकार करें", correctionsAction: "सुधार माँगें",
    reason: "कारण", reasonRequired: "अस्वीकृति या सुधार के लिए 5–500 अक्षर का कारण लिखें।",
    noItems: "कोई आवेदन नहीं मिला।", business: "कारोबार", licences: "लाइसेंस", documents: "दस्तावेज़",
    history: "सत्यापन इतिहास", selfApproval: "इस आवेदन पर कार्यवाही नहीं की जा सकती।",
  },
  en: {
    title: "Retailer verification", loading: "Checking access...", search: "Search", status: "Status",
    pending: "Pending", approved: "Verified", rejected: "Rejected", corrections: "Corrections required",
    approve: "Approve", reject: "Reject", correctionsAction: "Request corrections",
    reason: "Reason", reasonRequired: "Provide a 5–500 character reason for rejection or corrections.",
    noItems: "No applications found.", business: "Business", licences: "Licences", documents: "Documents",
    history: "Verification history", selfApproval: "No action can be taken on this application.",
  },
} as const;

export function RetailerVerifications({ locale, apiOrigin, languageHref }: { locale: Locale; apiOrigin: string; languageHref: string }) {
  const t = copy[locale];
  const [authorized, setAuthorized] = useState(false);
  const [items, setItems] = useState<Application[]>([]);
  const [status, setStatus] = useState("PENDING");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Application | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load(nextStatus = status, nextQuery = query) {
    const params = new URLSearchParams({ status: nextStatus });
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    const data = await request<{ items: Application[] }>(apiOrigin, "/api/v1/admin/retailer-verifications?" + params);
    setItems(data.items);
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const identity = await request<{ user: { role: string } }>(apiOrigin, "/api/v1/admin-auth/me");
        if (identity.user.role !== "ADMIN") throw new Error("denied");
        if (!active) return;
        setAuthorized(true);
        await load();
      } catch {
        if (active) window.location.replace(`/${locale}/admin/login`);
      }
    })();
    return () => { active = false };
  }, [apiOrigin, locale]);

  async function decide(event: FormEvent, decision: "APPROVE" | "REJECT" | "REQUEST_CORRECTIONS") {
    event.preventDefault();
    if (!selected) return;
    if (decision !== "APPROVE" && reason.trim().length < 5) { setError(t.reasonRequired); return; }
    setBusy(true); setError("");
    try {
      await request(apiOrigin, `/api/v1/admin/retailer-verifications/${selected.id}/decision`, "POST", { decision, reason: reason.trim(), reviewVersion: selected.reviewVersion });
      setSelected(null); setReason(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "ADMIN_AUTH_UNAVAILABLE"); }
    finally { setBusy(false); }
  }

  if (!authorized) return <main lang={locale} className="mx-auto grid min-h-dvh max-w-5xl place-content-center p-6"><p role="status">{t.loading}</p></main>;
  return (
    <DashboardFrame locale={locale} navigationLabel={t.title} links={[
      { href: `/${locale}/admin/dashboard`, label: locale === "hi" ? "डैशबोर्ड" : "Dashboard", icon: ShieldCheck },
      { href: `/${locale}/admin/retailer-verifications`, label: t.title, icon: Store },
    ]} actions={<a href={languageHref} className="min-h-11 rounded-control border border-primary px-4 py-2 font-semibold text-primary">{locale === "hi" ? "English" : "हिन्दी"}</a>}>
      <header><h1 className="page-title">{t.title}</h1></header>
      <div className="flex flex-wrap gap-3">
        <label className="field-label flex-1">{t.search}<input value={query} onChange={(e) => setQuery(e.target.value)} className="mt-2 block min-h-12 w-full rounded-control border border-input px-3" /></label>
        <label className="field-label">{t.status}<select value={status} onChange={(e) => { setStatus(e.target.value); setSelected(null); void load(e.target.value, query).catch((e) => setError(String(e))); }} className="mt-2 block min-h-12 rounded-control border border-input px-3">
          <option value="PENDING">{t.pending}</option><option value="VERIFIED">{t.approved}</option><option value="REJECTED">{t.rejected}</option><option value="NEEDS_RESUBMISSION">{t.corrections}</option>
        </select></label>
        <button type="button" className="mt-auto min-h-12 rounded-control bg-primary px-4 font-semibold text-primary-foreground" onClick={() => void load(status, query).catch((e) => setError(String(e)))}><Search aria-hidden size={18} className="inline" /> {t.search}</button>
      </div>
      {error && <p role="alert" className="text-error">{error}</p>}
      <div className="grid gap-3 lg:grid-cols-[18rem_1fr]">
        <ul className="grid content-start gap-2">
          {items.map((item) => <li key={item.id}><button type="button" onClick={() => { setSelected(item); setReason(""); setError(""); }} className="w-full rounded-panel border border-border bg-card p-4 text-left hover:border-primary"><strong>{item.profile?.shopName || item.legalName}</strong><span className="block text-sm text-muted-foreground">{item.legalName}</span></button></li>)}
          {!items.length && <li className="rounded-panel border border-border p-4 text-muted-foreground">{t.noItems}</li>}
        </ul>
        {selected && <ApplicationDetail application={selected} t={t} apiOrigin={apiOrigin} reason={reason} setReason={setReason} busy={busy} decide={decide} />}
      </div>
    </DashboardFrame>
  );
}

function ApplicationDetail({ application: a, t, apiOrigin, reason, setReason, busy, decide }: {
  application: Application; t: (typeof copy)[Locale]; apiOrigin: string; reason: string; setReason: (value: string) => void; busy: boolean;
  decide: (event: FormEvent, decision: "APPROVE" | "REJECT" | "REQUEST_CORRECTIONS") => void;
}) {
  return <article className="grid min-w-0 gap-5 rounded-panel border border-border bg-card p-4 sm:p-6">
    <section><h2 className="card-title">{t.business}</h2><dl className="mt-3 grid gap-2 sm:grid-cols-2"><dt>Legal name</dt><dd>{a.legalName}</dd><dt>Registration</dt><dd>{a.registrationNumber || "—"}</dd><dt>GST</dt><dd>{a.gstNumber || "—"}</dd><dt>Shop</dt><dd>{a.profile?.shopName || "—"}</dd></dl></section>
    <section><h2 className="card-title">{t.licences}</h2><ul className="mt-3 grid gap-2">{a.licences.map((licence, i) => <li key={i} className="rounded-control border border-border p-3">{licence.type}: {licence.number} · {licence.authority} · {licence.expiry}</li>)}</ul></section>
    <section><h2 className="card-title">{t.documents}</h2><ul className="mt-3 grid gap-3">{a.documents.map((document) => <li key={document.id} className="grid gap-2"><a className="font-semibold text-primary underline" target="_blank" rel="noreferrer" href={apiOrigin + `/api/v1/admin/retailer-verifications/${a.id}/documents/${document.id}`}>{document.filename}</a>{document.mimeType.startsWith("image/") ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img className="max-h-96 max-w-full object-contain" src={apiOrigin + `/api/v1/admin/retailer-verifications/${a.id}/documents/${document.id}`} alt={document.filename} />
    ) : <iframe title={document.filename} className="h-96 w-full border border-border" src={apiOrigin + `/api/v1/admin/retailer-verifications/${a.id}/documents/${document.id}`} />}</li>)}</ul></section>
    <section><h2 className="card-title">{t.history}</h2><ul className="mt-3 grid gap-2">{a.statusHistory?.map((entry, i) => <li key={i}>{entry.status} · {new Date(entry.at).toLocaleString()} {entry.note ? `— ${entry.note}` : ""}</li>)}</ul></section>
    {a.status === "PENDING" && <form className="grid gap-3" onSubmit={(event) => decide(event, "APPROVE")}>
      <label className="field-label">{t.reason}<textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="mt-2 block min-h-24 w-full rounded-control border border-input p-3" /></label>
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} type="submit" className="min-h-11 rounded-control bg-primary px-4 font-semibold text-primary-foreground">{t.approve}</button>
        <button disabled={busy} type="button" onClick={(event) => decide(event as unknown as FormEvent, "REJECT")} className="min-h-11 rounded-control border border-error px-4 font-semibold text-error">{t.reject}</button>
        <button disabled={busy} type="button" onClick={(event) => decide(event as unknown as FormEvent, "REQUEST_CORRECTIONS")} className="min-h-11 rounded-control border border-border px-4 font-semibold">{t.correctionsAction}</button>
      </div>
    </form>}
  </article>;
}
