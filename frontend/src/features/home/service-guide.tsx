import { ProfitInvitation } from "@/features/profit/invitation";
import { DemandInvitation } from "@/features/demand/invitation";
import Link from "next/link";
import { localizedPath } from "@/i18n/navigation";
import type { Locale } from "@/i18n/locales";
import { services } from "./services";
import { buttonVariants } from "@/components/ui/button";
import { FeatureCard } from "@/components/shared";
import { Badge } from "@/components/ui/display";
import type { HomeContent } from "./content";
import { SaathiInvitation } from "./saathi-invitation";
import { TwinInvitation } from "@/features/twin/invitation";

type Topic = keyof HomeContent["filters"];
export function ServiceGuide({
  locale,
  path,
  initialTopic,
  filters,
  filter,
  modules,
  upcoming,
  count,
  saathiDiscovery,
}: Pick<
  HomeContent,
  "filters" | "filter" | "modules" | "count" | "upcoming" | "saathiDiscovery"
> & {
  path: string;
  locale: Locale;
  initialTopic: Topic;
}) {
  const topic = initialTopic;
  const visible = services.filter(
    ([, group]) => topic === "all" || group === topic,
  );
  return (
    <>
      <nav aria-label={filter} className="my-5 flex flex-wrap gap-2 sm:gap-3">
        {(["all", "plan", "care", "trade", "manage"] as const).map((key) => (
          <Link
            key={key}
            prefetch={false}
            href={localizedPath(locale, path, "topic=" + key) + "#services"}
            className={buttonVariants({
              variant: topic === key ? "primary" : "outline",
              className:
                "rounded-full px-3 text-sm sm:px-4 sm:text-base hover:shadow-panel",
            })}
            aria-current={topic === key ? "true" : undefined}
          >
            {filters[key]}
          </Link>
        ))}
      </nav>
      <p className="sr-only" role="status">
        {count} {visible.length}
      </p>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 [&_article>div]:h-full">
        {visible.map(([key, , Icon]) => {
          const [title, description] = modules[key];
          if (key === "saathi") return <article key={key} className="sm:col-span-2 lg:col-span-3"><SaathiInvitation locale={locale} copy={saathiDiscovery} /></article>;
          if (key === "profit") return <article key={key} className="sm:col-span-2 lg:col-span-3"><ProfitInvitation locale={locale} /></article>;
          if (key === "demand") return <article key={key} className="sm:col-span-2 lg:col-span-3"><DemandInvitation locale={locale} /></article>;
          if (key === "twin") return <article key={key} className="sm:col-span-2 lg:col-span-3"><TwinInvitation locale={locale} /></article>;
          return (
            <article key={key} className="service-card">
              <FeatureCard title={title} icon={Icon}>
                <div className="cluster mt-1 mb-3">
                  <span
                    lang="en"
                    className="text-sm font-semibold text-primary"
                  >
                    Krishiora {key[0].toUpperCase() + key.slice(1)}
                  </span>
                  <Badge>{upcoming}</Badge>
                </div>
                <p>{description}</p>
              </FeatureCard>
            </article>
          );
        })}
      </div>
    </>
  );
}
