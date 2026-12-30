import { ProfitInvitation } from "@/features/profit/invitation";
import { DemandInvitation } from "@/features/demand/invitation";
import Link from "next/link";
import {
  Leaf,
  Store,
  Sprout,
  ArrowRight,
  CalendarDays,
  Flower2,
  Handshake,
} from "lucide-react";
import { paths } from "./routes";
import { PageContainer, SectionHeading } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import type { HomeContent } from "./content";
import type { Locale } from "@/i18n/locales";
import { Landscape } from "./landscape";
import { SaathiInvitation } from "./saathi-invitation";
import { CropHealthInvitation } from "@/features/crop-health/invitation";
import { TwinInvitation } from "@/features/twin/invitation";

function Hero({
  content: t,
  locale,
}: {
  content: HomeContent;
  locale: Locale;
}) {
  return (
    <section className="relative isolate overflow-hidden">
      <div className="site-width flex items-center pt-8 md:min-h-[27rem] md:pt-9 md:pb-16 lg:min-h-[clamp(30rem,36vw,37rem)]">
        <div className="max-w-xl md:w-[49%]">
          <p className="mb-4 inline-flex items-center gap-2 font-semibold text-primary">
            <Leaf aria-hidden size={20} />
            {t.welcome}
          </p>
          <h1
            className={
              locale === "hi"
                ? "font-bold text-[clamp(2.2rem,4.4vw,4.25rem)] leading-[1.28]"
                : "font-bold tracking-tight text-[clamp(2.1rem,4.3vw,4.1rem)] leading-[1.15]"
            }
          >
            {t.headline.map((line, i) => (
              <span key={line} className="block last:text-primary">
                {i > 0 ? " " : ""}
                {line}
              </span>
            ))}
          </h1>
          <p className="body-copy mt-4 mb-6 max-w-lg text-pretty md:max-lg:text-base">
            {t.intro}
          </p>
          <div className="flex flex-wrap gap-2 lg:gap-3 md:max-lg:[&_a]:px-3 md:max-lg:[&_a]:text-sm">
            <Link
              prefetch={false}
              href={"/" + locale + paths.farmers}
              className={buttonVariants({
                className: "px-5 min-h-12 hover:bg-hover max-[400px]:w-full",
              })}
            >
              <Sprout aria-hidden />
              {t.farmerCta}
            </Link>
            <Link
              prefetch={false}
              href={"/" + locale + paths.retailers}
              className={buttonVariants({
                variant: "outline",
                className:
                  "px-5 min-h-12 hover:bg-secondary max-[400px]:w-full",
              })}
            >
              <Store aria-hidden />
              {t.retailerCta}
            </Link>
          </div>
        </div>
      </div>
      <div className="hero-art relative -z-10 mt-3 aspect-[1.92] overflow-hidden md:absolute md:inset-0 md:mt-0 md:aspect-auto">
        <div className="absolute inset-y-0 right-0 w-[166%] md:left-1/2 md:w-full md:min-w-[960px] md:-translate-x-1/2">
          <Landscape />
        </div>
        <div className="absolute inset-x-0 top-0 h-1/4 bg-linear-to-b from-background to-transparent md:hidden" />
      </div>
    </section>
  );
}

const highlights = [
  ["plan", "planSummary", CalendarDays],
  ["care", "careSummary", Flower2],
  ["trade", "tradeSummary", Handshake],
] as const;
export function Homepage({
  content: t,
  locale,
}: {
  content: HomeContent;
  locale: Locale;
}) {
  return (
    <>
      <Hero content={t} locale={locale} />
      <section aria-label={t.saathiDiscovery.title}><PageContainer><SaathiInvitation locale={locale} copy={t.saathiDiscovery} /></PageContainer></section>
      <PageContainer><CropHealthInvitation locale={locale} /></PageContainer>
      <PageContainer><TwinInvitation locale={locale} /></PageContainer>
      <PageContainer><DemandInvitation locale={locale} /></PageContainer>
      <PageContainer><ProfitInvitation locale={locale} /></PageContainer>
      <section>
        <PageContainer>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SectionHeading>{t.highlights}</SectionHeading>
            <Link
              prefetch={false}
              href={"/" + locale + paths.services}
              className="site-link gap-2 font-semibold text-primary"
            >
              {t.filters.all}
              <ArrowRight size={18} aria-hidden />
            </Link>
          </div>
          <ul className="mt-5 grid gap-4 md:grid-cols-3">
            {highlights.map(([topic, key, Icon]) => (
              <li key={topic} className="service-card">
                <Link
                  prefetch={false}
                  href={"/" + locale + paths.services + "?topic=" + topic}
                  className="panel block h-full text-left"
                >
                  <Icon aria-hidden className="mb-4 text-primary" />
                  <h3 className="card-title flex items-center justify-between gap-2">
                    {t.filters[topic]}
                    <ArrowRight
                      aria-hidden
                      className="shrink-0 text-primary"
                      size={20}
                    />
                  </h3>
                  <p className="secondary-copy mt-2">{t[key]}</p>
                </Link>
              </li>
            ))}
          </ul>
        </PageContainer>
      </section>
    </>
  );
}
