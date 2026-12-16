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
import { messages, languageLabels } from "@/config/messages";
import type { Locale } from "@/i18n/locales";
import hi from "../../../messages/admin/hi.json";
import en from "../../../messages/admin/en.json";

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
}: {
  locale: Locale;
  languageHref: string;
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
        <div role="group" aria-label={ui.language}>
          <a
            href={languageHref}
            lang={other}
            hrefLang={other}
            className="gap-2 rounded-full border border-primary px-4 font-semibold text-primary hover:bg-secondary"
          >
            <Languages aria-hidden size={18} />
            {languageLabels[other]}
          </a>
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
                  <h3 className="text-lg font-semibold">{copy[key]}</h3>
                  <p className="secondary-copy mb-3 mt-1">
                    {copy[`${key}Note`]}
                  </p>
                  <Badge>{landing.upcoming}</Badge>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </DashboardFrame>
  );
}
