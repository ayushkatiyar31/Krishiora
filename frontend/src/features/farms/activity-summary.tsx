"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useSession } from "@/features/auth/session";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
type Item = { _id: string; activityType: string; scheduledDate: string };
type Summary = {
  upcoming: Item[];
  overdue: Item[];
  completed: Item[];
  masters: { _id: string; hi: string; en: string }[];
};
export function ActivitySummary({ locale }: { locale: Locale }) {
  const t = useTranslations("activities"),
    { store } = useSession();
  const [data, setData] = useState<Summary>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    store
      .farms<Summary>("/activities?summary=1")
      .then((x) => {
        if (live) {
          setData(x);
          setError(false);
        }
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [store, retry]);
  return (
    <section className="grid gap-4 rounded-panel border border-border bg-card p-4 sm:p-6">
      <h2 className="section-title">{t("title")}</h2>
      {error ? (
        <div role="alert">
          {t("error")}{" "}
          <Button onClick={() => setRetry((n) => n + 1)}>{t("retry")}</Button>
        </div>
      ) : !data ? (
        <p role="status">{t("loading")}</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          {(["upcoming", "overdue", "completed"] as const).map((key) => (
            <div key={key} className="rounded-control bg-secondary p-3">
              <h3 className="card-title">
                {t(key === "completed" ? "recent" : key)}
              </h3>
              {data[key].length ? (
                <ul>
                  {data[key].map((x) => (
                    <li key={x._id}>
                      {data.masters.find((m) => m._id === x.activityType)?.[
                        locale
                      ] ?? x.activityType}{" "}
                      · {x.scheduledDate}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{t("empty")}</p>
              )}
            </div>
          ))}
        </div>
      )}
      <Link
        href={"/" + locale + "/farmer/activities"}
        className={buttonVariants({
          variant: "secondary",
          className: "justify-self-start",
        })}
      >
        {t("title")}
      </Link>
    </section>
  );
}
