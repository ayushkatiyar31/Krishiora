"use client";
import { useEffect, useState, type FormEvent } from "react";
import type { Locale } from "@/i18n/locales";
import { AdminDashboard } from "@/features/dashboard/admin-dashboard";
import { KrishioraLogo } from "@/components/brand";

type Copy = Record<string, string>;
type AdminSession = { id: string; authenticatedAt: string; expiresAt: string; lastActivityAt: string; current: boolean };
type AdminUser = { id: string; fullName: string; preferredLanguage: Locale; role: "ADMIN" };
async function request<T>(origin: string, path: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(origin + "/api/v1/admin-auth/" + path, {
    method, credentials: "include", cache: "no-store", redirect: "error",
    headers: body ? { "Content-Type": "application/json", "X-Krishiora-CSRF": "1" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? undefined : await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof data?.code === "string" ? data.code : "ADMIN_AUTH_UNAVAILABLE");
  return data as T;
}
function AdminLogin({ locale, apiOrigin, copy }: { locale: Locale; apiOrigin: string; copy: Copy }) {
  const [phone, setPhone] = useState(""), [password, setPassword] = useState(""), [totp, setTotp] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    let active = true;
    const dashboard = `/${locale}/admin/dashboard`;
    void request<{ user: AdminUser }>(apiOrigin, "me").then(() => { if (active) window.location.replace(dashboard); }).catch(async () => {
      try { await request(apiOrigin, "refresh", "POST", {}); await request(apiOrigin, "me"); if (active) window.location.replace(dashboard); }
      catch { if (active) setChecking(false); }
    });
    return () => { active = false; };
  }, [apiOrigin, locale]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setError("");
    try { await request(apiOrigin, "login", "POST", { phoneNumber: phone, password, totp }); window.location.replace(`/${locale}/admin/dashboard`); }
    catch (reason) { setError(reason instanceof Error && reason.message === "ADMIN_AUTH_UNAVAILABLE" ? copy.unavailable! : copy.failure!); setPassword(""); setTotp(""); setBusy(false); }
  }
  if (checking) return <main lang={locale} className="mx-auto grid min-h-dvh max-w-xl place-content-center p-6"><p role="status">{copy.loading}</p></main>;
  return <main lang={locale} className="mx-auto grid min-h-dvh w-full max-w-xl content-center gap-6 px-4 py-8 sm:px-8">
    <header className="flex items-center justify-between gap-4"><a href={`/${locale}`} className="inline-flex min-h-11 items-center"><KrishioraLogo locale={locale} className="w-40" /></a><a href={`/${locale === "hi" ? "en" : "hi"}/admin/login`} lang={locale === "hi" ? "en" : "hi"} className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-primary hover:underline">{locale === "hi" ? "English" : "हिन्दी"}</a></header>
    <section className="grid gap-5 border-y border-border bg-card py-7 sm:py-9">
      <div><p className="text-sm font-semibold uppercase tracking-wide text-primary">Krishiora · Admin</p><h1 className="mt-2 text-3xl font-bold text-foreground">{copy.title}</h1><p className="mt-2 text-muted-foreground">{copy.intro}</p></div>
      <form onSubmit={submit} className="grid gap-4">
        <label className="grid gap-1.5 font-semibold">{copy.phone}<input autoComplete="username" inputMode="tel" maxLength={40} required value={phone} onChange={(e) => setPhone(e.target.value)} className="min-h-12 rounded-control border border-border bg-background px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" /></label>
        <label className="grid gap-1.5 font-semibold">{copy.password}<input autoComplete="current-password" type="password" maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} className="min-h-12 rounded-control border border-border bg-background px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" /></label>
        <label className="grid gap-1.5 font-semibold">{copy.totp}<input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} minLength={6} required value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, "").slice(0, 6))} className="min-h-12 rounded-control border border-border bg-background px-3 font-mono tracking-[0.35em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" /></label>
        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        <button type="submit" disabled={busy} className="min-h-12 rounded-control bg-primary px-5 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60">{busy ? copy.busy : copy.submit}</button>
      </form>
      <a href={`/${locale}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">{copy.home}</a>
    </section>
  </main>;
}

function AdminGate({ locale, apiOrigin, copy, languageHref }: { locale: Locale; apiOrigin: string; copy: Copy; languageHref: string }) {
  const [user, setUser] = useState<AdminUser | null>(null), [sessions, setSessions] = useState<AdminSession[]>([]), [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [passwordMessage, setPasswordMessage] = useState("");
  const [currentPassword, setCurrentPassword] = useState(""), [newPassword, setNewPassword] = useState(""), [confirmPassword, setConfirmPassword] = useState(""), [totp, setTotp] = useState("");
  const loginHref = `/${locale}/admin/login`;
  useEffect(() => {
    let active = true;
    const restore = async () => {
      try {
        let identity: { user: AdminUser };
        try { identity = await request(apiOrigin, "me"); }
        catch { await request(apiOrigin, "refresh", "POST", {}); identity = await request(apiOrigin, "me"); }
        if (!identity.user || identity.user.role !== "ADMIN") throw new Error("denied");
        const result = await request<{ items: AdminSession[] }>(apiOrigin, "sessions");
        if (active) { setUser(identity.user); setSessions(result.items); setStatus("ready"); }
      } catch {
        if (active) window.location.replace(loginHref);
      }
    };
    void restore(); return () => { active = false; };
  }, [apiOrigin, loginHref]);
  async function refreshSessions() { const result = await request<{ items: AdminSession[] }>(apiOrigin, "sessions"); setSessions(result.items); }
  async function logout(all: boolean) {
    if (busy) return; setBusy(true); setError("");
    try { await request(apiOrigin, all ? "logout-all" : "logout", "POST", {}); window.location.replace(loginHref); }
    catch { setError(copy.sessionError!); setBusy(false); }
  }
  async function revoke(id: string) {
    if (busy) return; setBusy(true); setError("");
    try { await request(apiOrigin, "sessions/revoke", "POST", { sessionId: id }); await refreshSessions(); setBusy(false); }
    catch { setError(copy.sessionError!); setBusy(false); }
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setError(""); setPasswordMessage("");
    if (newPassword !== confirmPassword) { setError(copy.passwordMismatch!); return; }
    setBusy(true);
    try {
      await request(apiOrigin, "password", "POST", { currentPassword, newPassword, totp });
      setPasswordMessage(copy.passwordChanged!); setCurrentPassword(""); setNewPassword(""); setConfirmPassword(""); setTotp("");
      window.setTimeout(() => window.location.replace(loginHref), 700);
    } catch (reason) { setError(reason instanceof Error && reason.message === "ADMIN_PASSWORD_POLICY" ? copy.passwordHint! : copy.sessionError!); setCurrentPassword(""); setNewPassword(""); setConfirmPassword(""); setTotp(""); setBusy(false); }
  }
  if (status !== "ready" || !user) return <main lang={locale} className="mx-auto grid min-h-dvh max-w-4xl place-content-center gap-3 p-6"><p role="status">{copy.loading}</p></main>;
  return <div>
    <AdminDashboard locale={locale} languageHref={languageHref} sessions={sessions} copy={copy} onLogout={() => void logout(false)} onLogoutAll={() => void logout(true)} onRevoke={(id) => void revoke(id)} busy={busy} />
    <section className="mx-auto grid max-w-[92rem] gap-4 border-t border-border px-4 py-6 sm:px-6 xl:px-10" aria-labelledby="admin-password-title">
      <h2 id="admin-password-title" className="card-title">{copy.passwordChange}</h2>
      <form onSubmit={changePassword} className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 font-semibold">{copy.currentPassword}<input required type="password" autoComplete="current-password" maxLength={128} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="min-h-12 rounded-control border border-border bg-background px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" /></label>
        <label className="grid gap-1.5 font-semibold">{copy.totp}<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, "").slice(0, 6))} className="min-h-12 rounded-control border border-border bg-background px-3 font-mono tracking-[0.3em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" /></label>
        <label className="grid gap-1.5 font-semibold">{copy.newPassword}<input required type="password" autoComplete="new-password" minLength={14} maxLength={128} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="min-h-12 rounded-control border border-border bg-background px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" /><span className="text-sm font-normal text-muted-foreground">{copy.passwordHint}</span></label>
        <label className="grid gap-1.5 font-semibold">{copy.confirmPassword}<input required type="password" autoComplete="new-password" minLength={14} maxLength={128} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="min-h-12 rounded-control border border-border bg-background px-3 font-normal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" /></label>
        {error && <p role="alert" className="text-sm text-error sm:col-span-2">{error}</p>}
        {passwordMessage && <p role="status" className="text-sm text-primary sm:col-span-2">{passwordMessage}</p>}
        <button type="submit" disabled={busy} className="min-h-12 rounded-control bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 sm:col-span-2">{copy.savePassword}</button>
      </form>
    </section>
  </div>;
}

export function AdminAuthPage({ locale, apiOrigin, copy, mode, languageHref }: { locale: Locale; apiOrigin: string; copy: Copy; mode: "login" | "dashboard"; languageHref: string }) {
  return mode === "login" ? <AdminLogin locale={locale} apiOrigin={apiOrigin} copy={copy} /> : <AdminGate locale={locale} apiOrigin={apiOrigin} copy={copy} languageHref={languageHref} />;
}
