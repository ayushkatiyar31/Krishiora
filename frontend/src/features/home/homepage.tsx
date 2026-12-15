import {
  ChevronDown,
  Leaf,
  Scale,
  ShieldCheck,
  UserCheck,
  Handshake,
  Store,
  Sprout,
} from "lucide-react";
import { SiteHeader, SiteFooter } from "./navigation";
import { Audiences } from "./audiences";
import { PageContainer, SectionHeading } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import type { HomeContent } from "./content";
import type { Locale } from "@/i18n/locales";
import { Landscape } from "./landscape";
import { ServiceGuide } from "./service-guide";

function Hero({
  content: t,
  locale,
}: {
  content: HomeContent;
  locale: Locale;
}) {
  return (
    <section className="relative isolate overflow-hidden">
      <div className="mx-auto flex max-w-6xl items-center px-4 pt-6 sm:px-6 md:min-h-[29rem] md:pt-9 md:pb-16 lg:min-h-[33rem] lg:px-10">
        <div className="max-w-lg md:w-1/2">
          <p className="mb-4 flex items-center gap-2 font-semibold text-primary">
            <Leaf aria-hidden size={20} />
            {t.welcome}
          </p>
          <h1
            className={
              locale === "hi"
                ? "font-bold text-[clamp(2.1rem,4vw,3.25rem)] leading-[1.28]"
                : "font-bold tracking-tight text-[clamp(1.95rem,4vw,3.25rem)] leading-[1.15]"
            }
          >
            {t.headline.map((line, i) => (
              <span key={line} className="block last:text-primary">
                {i > 0 ? " " : ""}
                {line}
              </span>
            ))}
          </h1>
          <p className="body-copy mt-3 mb-5 max-w-md">{t.intro}</p>
          <div className="flex flex-wrap gap-2 sm:gap-3">
            <a
              href="#farmers"
              className={buttonVariants({
                className: "px-3 hover:bg-hover max-[370px]:w-full",
              })}
            >
              <Sprout aria-hidden />
              {t.farmerCta}
            </a>
            <a
              href="#retailers"
              className={buttonVariants({
                variant: "outline",
                className: "px-3 hover:bg-secondary max-[370px]:w-full",
              })}
            >
              <Store aria-hidden />
              {t.retailerCta}
            </a>
          </div>
        </div>
      </div>
      <div className="relative -z-10 mt-3 aspect-[1.92] overflow-hidden md:absolute md:inset-0 md:mt-0 md:aspect-auto">
        <div className="absolute inset-y-0 right-0 w-[166%] md:left-1/2 md:w-full md:min-w-[1080px] md:-translate-x-1/2">
          <Landscape />
        </div>
        <div className="absolute inset-x-0 top-0 h-1/4 bg-linear-to-b from-background to-transparent md:hidden" />
      </div>
    </section>
  );
}

const principleIcons = [Scale, UserCheck, ShieldCheck, Handshake];
export function Homepage({
  locale,
  content: t,
  initialTopic,
}: {
  locale: Locale;
  content: HomeContent;
  initialTopic: keyof HomeContent["filters"];
}) {
  return (
    <div lang={locale}>
      <SiteHeader locale={locale} content={t} />
      <main>
        <Hero content={t} locale={locale} />
        <section id="services" tabIndex={-1}>
          <PageContainer>
            <SectionHeading>{t.title}</SectionHeading>
            <p className="secondary-copy mt-2">{t.status}</p>
            <ServiceGuide
              locale={locale}
              initialTopic={initialTopic}
              filters={t.filters}
              filter={t.filter}
              modules={t.modules}
              count={t.count}
              upcoming={t.upcoming}
            />
          </PageContainer>
        </section>
        <Audiences content={t} locale={locale} />
        <section id="principles" className="bg-secondary">
          <PageContainer>
            <SectionHeading>{t.trust}</SectionHeading>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {t.principleList.map(([title, body], i) => {
                const Icon = principleIcons[i];
                return (
                  <div key={title}>
                    <Icon aria-hidden className="mb-2 text-primary" size={28} />
                    <h3 className="card-title">{title}</h3>
                    <p className="mt-1">{body}</p>
                  </div>
                );
              })}
            </div>
          </PageContainer>
        </section>
        <section id="faq" className="bg-card">
          <PageContainer>
            <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
              <SectionHeading>{t.faq}</SectionHeading>
              <div className="divide-y divide-border">
                {t.questions.map(([question, answer], index) => (
                  <details key={question} className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                      {question}
                      <ChevronDown
                        aria-hidden
                        className="shrink-0 text-primary group-open:rotate-180"
                      />
                    </summary>
                    <p
                      id={index === 4 ? "joining" : undefined}
                      className="secondary-copy pb-5 scroll-mt-28"
                    >
                      {answer}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </PageContainer>
        </section>
      </main>
      <SiteFooter locale={locale} content={t} />
    </div>
  );
}
