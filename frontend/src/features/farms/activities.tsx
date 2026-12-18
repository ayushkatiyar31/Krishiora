"use client";
import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import { House, LandPlot, Wheat, CalendarDays } from "lucide-react";
import { useTranslations } from "next-intl";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { RequireAccess } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/display";
import { Select, Textarea } from "@/components/ui/forms";
import type { Locale } from "@/i18n/locales";
import { FarmReauthentication } from "./summary";

type Named = {
  _id: string;
  name?: string;
  en?: string;
  hi?: string;
  farmId?: string;
  parcelId?: string;
  crop?: string;
  status?: string;
};
type Activity = {
  _id: string;
  farmId: string;
  parcelId: string;
  cropCycleId?: string;
  activityType: string;
  scheduledDate: string;
  completedDate?: string;
  notes?: string;
  status: "PLANNED" | "COMPLETED" | "CANCELLED";
  version: number;
  archived: boolean;
  overdue: boolean;
  photoCount: number;
};
type Data = {
  items: Activity[];
  more: boolean;
  masters: Named[];
  farms: Named[];
  parcels: Named[];
  cycles: Named[];
  crops: Named[];
};
const statuses = ["PLANNED", "OVERDUE", "COMPLETED", "CANCELLED"] as const;
export function Activities({ locale }: { locale: Locale }) {
  return (
    <RequireAccess locale={locale} permission="farms:manage:self">
      {(user) =>
        user.scope === "regular" ? (
          <Workspace locale={locale} />
        ) : (
          <FarmReauthentication page />
        )
      }
    </RequireAccess>
  );
}
function Workspace({ locale }: { locale: Locale }) {
  const t = useTranslations("activities"),
    farmsT = useTranslations("farms"),
    { store } = useSession();
  const root = "/" + locale + "/farmer/";
  const [data, setData] = useState<Data>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [view, setView] = useState<"timeline" | "calendar">("timeline");
  const [editor, setEditor] = useState<Activity | "new">();
  const [photos, setPhotos] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    setData(undefined);
    store
      .farms<Data>(
        "/activities?page=" + page + "&" + new URLSearchParams(filters),
      )
      .then((d) => {
        if (live) {
          setData(d);
          setError(false);
        }
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [store, page, filters, revision]);
  async function write(path: string, body: object, method = "POST") {
    setBusy(true);
    setError(false);
    try {
      await store.farms("/activities" + path, body, method);
      setEditor(undefined);
      setPhotos([]);
      setRevision((n) => n + 1);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const name = (rows: Named[] | undefined, id?: string) =>
    rows?.find((r) => r._id === id)?.name ?? id ?? "";
  const typeName = (code: string) =>
    data?.masters.find((m) => m._id === code)?.[locale] ?? code;
  const visible = data?.items ?? [];
  const groups =
    view === "calendar"
      ? Object.groupBy(visible, (r) => r.scheduledDate)
      : { all: visible };
  return (
    <DashboardLayout
      locale={locale}
      language={farmsT("language")}
      links={[
        { href: root + "dashboard", label: farmsT("dashboard"), icon: House },
        { href: root + "farms", label: farmsT("title"), icon: LandPlot },
        { href: root + "crops", label: farmsT("cropsTitle"), icon: Wheat },
        { href: root + "activities", label: t("title"), icon: CalendarDays },
      ]}
    >
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-panel bg-secondary p-5">
        <div><h1 className="page-title">{t("title")}</h1><p className="mt-1 text-muted-foreground">{t("intro")}</p></div>
        <Button
          onClick={() => {
            setEditor("new");
            setPhotos([]);
          }}
        >
          {t("add")}
        </Button>
      </header>
      {error && <ErrorState retry={{label:t("retry"),onClick:()=>setRevision(n=>n+1)}}>{t("error")}</ErrorState>}
      <form
        className="grid gap-3 rounded-panel border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setFilters(
            Object.fromEntries(
              [...f.entries()]
                .filter(([, v]) => !!v)
                .map(([k, v]) => [k, String(v)]),
            ),
          );
          setPage(1);
        }}
      >
        <Select name="farmId" label={t("farm")}>
          <option value="">{t("all")}</option>
          {data?.farms.map((x) => (
            <option key={x._id} value={x._id}>
              {x.name}
            </option>
          ))}
        </Select>
        <Select name="parcelId" label={t("parcel")}>
          <option value="">{t("all")}</option>
          {data?.parcels.map((x) => (
            <option key={x._id} value={x._id}>
              {x.name}
            </option>
          ))}
        </Select>
        <Select name="crop" label={t("crop")}>
          <option value="">{t("all")}</option>
          {data?.crops.map((x) => (
            <option key={x._id} value={x._id}>
              {x[locale]}
            </option>
          ))}
        </Select>
        <Select name="activityType" label={t("type")}>
          <option value="">{t("all")}</option>
          {data?.masters.map((x) => (
            <option key={x._id} value={x._id}>
              {x[locale]}
            </option>
          ))}
        </Select>
        <Select name="status" label={t("status")}>
          <option value="">{t("all")}</option>
          {statuses.map((x) => (
            <option key={x} value={x}>
              {t(x)}
            </option>
          ))}
        </Select>
        <label className="field-label">
          {t("from")}
          <input
            name="from"
            type="date"
            className="block min-h-11 w-full rounded-control border border-input p-2"
          />
        </label>{" "}
        <label className="field-label">
          {t("to")}
          <input
            name="to"
            type="date"
            className="block min-h-11 w-full rounded-control border border-input p-2"
          />
        </label>
        <Button type="submit">{t("filter")}</Button>
      </form>
      {editor && (
        <ActivityEditor
          key={editor === "new" ? "new" : editor._id}
          row={editor === "new" ? undefined : editor}
          data={data}
          locale={locale}
          busy={busy}
          onClose={() => setEditor(undefined)}
          onSave={(body) =>
            write(
              editor === "new" ? "" : "/" + editor._id,
              body,
              editor === "new" ? "POST" : "PUT",
            )
          }
        />
      )}
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("view")}>
        <Button
          variant={view === "timeline" ? "primary" : "outline"}
          aria-pressed={view === "timeline"}
          onClick={() => setView("timeline")}
        >
          {t("timeline")}
        </Button>
        <Button
          variant={view === "calendar" ? "primary" : "outline"}
          aria-pressed={view === "calendar"}
          onClick={() => setView("calendar")}
        >
          {t("calendar")}
        </Button>
      </div>
      {!data && !error && <div className="panel grid gap-5"><Skeleton label={t("loading")} /><Skeleton label={t("loading")} /></div>}
      {data && !visible.length && (
        <EmptyState>{t("empty")}</EmptyState>
      )}
      {Object.entries(groups).map(([day, rows]) => (
        <section key={day} className="grid gap-3">
          <h2 className={view === "calendar" ? "card-title" : "sr-only"}>{view === "calendar" ? day : t("timeline")}</h2>
          <ol className={view === "calendar" ? "grid gap-3 md:grid-cols-2 xl:grid-cols-3" : "grid gap-3 border-l-2 border-border pl-4 sm:pl-6"}>
            {rows?.map((row) => (
              <li
                key={row._id}
                className="panel grid gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="card-title">{typeName(row.activityType)}</h3>
                  <span className="rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary">{t(row.overdue ? "OVERDUE" : row.status)}</span>
                </div>
                <p>
                  {row.scheduledDate} · {name(data?.farms, row.farmId)} ·{" "}
                  {name(data?.parcels, row.parcelId)}
                </p>
                {row.notes && <p>{row.notes}</p>}
                {row.completedDate && (
                  <p>
                    {t("completedDate")}: {row.completedDate}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {!row.archived && row.status === "PLANNED" && (
                    <>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setEditor(row);
                          setPhotos([]);
                        }}
                      >
                        {t("edit")}
                      </Button>
                      <Button
                        onClick={() =>
                          write(
                            "/" + row._id,
                            {
                              activityType: row.activityType,
                              cropCycleId: row.cropCycleId,
                              scheduledDate: row.scheduledDate,
                              notes: row.notes,
                              status: "COMPLETED",
                              completedDate: new Date()
                                .toISOString()
                                .slice(0, 10),
                              version: row.version,
                            },
                            "PUT",
                          )
                        }
                      >
                        {t("complete")}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() =>
                          write(
                            "/" + row._id,
                            {
                              activityType: row.activityType,
                              cropCycleId: row.cropCycleId,
                              scheduledDate: row.scheduledDate,
                              notes: row.notes,
                              status: "CANCELLED",
                              version: row.version,
                            },
                            "PUT",
                          )
                        }
                      >
                        {t("cancel")}
                      </Button>
                    </>
                  )}
                  {!row.archived && row.status !== "PLANNED" && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        write("/" + row._id + "/archive", {
                          version: row.version,
                        })
                      }
                    >
                      {t("archive")}
                    </Button>
                  )}
                  {row.photoCount > 0 && (
                    <Button
                      variant="outline"
                      onClick={async () => {
                        try {
                          const result = await store.farms<{
                            photos: string[];
                          }>("/activities/" + row._id + "/photos");
                          setPhotos(result.photos);
                        } catch {
                          setError(true);
                        }
                      }}
                    >
                      {t("photos")}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {photos.length > 0 && (
        <section className="rounded-panel bg-card p-4">
          <h2 className="card-title">{t("photos")}</h2>
          <div className="flex flex-wrap gap-3">
            {photos.map((src, i) => (
              <Image
                key={i}
                src={src}
                alt={t("photoAlt", { number: i + 1 })}
                width={128}
                height={128}
                unoptimized
                className="h-32 w-32 rounded-control object-cover"
              />
            ))}
          </div>
          <Button variant="outline" onClick={() => setPhotos([])}>
            {t("close")}
          </Button>
        </section>
      )}
      {page > 1 && <Button variant="outline" onClick={() => setPage((n) => n - 1)}>{t("previous")}</Button>}
      {data?.more && (
        <Button variant="outline" onClick={() => setPage((n) => n + 1)}>
          {t("next")}
        </Button>
      )}
    </DashboardLayout>
  );
}
function ActivityEditor({
  row,
  data,
  locale,
  busy,
  onClose,
  onSave,
}: {
  row?: Activity;
  data?: Data;
  locale: Locale;
  busy: boolean;
  onClose: () => void;
  onSave: (body: object) => void;
}) {
  const t = useTranslations("activities");
  const [farm, setFarm] = useState(row?.farmId ?? "");
  const [parcel, setParcel] = useState(row?.parcelId ?? "");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const photos = await Promise.all(
      f
        .getAll("photos")
        .filter((v) => v instanceof File && v.size)
        .map(
          (v) =>
            new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = reject;
              reader.readAsDataURL(v as File);
            }),
        ),
    );
    onSave({
      ...(row
        ? { version: row.version }
        : { requestId: crypto.randomUUID(), farmId: farm, parcelId: parcel }),
      activityType: String(f.get("activityType")),
      cropCycleId: String(f.get("cropCycleId") || "") || undefined,
      scheduledDate: String(f.get("scheduledDate")),
      notes: String(f.get("notes") || ""),
      status: "PLANNED",
      ...(photos.length ? { photos } : {}),
    });
  }
  return (
    <form
      onSubmit={submit}
      className="grid gap-4 rounded-panel border border-border bg-card p-4 sm:grid-cols-2 sm:p-6"
    >
      <h2 className="card-title sm:col-span-2">{t(row ? "edit" : "add")}</h2>
      <Select
        name="farmId"
        label={t("farm")}
        value={farm}
        onChange={(e) => {
          setFarm(e.target.value);
          setParcel("");
        }}
        disabled={!!row}
        required
      >
        <option value="">{t("choose")}</option>
        {data?.farms
          .filter((x) => x.status === "ACTIVE")
          .map((x) => (
            <option key={x._id} value={x._id}>
              {x.name}
            </option>
          ))}
      </Select>
      <Select
        name="parcelId"
        label={t("parcel")}
        value={parcel}
        onChange={(e) => setParcel(e.target.value)}
        disabled={!!row}
        required
      >
        <option value="">{t("choose")}</option>
        {data?.parcels
          .filter((x) => x.farmId === farm && x.status === "ACTIVE")
          .map((x) => (
            <option key={x._id} value={x._id}>
              {x.name}
            </option>
          ))}
      </Select>
      <Select
        name="cropCycleId"
        label={t("crop")}
        defaultValue={row?.cropCycleId ?? ""}
      >
        <option value="">{t("none")}</option>
        {data?.cycles
          .filter((x) => x.parcelId === parcel)
          .map((x) => (
            <option key={x._id} value={x._id}>
              {data.crops.find((c) => c._id === x.crop)?.[locale]} ·{" "}
              {x._id.slice(-6)}
            </option>
          ))}
      </Select>
      <Select
        name="activityType"
        label={t("type")}
        defaultValue={row?.activityType ?? ""}
        required
      >
        <option value="">{t("choose")}</option>
        {data?.masters.map((x) => (
          <option key={x._id} value={x._id}>
            {x[locale]}
          </option>
        ))}
      </Select>
      <label className="field-label">
        {t("scheduledDate")}
        <input
          name="scheduledDate"
          type="date"
          defaultValue={row?.scheduledDate}
          required
          className="block min-h-11 w-full rounded-control border border-input p-2"
        />
      </label>
      <Textarea
        name="notes"
        label={t("notes")}
        defaultValue={row?.notes ?? ""}
      />
      <label className="field-label">
        {t("photos")}
        <input
          name="photos"
          type="file"
          accept="image/jpeg,image/png"
          multiple
          className="block min-h-11 w-full"
        />
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" loading={busy}>
          {t("save")}
        </Button>
        <Button variant="outline" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </form>
  );
}
