"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { House, LandPlot, Wheat, CalendarDays } from "lucide-react";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { RequireAccess } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { AuthError } from "@/services/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { SearchInput, Select } from "@/components/ui/forms";
import { Badge } from "@/components/ui/display";
import { ConfirmationDialog } from "@/components/ui/interactive";
import type { Locale } from "@/i18n/locales";
import { FarmReauthentication } from "./summary";
import {
  available,
  CycleForm,
  nextStages,
  plotLabel,
  seasons,
  stages,
  type Cycle,
  type Options,
} from "./cycle-form";

export function Crops({ locale }: { locale: Locale }) {
  return (
    <RequireAccess locale={locale} permission="farms:manage:self">
      {(user) =>
        user.scope === "regular" ? (
          <Workspace key={user.id} locale={locale} />
        ) : (
          <FarmReauthentication page />
        )
      }
    </RequireAccess>
  );
}
function Workspace({ locale }: { locale: Locale }) {
  const t = useTranslations("farms"),
    { store } = useSession();
  const root = "/" + locale + "/farmer/";
  const farm = useSearchParams().get("farmId") ?? "";
  const [query, setQuery] = useState(
    farm && /^[a-f0-9]{24}$/.test(farm) ? "farmId=" + farm : "",
  );
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<Options>();
  const [editor, setEditor] = useState<Cycle | "new">();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<
    "conflict" | "areaError" | "cycleInvalid" | "error"
  >();
  const filters = new URLSearchParams(query);
  useEffect(() => {
    let live = true;
    store
      .farms<Options>("/crops?page=" + page + "&" + query)
      .then((d) => {
        if (live) setData(d);
      })
      .catch(() => {
        if (live) setError("error");
      });
    return () => {
      live = false;
    };
  }, [store, page, query, revision]);
  function load(n: number, search = query) {
    setEditor(undefined);
    setError(undefined);
    setSaved(false);
    setData(undefined);
    setPage(n);
    setQuery(search);
    setRevision((v) => v + 1);
  }
  function edit(row?: Cycle | "new") {
    setEditor(row);
    setSaved(false);
    setError(undefined);
  }
  async function write(path: string, body: object, method = "POST") {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await store.farms("/crops" + path, body, method);
      load(1, "");
      setSaved(true);
    } catch (e) {
      setError(
        e instanceof AuthError
          ? e.message === "CROP_AREA"
            ? "areaError"
            : e.status === 409
              ? "conflict"
              : e.status === 400
                ? "cycleInvalid"
                : "error"
          : "error",
      );
    } finally {
      setBusy(false);
    }
  }
  const row = editor === "new" ? undefined : editor;
  const plots = data ? available(data) : [];
  const initial = plots.find((p) => p.farmId === filters.get("farmId"))?._id;
  return (
    <DashboardLayout
      locale={locale}
      language={t("language")}
      links={[
        { href: root + "dashboard", label: t("dashboard"), icon: House },
        { href: root + "farms", label: t("title"), icon: LandPlot },
        { href: root + "crops", label: t("cropsTitle"), icon: Wheat },
      ]}
    >
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-panel bg-secondary p-5">
        <h1 className="page-title">{t("cropsTitle")}</h1>
        {!!plots.length && !editor && (
          <Button disabled={busy} onClick={() => edit("new")}>
            <Wheat aria-hidden />
            {t("registerCrop")}
          </Button>
        )}
      </header>
      {saved && <p role="status">{t("saved")}</p>}
      {!data && !error && <p role="status">{t("loadingCycles")}</p>}
      {data &&
        (editor ? (
          <CycleForm
            data={data}
            row={row}
            initial={initial}
            busy={busy}
            cancel={() => edit()}
            save={(body) =>
              void write(row ? "/" + row._id : "", body, row ? "PUT" : "POST")
            }
          />
        ) : (
          <>
            {!plots.length && (
              <div className="grid justify-items-start gap-3">
                <p>{t("needParcel")}</p>
                <a className={buttonVariants()} href={root + "farms"}>
                  {t("manage")}
                </a>
              </div>
            )}
            <form
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                const params = new URLSearchParams();
                new FormData(e.currentTarget).forEach((v, k) => {
                  if (v) params.set(k, String(v));
                });
                load(1, params.toString());
              }}
            >
              <SearchInput
                name="search"
                label={t("cropSearch")}
                maxLength={100}
                defaultValue={filters.get("search") ?? ""}
              />
              <Select
                name="farmId"
                label={t("title")}
                placeholder={t("all")}
                defaultValue={filters.get("farmId") ?? ""}
              >
                {data.farms.map((f) => (
                  <option key={f._id} value={f._id}>
                    {f.name}
                  </option>
                ))}
              </Select>
              <Select
                name="season"
                label={t("season")}
                placeholder={t("all")}
                defaultValue={filters.get("season") ?? ""}
              >
                {seasons.map((k) => (
                  <option key={k} value={k}>
                    {t(k)}
                  </option>
                ))}
              </Select>
              <Select
                name="status"
                label={t("filter")}
                placeholder={t("all")}
                defaultValue={filters.get("status") ?? ""}
              >
                {stages.map((k) => (
                  <option key={k} value={k}>
                    {t(k)}
                  </option>
                ))}
              </Select>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  className="h-11 w-5 shrink-0 accent-primary"
                  name="archived"
                  value="1"
                  defaultChecked={filters.has("archived")}
                />
                {t("showArchive")}
              </label>
              <Button type="submit" variant="outline" className="self-end">
                {t("apply")}
              </Button>
            </form>
            <h2 className="section-title">{t("cropHistory")}</h2>
            {!data.items.length && <p>{t("emptyCycles")}</p>}
            <div className="grid gap-4 md:grid-cols-2">
              {data.items.map((c) => {
                const p = data.parcels.find((x) => x._id === c.parcelId);
                const name =
                  data.masters.find((m) => m._id === c.crop)?.[locale] ??
                  c.crop;
                return (
                  <article
                    key={c._id}
                    className="grid content-start gap-3 rounded-panel border border-border bg-card p-4 motion-safe:transition-shadow hover:shadow-md sm:p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="card-title">
                        {name}
                        {c.variety && " · " + c.variety}
                      </h3>
                      <Badge>{t(c.status)}</Badge>
                    </div>
                    <p>{p && plotLabel(data, p)}</p>
                    <p className="font-semibold text-primary">
                      {t(c.season)} · {c.area} {t(c.unit)}
                    </p>
                    <ol className="ml-2 grid gap-4 border-l-2 border-primary py-1 pl-5">
                      {(
                        [
                          "sowingDate",
                          "expectedHarvest",
                          "actualHarvest",
                          "failureDate",
                        ] as const
                      ).map(
                        (k) =>
                          c[k] && (
                            <li key={k} className="relative">
                              <CalendarDays
                                size={20}
                                aria-hidden
                                className="absolute -left-8 bg-card text-primary"
                              />
                              <span className="block text-sm text-muted-foreground">
                                {t(
                                  k === "sowingDate" &&
                                    ["PLANNED", "CANCELLED"].includes(c.status)
                                    ? "plannedDate"
                                    : k,
                                )}
                              </span>
                              <time dateTime={c[k]}>
                                {new Date(c[k]).toLocaleDateString(locale, {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                  timeZone: "UTC",
                                })}
                              </time>
                            </li>
                          ),
                      )}
                    </ol>
                    {c.actualYield != null && c.yieldUnit && (
                      <p>
                        {t("actualYield")} · {c.actualYield} {t(c.yieldUnit)}
                      </p>
                    )}
                    {!c.archived &&
                      plots.some((x) => x._id === c.parcelId) &&
                      (nextStages[c.status].length ? (
                        <Button variant="outline" onClick={() => edit(c)}>
                          {t("cycleEdit")}
                        </Button>
                      ) : (
                        <ConfirmationDialog
                          trigger={
                            <Button disabled={busy} variant="outline">
                              {t("archive")}
                            </Button>
                          }
                          title={t("archiveTitle")}
                          description={t("cycleArchive")}
                          closeLabel={t("cancel")}
                          confirmLabel={t("archive")}
                          onConfirm={() =>
                            void write("/" + c._id + "/archive", {
                              version: c.version,
                            })
                          }
                        />
                      ))}
                  </article>
                );
              })}
            </div>
            {(page > 1 || data.more) && (
              <div className="flex flex-wrap items-center gap-3">
                <Button disabled={page === 1} onClick={() => load(page - 1)}>
                  {t("previous")}
                </Button>
                {t("cyclePage", { page })}
                <Button disabled={!data.more} onClick={() => load(page + 1)}>
                  {t("next")}
                </Button>
              </div>
            )}
          </>
        ))}
      {error && (
        <div role="alert" className="grid gap-2 text-destructive">
          <p>{t(error)}</p>
          {(!data || error === "conflict") && (
            <Button onClick={() => load(page)}>{t("retry")}</Button>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
