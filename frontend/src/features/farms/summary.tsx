"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CropSummary } from "./crop-summary";
import { ActivitySummary } from "./activity-summary";
import { useTranslations } from "next-intl";
import { useSession } from "@/features/auth/session";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
import type { InsightsData } from "./insights";

export function FarmSummary({ locale }: { locale: Locale }) {
  const { state } = useSession();
  return state.user?.scope === "regular" ? (
    <>
      <Summary locale={locale} />
      <CropSummary />
      <ActivitySummary locale={locale} />
    </>
  ) : (
    <FarmReauthentication />
  );
}
export function FarmReauthentication({ page = false }: { page?: boolean }) {
  const t = useTranslations("farms");
  const { store } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const Container = page ? "main" : "section";
  const Heading = page ? "h1" : "h2";
  return (
    <Container className="grid gap-4 rounded-panel border border-border bg-card p-4 sm:p-6">
      <Heading className="section-title">{t("title")}</Heading>
      <p>{t("sessionHint")}</p>
      {error && <p role="alert">{t("error")}</p>}
      <Button
        className="justify-self-start"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError(false);
          try {
            await store.logout(false);
          } catch {
            setError(true);
            setBusy(false);
          }
        }}
      >
        {t("reauthenticate")}
      </Button>
    </Container>
  );
}
function Summary({ locale }: { locale: Locale }) {
  const t = useTranslations("farms");
  const { store } = useSession();
  const [count, setCount] = useState<number>();
  const [insights, setInsights] = useState<InsightsData>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    store
      .farms<InsightsData>("/insights")
      .then((value) => {
        if (live) {
          setCount(value.totalFarms);
          setInsights(value);
          setError(false);
        }
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [store, attempt]);
  return (
    <section className="grid gap-4 rounded-panel border border-border bg-card p-4 sm:p-6">
      <h2 className="section-title">{t("recorded")}</h2>
      {error ? (
        <div role="alert">
          <p>{t("error")}</p>
          <Button variant="outline" onClick={() => setAttempt((v) => v + 1)}>
            {t("retry")}
          </Button>
        </div>
      ) : (
        <p role="status">
          {count === undefined ? t("loading") : t("summary", { count })}
        </p>
      )}
      {insights && <p className="text-sm text-muted-foreground">{t("insightsSnapshot", { parcels: insights.totalParcels, crops: insights.activeCrops, overdue: insights.overdueTasks })}</p>}
      <Link
        prefetch={false}
        className={buttonVariants({
          variant: "secondary",
          className: "justify-self-start",
        })}
        href={`/${locale}/farmer/farms`}
      >
        {t("manage")}
      </Link>
      <Link prefetch={false} href={`/${locale}/farmer/insights`} className="justify-self-start font-semibold text-primary underline-offset-4 hover:underline">{t("viewInsights")}</Link>
    </section>
  );
}
