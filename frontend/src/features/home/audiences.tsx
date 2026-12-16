import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  ChartColumn,
  CloudSun,
  Handshake,
  MapPin,
  MessagesSquare,
  Package,
  Receipt,
  Search,
  Store,
  Wallet,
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

function Benefits({ items, icons }: { items: string[]; icons: LucideIcon[] }) {
  return (
    <ul className="mt-6 grid gap-4 sm:grid-cols-2">
      {items.map((label, index) => {
        const Icon = icons[index];
        return (
          <li key={label} className="benefit flex items-start gap-3">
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
      className="relative mx-auto grid w-full max-w-32 place-items-center rounded-panel bg-secondary p-5 sm:max-w-xs sm:p-12"
    >
      <Store
        strokeWidth={1.2}
        className="h-auto w-full fill-card text-primary"
      />
      <div className="absolute right-2 bottom-2 rounded-full bg-card p-1 sm:p-3">
        <KrishioraLogo compact className="w-6 sm:w-10" />
      </div>
    </div>
  );
}

export function Audience({
  page,
  content: t,
  locale,
}: {
  page: "farmers" | "retailers";
  content: HomeContent;
  locale: Locale;
}) {
  return (
    <>
      {page === "farmers" && (
        <section id="farmers" tabIndex={-1} className="bg-secondary">
          <PageContainer>
            <div className="grid items-start gap-8 lg:grid-cols-[2fr_3fr] lg:gap-14">
              <div>
                <p className="mb-2 font-semibold text-primary">{t.farmers}</p>
                <h1 className="page-title">{t.farmerTitle}</h1>
                <p className="mt-3">{t.farmerIntro}</p>
                <AccountLink locale={locale} audience="farmer" />
              </div>
              <div>
                <p className="font-semibold text-primary">{t.planned}</p>
                <Benefits items={t.farmerBenefits} icons={farmerIcons} />
              </div>
            </div>
          </PageContainer>
        </section>
      )}
      {page === "retailers" && (
        <section id="retailers" tabIndex={-1} className="bg-card">
          <PageContainer>
            <div className="grid items-center gap-8 md:grid-cols-[1fr_2fr]">
              <Shop />
              <div>
                <p className="mb-2 font-semibold text-primary">{t.retailers}</p>
                <h1 className="page-title">{t.retailerTitle}</h1>
                <p className="secondary-copy mt-3">{t.retailerIntro}</p>
                <p className="mt-5 font-semibold text-primary">{t.planned}</p>
                <Benefits items={t.retailerBenefits} icons={retailerIcons} />
                <Link
                  prefetch={false}
                  href="#joining"
                  className={buttonVariants({
                    variant: "outline",
                    className: "mt-6 hover:bg-secondary",
                  })}
                >
                  {t.retailerCtaMore}
                  <ArrowRight aria-hidden />
                </Link>
                <AccountLink locale={locale} audience="retailer" />
              </div>
            </div>
          </PageContainer>
        </section>
      )}
      <section id="joining" tabIndex={-1}>
        <PageContainer>
          <div className="panel flex flex-wrap items-center justify-between gap-5">
            <div className="max-w-2xl">
              <SectionHeading>{t.checklist}</SectionHeading>
              <p className="mt-2 secondary-copy">
                {page === "farmers" ? t.farmerChecklist : t.retailerChecklist}
              </p>
            </div>
            <a
              className={buttonVariants({ variant: "outline" })}
              href={"/" + locale + "/services"}
            >
              {t.services}
              <ArrowRight aria-hidden />
            </a>
          </div>
        </PageContainer>
      </section>
    </>
  );
}
