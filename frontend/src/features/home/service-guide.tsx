import Link from "next/link";
import { localizedPath } from "@/i18n/navigation";
import type { Locale } from "@/i18n/locales";
import {
  Sprout,
  MessagesSquare,
  Handshake,
  ChartNoAxesCombined,
  BookOpenCheck,
  Store,
  Wallet,
  ShieldCheck,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { FeatureCard } from "@/components/shared";
import { Badge } from "@/components/ui/display";
import type { HomeContent } from "./content";

type Topic = keyof HomeContent["filters"];
type Service = keyof HomeContent["modules"];
const services: [Service, Exclude<Topic, "all">, LucideIcon][] = [
  ["saathi", "care", MessagesSquare],
  ["bazaar", "trade", Store],
  ["profit", "manage", Wallet],
  ["twin", "plan", Sprout],
  ["demand", "plan", ChartNoAxesCombined],
  ["connect", "trade", Handshake],
  ["rescue", "trade", Truck],
  ["shield", "manage", ShieldCheck],
  ["brain", "care", BookOpenCheck],
];

export function ServiceGuide({
  locale,
  initialTopic,
  filters,
  filter,
  modules,
  upcoming,
  count,
}: Pick<
  HomeContent,
  "filters" | "filter" | "modules" | "count" | "upcoming"
> & {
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
            href={localizedPath(locale, "/", "topic=" + key) + "#services"}
            className={buttonVariants({
              variant: topic === key ? "primary" : "outline",
              className:
                "rounded-full px-3 text-sm sm:px-4 sm:text-base hover:underline",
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 [&_article>div]:h-full">
        {visible.map(([key, , Icon]) => {
          const [title, description] = modules[key];
          return (
            <article key={key}>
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
