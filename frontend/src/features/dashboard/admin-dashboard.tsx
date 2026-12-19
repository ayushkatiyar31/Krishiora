import {
  Users,
  Store,
  UserRoundCog,
  Wheat,
  GraduationCap,
  ShieldCheck,
  Blocks,
  Settings,
  ChartColumn,
  ScrollText,
  Languages,
  ServerCog,
  Shield,
} from "lucide-react";
import { DashboardFrame } from "./dashboard-frame";
import { Badge } from "@/components/ui/display";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/interactive";
import { messages, languageLabels } from "@/config/messages";
import type { Locale } from "@/i18n/locales";
import hi from "../../../messages/admin/hi.json";
import en from "../../../messages/admin/en.json";

type AdminSession = { id: string; authenticatedAt: string; expiresAt: string; lastActivityAt: string; current: boolean };

const sections = [
  {
    id: "people",
    icon: Users,
    items: [
      ["users", UserRoundCog],
      ["farmers", Wheat],
      ["retailers", Store],
      ["experts", GraduationCap],
    ],
  },
  {
    id: "operations",
    icon: Blocks,
    items: [
      ["verification", ShieldCheck],
      ["services", Blocks],
    ],
  },
  {
    id: "platform",
    icon: ServerCog,
    items: [
      ["audit", ScrollText],
      ["analytics", ChartColumn],
      ["settings", Settings],
    ],
  },
] as const;

// Presentation only. The closed application route never imports this component.
export function AdminDashboard({
  locale,
  languageHref,
  sessions = [],
  copy: securityCopy = {},
  onLogout,
  onLogoutAll,
  onRevoke,
  busy = false,
}: {
  locale: Locale;
  languageHref: string;
  sessions?: AdminSession[];
  copy?: Record<string, string>;
  onLogout?: () => void;
  onLogoutAll?: () => void;
  onRevoke?: (id: string) => void;
  busy?: boolean;
}) {
  const copy = { hi, en }[locale],
    other = locale === "hi" ? "en" : "hi";
  const { landing, ui } = messages[locale];
  return (
    <DashboardFrame
      locale={locale}
      navigationLabel={copy.title}
      links={sections.map(({ id, icon }) => ({
        href: "#" + id,
        label: copy[id],
        icon,
      }))}
      actions={
        <div role="group" aria-label={ui.language} className="flex flex-wrap items-center gap-2">
          <a
            href={languageHref}
            lang={other}
            hrefLang={other}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-primary px-4 font-semibold text-primary hover:bg-secondary"
          >
            <Languages aria-hidden size={18} />
            {languageLabels[other]}
          </a>
          {onLogout && <button type="button" disabled={busy} onClick={onLogout} className="min-h-11 rounded-control border border-border px-3 font-semibold text-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60">{securityCopy.logout ?? "Sign out"}</button>}
        </div>
      }
    >
      <div className="flex items-start gap-4 rounded-panel bg-primary p-5 text-primary-foreground sm:p-8">
        <Shield
          aria-hidden
          className="hidden shrink-0 text-leaf sm:block"
          size={40}
        />
        <div>
          <h1 className="section-title">{copy.title}</h1>
          <p className="mt-2 max-w-prose">{copy.notice}</p>
        </div>
      </div>
      {sections.map(({ id, items }) => (
        <section id={id} key={id} aria-labelledby={id + "-title"} tabIndex={-1}>
          <h2 id={id + "-title"} className="card-title mb-3">
            {copy[id]}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {items.map(([key, Icon]) => (
              <li
                key={key}
                className="flex min-w-0 items-start gap-3 rounded-panel border border-border bg-card p-4 sm:p-5"
              >
                <span className="rounded-control bg-secondary p-2 text-primary">
                  <Icon aria-hidden size={22} />
                </span>
                <div className="min-w-0">
                  {key === "verification" ? (
                    <h3 className="text-lg font-semibold"><a className="text-primary underline" href={`/${locale}/admin/retailer-verifications`}>{copy[key]}</a></h3>
                  ) : (
                    <h3 className="text-lg font-semibold">{copy[key]}</h3>
                  )}
                  <p className="secondary-copy mb-3 mt-1">
                    {copy[`${key}Note`]}
                  </p>
                  {key === "verification" ? null : <Badge>{landing.upcoming}</Badge>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section aria-labelledby="admin-sessions-title" className="grid gap-4 border-t border-border pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="admin-sessions-title" className="card-title">{securityCopy.sessions ?? "Privileged sessions"}</h2>
          {onLogoutAll && <ConfirmationDialog lang={locale} title={securityCopy.confirmLogoutTitle ?? "Sign out all administrator sessions?"} description={securityCopy.confirmLogoutDetail ?? "Every privileged browser session will be revoked."} closeLabel={securityCopy.cancel ?? "Cancel"} confirmLabel={securityCopy.logoutAll ?? "Sign out all sessions"} onConfirm={onLogoutAll} trigger={<Button variant="outline" disabled={busy} className="border-error text-error hover:bg-error/5">{securityCopy.logoutAll ?? "Sign out all sessions"}</Button>} />}
        </div>
        <ul className="divide-y divide-border border-y border-border">
          {sessions.map((session) => {
            const date = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
            return <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold">{session.current ? (securityCopy.sessionCurrent ?? "This session") : (securityCopy.sessionCreated ?? "Signed in {date}").replace("{date}", date.format(new Date(session.authenticatedAt)))}</p>
                <p className="text-sm text-muted-foreground">{(securityCopy.sessionLastActive ?? "Last active {date}").replace("{date}", date.format(new Date(session.lastActivityAt)))}</p>
              </div>
              {!session.current && onRevoke && <button type="button" disabled={busy} onClick={() => onRevoke(session.id)} className="min-h-10 rounded-control px-3 font-semibold text-error hover:bg-error/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error disabled:opacity-60">{securityCopy.revoke ?? "Revoke session"}</button>}
            </li>;
          })}
          {!sessions.length && <li className="py-3 text-sm text-muted-foreground">—</li>}
        </ul>
      </section>
    </DashboardFrame>
  );
}
