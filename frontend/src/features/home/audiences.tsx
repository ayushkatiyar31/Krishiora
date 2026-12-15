import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  ChartColumn,
  CloudSun,
  ClipboardList,
  FileText,
  Handshake,
  MapPin,
  MessagesSquare,
  Package,
  Receipt,
  Search,
  Store,
  Users,
  Wallet,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { PageContainer, SectionHeading } from "@/components/shared";
import { KrishioraLogo } from "@/components/brand";
import { AccountLink } from "@/features/auth/account-link";
import type { Locale } from "@/i18n/locales";
import { buttonVariants } from "@/components/ui/button";
import type { HomeContent } from "./content";

const farmerIcons = [
  MessagesSquare,
  CalendarDays,
  Store,
  CloudSun,
  Wallet,
  Handshake,
  BookOpenCheck,
];
const retailerIcons = [
  Store,
  MapPin,
  Package,
  MessagesSquare,
  Receipt,
  ChartColumn,
  CalendarDays,
  Search,
];
const stepIcons = [FileText, Wheat, Users, ClipboardList];

function Benefits({ items, icons }: { items: string[]; icons: LucideIcon[] }) {
  return (
    <ul className="mt-6 grid gap-4 sm:grid-cols-2">
      {items.map((label, index) => {
        const Icon = icons[index];
        return (
          <li key={label} className="flex items-start gap-3">
            <Icon
              aria-hidden
              className="mt-0.5 shrink-0 text-primary"
              size={22}
            />
            {label}
          </li>
        );
      })}
    </ul>
  );
}

function Shop() {
  return (
    <div
      aria-hidden
      className="relative mx-auto grid w-full max-w-56 place-items-center rounded-panel bg-secondary p-8 sm:max-w-xs sm:p-12"
    >
      <Store
        strokeWidth={1.2}
        className="h-auto w-full fill-card text-primary"
      />
      <div className="absolute right-2 bottom-2 rounded-full bg-card p-3">
        <KrishioraLogo compact className="w-10" />
      </div>
    </div>
  );
}

export function Audiences({
  content: t,
  locale,
}: {
  content: HomeContent;
  locale: Locale;
}) {
  return (
    <>
      <section id="farmers" tabIndex={-1} className="bg-secondary">
        <PageContainer>
          <div className="grid items-start gap-4 lg:grid-cols-[1fr_2fr] lg:gap-12">
            <div>
              <p className="mb-2 font-semibold text-primary">{t.farmers}</p>
              <SectionHeading>{t.farmerTitle}</SectionHeading>
              <p className="mt-3">{t.farmerIntro}</p>
              <AccountLink locale={locale} audience="farmer" />
            </div>
            <Benefits items={t.farmerBenefits} icons={farmerIcons} />
          </div>
        </PageContainer>
      </section>
      <section id="retailers" tabIndex={-1} className="bg-card">
        <PageContainer>
          <div className="grid items-center gap-8 md:grid-cols-[1fr_2fr]">
            <Shop />
            <div>
              <p className="mb-2 font-semibold text-primary">{t.retailers}</p>
              <SectionHeading>{t.retailerTitle}</SectionHeading>
              <p className="secondary-copy mt-3">{t.retailerIntro}</p>
              <Benefits items={t.retailerBenefits} icons={retailerIcons} />
              <a
                href="#joining"
                className={buttonVariants({
                  variant: "outline",
                  className: "mt-6 hover:bg-secondary",
                })}
              >
                {t.retailerCtaMore}
                <ArrowRight aria-hidden />
              </a>
              <AccountLink locale={locale} audience="retailer" />
            </div>
          </div>
        </PageContainer>
      </section>
      <section id="about" tabIndex={-1}>
        <PageContainer>
          <div className="max-w-3xl">
            <SectionHeading>{t.about}</SectionHeading>
            <p className="body-copy mt-3">{t.description}</p>
          </div>
          <h3 className="card-title mt-8">{t.work}</h3>
          <p className="secondary-copy">{t.proposal}</p>
          <ol className="mt-5 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {t.steps.map(([title, body], i) => {
              const Icon = stepIcons[i];
              return (
                <li key={title} className="flex items-start gap-3 lg:block">
                  <span className="mb-3 inline-flex items-center gap-2 rounded-control bg-primary px-3 py-2 font-semibold text-card">
                    {i + 1}
                    <Icon aria-hidden size={20} />
                  </span>
                  <div>
                    <h4 className="font-semibold">{title}</h4>
                    <p className="secondary-copy mt-1">{body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </PageContainer>
      </section>
    </>
  );
}
