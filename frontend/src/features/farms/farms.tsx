"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { House, LandPlot, UserRound } from "lucide-react";
import { RequireAccess } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { Button, buttonVariants } from "@/components/ui/button";
import { SearchInput, Select } from "@/components/ui/forms";
import { ConfirmationDialog } from "@/components/ui/interactive";
import { Badge } from "@/components/ui/display";
import { AuthError } from "@/services/auth";
import type { Locale } from "@/i18n/locales";
import type { Farm, FarmDetail, Listing, Parcel } from "./types";
import { FarmForm, ParcelForm } from "./forms";
import { FarmReauthentication } from "./summary";
import { CropSummary } from "./crop-summary";
import { ParcelRecords } from "./parcel-records";

const panel = "rounded-panel border border-border bg-card p-4 sm:p-6";
type Props = {
  locale: Locale;
  mode: "list" | "new" | "detail" | "edit";
  id?: string;
};
export function Farms(props: Props) {
  return (
    <RequireAccess locale={props.locale} permission="farms:manage:self">
      {(user) =>
        user.scope === "regular" ? (
          <Workspace key={user.id} {...props} />
        ) : (
          <FarmReauthentication page />
        )
      }
    </RequireAccess>
  );
}
function Workspace({ locale, mode, id }: Props) {
  const t = useTranslations("farms");
  const { store } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const root = `/${locale}/farmer/farms`;
  const query = new URLSearchParams({
    search: params.get("search") ?? "",
    status: params.get("status") ?? "ACTIVE",
    page: params.get("page") ?? "1",
  }).toString();
  const [data, setData] = useState<Listing<Farm> | FarmDetail>();
  const [readError, setReadError] = useState(false);
  const [error, setError] = useState<
    "error" | "conflict" | "invalid" | "areaError" | "cycleLocked"
  >();
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [saved, setSaved] = useState(false);
  const [parcel, setParcel] = useState<Parcel | "new">();
  const [requestId] = useState(() =>
    typeof window === "undefined" ? "" : crypto.randomUUID(),
  );
  useEffect(() => {
    if (mode === "new") return;
    let live = true;
    setData(undefined);
    setReadError(false);
    store
      .farms<Listing<Farm> | FarmDetail>((id ? "/" + id : "") + "?" + query)
      .then((value) => {
        if (live) setData(value);
      })
      .catch(() => {
        if (live) setReadError(true);
      });
    return () => {
      live = false;
    };
  }, [store, mode, id, query, revision]);
  function reload() {
    setError(undefined);
    setParcel(undefined);
    setRevision((v) => v + 1);
  }
  async function write(
    path: string,
    values: object,
    method = "POST",
    after?: (result: Farm) => void,
  ) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    setSaved(false);
    try {
      const result = await store.farms<Farm>(path, values, method);
      setSaved(true);
      setParcel(undefined);
      if (after) after(result);
      else setRevision((v) => v + 1);
    } catch (e) {
      setError(
        e instanceof AuthError && e.message === "CROP_AREA"
          ? "areaError"
          : e instanceof AuthError && e.message === "CROP_PARENT_LOCKED"
            ? "cycleLocked"
            : e instanceof AuthError && e.status === 409
              ? "conflict"
              : e instanceof AuthError && e.status === 400
                ? "invalid"
                : "error",
      );
    } finally {
      setBusy(false);
    }
  }
  function archive(path: string, values: object) {
    return (
      <ConfirmationDialog
        lang={locale}
        trigger={
          <Button variant="outline" disabled={busy}>
            {t("archive")}
          </Button>
        }
        title={t("archiveTitle")}
        description={t("archiveHint")}
        closeLabel={t("cancel")}
        confirmLabel={t("archive")}
        onConfirm={() => void write(path, values)}
      />
    );
  }
  function filters() {
    return (
      <form
        key={query}
        className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          router.push(
            "?" +
              new URLSearchParams({
                search: String(f.get("search")),
                status: String(f.get("status")),
                page: "1",
              }),
          );
        }}
      >
        <SearchInput
          name="search"
          label={t("search")}
          defaultValue={params.get("search") ?? ""}
          maxLength={100}
        />
        <Select
          name="status"
          label={t("filter")}
          defaultValue={params.get("status") ?? "ACTIVE"}
        >
          {(["ACTIVE", "ARCHIVED"] as const).map((v) => (
            <option key={v} value={v}>
              {t(v)}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="outline">
          {t("apply")}
        </Button>
      </form>
    );
  }
  function pagination(list: Listing<Farm | Parcel>) {
    const go = (page: number) => {
      const q = new URLSearchParams(query);
      q.set("page", String(page));
      router.push("?" + q);
    };
    return (
      <nav
        aria-label={t("title")}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <p>{t("page", { page: list.page, total: list.total })}</p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={list.page <= 1}
            onClick={() => go(list.page - 1)}
          >
            {t("previous")}
          </Button>
          <Button
            variant="outline"
            disabled={list.page * list.pageSize >= list.total}
            onClick={() => go(list.page + 1)}
          >
            {t("next")}
          </Button>
        </div>
      </nav>
    );
  }
  let content: ReactNode;
  if (mode === "new")
    content = (
      <FarmForm
        busy={busy}
        cancel={() => router.push(root)}
        save={(values) =>
          write("", { ...values, requestId }, "POST", (f) =>
            router.replace(root + "/" + f.id),
          )
        }
      />
    );
  else if (readError)
    content = (
      <div role="alert">
        <p>{t("error")}</p>
        <Button variant="outline" onClick={reload}>
          {t("retry")}
        </Button>
      </div>
    );
  else if (!data) content = <p role="status">{t("loading")}</p>;
  else if ("items" in data)
    content = (
      <div className="grid gap-6">
        {filters()}
        {!data.items.length ? (
          <div className={panel}>
            <h2 className="card-title">{t("empty")}</h2>
            <p className="mt-2 text-muted-foreground">{t("emptyHint")}</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {data.items.map((f) => (
              <article
                key={f.id}
                className={
                  panel + " motion-safe:transition-shadow hover:shadow-md"
                }
              >
                <Badge>{t(f.status)}</Badge>
                <h2 className="card-title mt-3 break-words">{f.name}</h2>
                <p className="my-3 break-words text-muted-foreground">
                  {[f.village, f.district, f.state].join(", ")}
                </p>
                <Link
                  prefetch={false}
                  className={buttonVariants({ variant: "outline" })}
                  href={root + "/" + f.id}
                >
                  {t("open")}
                  <span className="sr-only">: {f.name}</span>
                </Link>
              </article>
            ))}
          </div>
        )}
        {pagination(data)}
      </div>
    );
  else if (mode === "edit")
    content =
      data.status === "ARCHIVED" ? (
        <p>{t("archivedHint")}</p>
      ) : (
        <FarmForm
          key={revision}
          initial={data}
          busy={busy}
          cancel={() => router.push(root + "/" + id)}
          save={(values) =>
            write("/" + id, values, "PUT", () =>
              router.replace(root + "/" + id),
            )
          }
        />
      );
  else
    content = (
      <div className="grid gap-6">
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title break-words">{data.name}</h2>
            <Badge>{t(data.status)}</Badge>
          </div>
          <p className="my-3 break-words">
            {[data.village, data.district, data.state].join(", ")} ·{" "}
            {t(data.ownershipType)}
          </p>
          {data.latitude !== undefined && (
            <p>
              {t("latitude")}: {data.latitude} · {t("longitude")}:{" "}
              {data.longitude}
            </p>
          )}
          {data.status === "ACTIVE" ? (
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                prefetch={false}
                className={buttonVariants({ variant: "outline" })}
                href={root + "/" + id + "/edit"}
              >
                {t("edit")}
              </Link>
              {archive(`/${id}/archive`, { version: data.version })}
            </div>
          ) : (
            <p>{t("archivedHint")}</p>
          )}
        </section>
        <CropSummary farmId={data.id} />
        <section className={panel + " bg-secondary"}>
          <h2 className="card-title">{t("total")}</h2>
          {Object.entries(data.totals.byUnit).length ? (
            <ul className="my-3 flex flex-wrap gap-5">
              {Object.entries(data.totals.byUnit).map(([unit, area]) => (
                <li key={unit} className="text-lg font-semibold">
                  {area.toLocaleString(locale, { maximumFractionDigits: 6 })}{" "}
                  {t(unit as Parcel["unit"])}
                </li>
              ))}
            </ul>
          ) : (
            <p>{t("emptyArea")}</p>
          )}
          <p>
            {t("normalized", {
              area: data.totals.hectares.toLocaleString(locale, {
                maximumFractionDigits: 6,
              }),
            })}
          </p>
          {!data.totals.complete && (
            <p className="mt-2 font-semibold">{t("partial")}</p>
          )}
          <p className="mt-3 text-sm">{t("regionalHint")}</p>
        </section>
        <section className="grid gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">{t("parcels")}</h2>
            {data.status === "ACTIVE" && !parcel && (
              <Button
                onClick={() => {
                  setSaved(false);
                  setParcel("new");
                }}
              >
                {t("addParcel")}
              </Button>
            )}
          </div>
          {parcel && (
            <section className={panel}>
              <h3 className="card-title mb-4">
                {t(parcel === "new" ? "addParcel" : "editParcel")}
              </h3>
              <ParcelForm
                key={parcel === "new" ? "new" : parcel.id}
                initial={parcel === "new" ? undefined : parcel}
                busy={busy}
                cancel={() => setParcel(undefined)}
                save={(values) =>
                  write(
                    `/${id}/parcels` +
                      (parcel === "new" ? "" : "/" + parcel.id),
                    { ...values, farmVersion: data.version },
                    parcel === "new" ? "POST" : "PUT",
                  )
                }
              />
            </section>
          )}
          {filters()}
          {!data.parcels.items.length && <p>{t("noParcels")}</p>}
          <div className="grid gap-4 md:grid-cols-2">
            {data.parcels.items.map((p) => (
              <article key={p.id} className={panel}>
                <Badge>{t(p.status)}</Badge>
                <h3 className="card-title mt-3 break-words">{p.name}</h3>
                <p className="my-2">
                  {p.area.toLocaleString(locale, { maximumFractionDigits: 6 })}{" "}
                  {t(p.unit)}
                </p>
                <p className="break-words text-muted-foreground">
                  {p.description}
                </p>
                {data.status === "ACTIVE" && p.status === "ACTIVE" && (
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        setParcel(p);
                        setSaved(false);
                      }}
                    >
                      {t("editRecord")}
                      <span className="sr-only">: {p.name}</span>
                    </Button>
                    {archive(`/${id}/parcels/${p.id}/archive`, {
                      version: p.version,
                      farmVersion: data.version,
                    })}
                  </div>
                )}
                <ParcelRecords
                  name={p.name}
                  path={`/${id}/parcels/${p.id}/records`}
                />
              </article>
            ))}
          </div>
          {pagination(data.parcels)}
        </section>
      </div>
    );
  return (
    <DashboardLayout
      locale={locale}
      language={t("language")}
      links={[
        {
          href: `/${locale}/farmer/dashboard`,
          label: t("dashboard"),
          icon: House,
        },
        { href: root, label: t("title"), icon: LandPlot },
        { href: `/${locale}/account`, label: t("account"), icon: UserRound },
      ]}
    >
      <div className="grid gap-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="page-title">
              {t(
                mode === "new"
                  ? "create"
                  : mode === "edit"
                    ? "edit"
                    : mode === "detail"
                      ? "details"
                      : "title",
              )}
            </h1>
            <p className="mt-3 max-w-2xl text-muted-foreground">{t("intro")}</p>
          </div>
          {mode === "list" ? (
            <Link
              prefetch={false}
              className={buttonVariants()}
              href={root + "/new"}
            >
              {t("create")}
            </Link>
          ) : (
            <Link
              prefetch={false}
              className={buttonVariants({ variant: "outline" })}
              href={root}
            >
              {t("back")}
            </Link>
          )}
        </header>
        {error && (
          <div role="alert" className={panel}>
            <p className="text-destructive">{t(error)}</p>
            {mode !== "new" && (
              <Button variant="outline" onClick={reload}>
                {t("retry")}
              </Button>
            )}
          </div>
        )}
        {saved && (
          <p role="status" className="text-primary">
            {t("saved")}
          </p>
        )}
        {content}
      </div>
    </DashboardLayout>
  );
}
