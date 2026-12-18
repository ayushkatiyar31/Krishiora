"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Wheat } from "lucide-react";
import { useSession } from "@/features/auth/session";
import { buttonVariants, Button } from "@/components/ui/button";

export function CropSummary({ farmId }: { farmId?: string }) {
  const locale = useLocale(),
    t = useTranslations("farms");
  const { store } = useSession();
  const [counts, setCounts] = useState<{
    planned: number;
    active: number;
    harvested: number;
  } | null>();
  const [attempt, retry] = useState(0);
  const query = farmId ? "farmId=" + farmId : "";
  useEffect(() => {
    let live = true;
    store
      .farms<NonNullable<typeof counts>>("/crops?summary=1&" + query)
      .then((value) => {
        if (live) setCounts(value);
      })
      .catch(() => {
        if (live) setCounts(null);
      });
    return () => {
      live = false;
    };
  }, [query, store, attempt]);
  return (
    <section className="grid gap-4 rounded-panel bg-secondary p-4 sm:p-6">
      <h2 className="card-title flex items-center gap-2 text-primary">
        <Wheat aria-hidden />
        {t("cycleSummary")}
      </h2>
      {counts ? (
        <dl className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ["PLANNED", counts.planned],
              ["standing", counts.active],
              ["HARVESTED", counts.harvested],
            ] as const
          ).map(([label, n]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-2 rounded-control bg-card p-3"
            >
              <dt>{t(label)}</dt>
              <dd className="text-xl font-bold text-primary">{n}</dd>
            </div>
          ))}
        </dl>
      ) : counts === null ? (
        <div role="alert">
          {t("error")}{" "}
          <Button onClick={() => retry((n) => n + 1)}>{t("retry")}</Button>
        </div>
      ) : (
        <p role="status">{t("loadingCycles")}</p>
      )}
      <Link
        className={buttonVariants({
          className: "justify-self-start hover:bg-hover",
        })}
        prefetch={false}
        href={"/" + locale + "/farmer/crops" + (query ? "?" + query : "")}
      >
        {t("cropsTitle")}
      </Link>
    </section>
  );
}
