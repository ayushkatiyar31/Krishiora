"use client";
import { useState, useEffect, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Droplets, Leaf, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, TextInput } from "@/components/ui/forms";
import { ConfirmationDialog } from "@/components/ui/interactive";
import { useSession } from "@/features/auth/session";
import { AuthError } from "@/services/auth";

const water = ["method", "waterSource", "availability", "frequency"] as const;
const nutrients = [
  "organicCarbon",
  "nitrogen",
  "phosphorus",
  "potassium",
] as const;
const soil = ["soilType", "ph", "testDate"] as const;
type Kind = "soil" | "irrigation";
type Row = {
  _id: string;
  kind: Kind;
  createdAt: string;
  source?: "FARMER" | "LAB";
  hasCard: boolean;
} & Partial<
  Record<(typeof water)[number] | (typeof soil)[number], string | number>
> &
  Partial<Record<(typeof nutrients)[number], { value: number; unit: string }>>;
type Result = {
  version: number;
  tests: Row[];
  more: boolean;
  writable: boolean;
  irrigation: Row | null;
};
type Editor = { kind: Kind; row?: Row };
type Problem = "badCard" | "badRecord" | "conflict" | "error";

async function imageData(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 2097152)
    throw new AuthError("INVALID_SOIL_CARD");
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new AuthError("INVALID_SOIL_CARD"));
    reader.readAsDataURL(file);
  });
}
async function payload(form: FormData, kind: Kind) {
  const data: Record<string, unknown> = {};
  const read = (name: string) => String(form.get(name) ?? "").trim();
  const invalid = () => {
    throw new AuthError("VALIDATION_FAILED", 400);
  };
  for (const key of kind === "soil" ? soil : water) {
    const value = read(key);
    if (!value) continue;
    if (key === "ph" && !Number.isFinite(Number(value))) invalid();
    data[key] = key === "ph" ? Number(value) : value;
  }
  if (kind === "irrigation") return { data };
  data.source = read("source");
  for (const key of nutrients) {
    const unit = read(key + "Unit"),
      value = read(key);
    if (!unit && !value) continue;
    if (!unit || !value || !Number.isFinite(Number(value))) invalid();
    data[key] = { unit, value: Number(value) };
  }
  const file = form.get("card");
  if (file instanceof File && file.name) {
    if (!file.size || form.has("remove"))
      throw new AuthError("INVALID_SOIL_CARD");
    return { data, card: await imageData(file) };
  }
  return { data, ...(form.has("remove") ? { card: null } : {}) };
}

export function ParcelRecords({ path, name }: { path: string; name: string }) {
  const t = useTranslations("farms");
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 border-t border-border pt-3">
      <Button
        variant="secondary"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Leaf aria-hidden />
        {t("records")}
        <span className="sr-only"> {name}</span>
        <ChevronDown aria-hidden className={open ? "rotate-180" : ""} />
      </Button>
      {open && <Records path={path} />}
    </div>
  );
}
function Records({ path }: { path: string }) {
  const t = useTranslations("farms"),
    locale = useLocale();
  const { store } = useSession();
  const [result, setResult] = useState<Result>();
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [editor, setEditor] = useState<Editor>();
  const [problem, setProblem] = useState<Problem>();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let live = true;
    store
      .farms<Result>(path + "?page=" + page)
      .then((r) => {
        if (live) setResult(r);
      })
      .catch(() => {
        if (live) setProblem("error");
      });
    return () => {
      live = false;
    };
  }, [path, page, refresh, store]);
  function load(n: number) {
    setResult(undefined);
    setEditor(undefined);
    setProblem(undefined);
    setPage(n);
    setRefresh((v) => v + 1);
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem(undefined);
    setSaved(false);
    try {
      await work();
    } catch (e) {
      setProblem(
        e instanceof AuthError
          ? e.message === "INVALID_SOIL_CARD" || e.status === 413
            ? "badCard"
            : e.status === 409
              ? "conflict"
              : e.status === 400
                ? "badRecord"
                : "error"
          : "error",
      );
    } finally {
      setBusy(false);
    }
  }
  function edit(value?: Editor) {
    setProblem(undefined);
    setSaved(false);
    setEditor(value);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || !result || busy) return;
    const form = new FormData(event.currentTarget);
    const { kind, row } = editor;
    void run(async () => {
      const body = await payload(form, kind);
      await store.farms(
        path + "/" + kind + (row ? "/" + row._id : ""),
        { version: result.version, ...body },
        row ? "PUT" : "POST",
      );
      load(1);
      setSaved(true);
    });
  }
  function entry(row: Row) {
    return (
      <div
        key={row._id}
        className="grid gap-3 rounded-control border border-border p-3 motion-safe:transition-shadow hover:shadow-sm"
      >
        {row.source && (
          <strong className="text-primary">{t(row.source)}</strong>
        )}
        <p className="text-sm text-muted-foreground">
          {t("entered")} ·{" "}
          {new Date(row.createdAt).toLocaleDateString(locale, {
            timeZone: "Asia/Kolkata",
          })}
        </p>
        <dl className="grid gap-2">
          {[...soil, ...water, ...nutrients].map((k) => {
            const v = row[k];
            return v === undefined || v === null ? null : (
              <div key={k}>
                <dt className="text-sm text-muted-foreground">{t(k)}</dt>
                <dd className="font-semibold">
                  {typeof v === "object" ? v.value + " " + v.unit : v}
                </dd>
              </div>
            );
          })}
        </dl>
        <div className="flex flex-wrap gap-2">
          {row.hasCard && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const { card } = await store.farms<{ card: string }>(
                    path + "/soil/" + row._id + "/card",
                  );
                  if (!card.startsWith("data:image/jpeg;base64,"))
                    throw Error();
                  const a = document.createElement("a");
                  a.href = card;
                  a.download = "soil-card.jpg";
                  a.click();
                })
              }
            >
              {t("download")}
            </Button>
          )}
          {result?.writable && !editor && (
            <>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => edit({ kind: row.kind, row })}
              >
                {t("editRecord")}
              </Button>
              <ConfirmationDialog
                lang={locale}
                trigger={
                  <Button variant="ghost" disabled={busy}>
                    {t("archive")}
                  </Button>
                }
                title={t("archiveTitle")}
                description={t("archiveRecord")}
                closeLabel={t("cancel")}
                confirmLabel={t("archive")}
                onConfirm={() =>
                  void run(async () => {
                    await store.farms(
                      path + "/" + row.kind + "/" + row._id + "/archive",
                      { version: result.version },
                    );
                    load(1);
                    setSaved(true);
                  })
                }
              />
            </>
          )}
        </div>
      </div>
    );
  }
  const error = problem && (
    <div role="alert" className="grid gap-2 text-destructive">
      <p>{t(problem)}</p>
      {(!result || problem === "conflict") && (
        <Button variant="outline" onClick={() => load(1)}>
          {t("retry")}
        </Button>
      )}
    </div>
  );
  if (!result) return error || <p role="status">{t("recordLoading")}</p>;
  return (
    <div className="mt-4 grid min-w-0 gap-5">
      {saved && <p role="status">{t("saved")}</p>}
      {!editor && error}
      {(["soil", "irrigation"] as const).map((kind) => {
        const isSoil = kind === "soil",
          Icon = isSoil ? Leaf : Droplets;
        const initial = editor?.row;
        return (
          <section key={kind} className="grid min-w-0 gap-3">
            <h4 className="card-title flex items-center gap-2 text-primary">
              <Icon aria-hidden />
              {t(kind)}
            </h4>
            {result.writable && !editor && (isSoil || !result.irrigation) && (
              <Button disabled={busy} onClick={() => edit({ kind })}>
                {t(isSoil ? "addSoil" : "addWater")}
              </Button>
            )}
            {editor?.kind === kind && (
              <form className="grid min-w-0 gap-3" onSubmit={submit}>
                <p>{t("optional")}</p>
                <fieldset disabled={busy} className="grid min-w-0 gap-3">
                  {isSoil ? (
                    <>
                      <Select
                        autoFocus
                        label={t("source")}
                        name="source"
                        required
                        placeholder={t("choose")}
                        defaultValue={initial?.source ?? ""}
                      >
                        {(["FARMER", "LAB"] as const).map((k) => (
                          <option key={k} value={k}>
                            {t(k)}
                          </option>
                        ))}
                      </Select>
                      <TextInput
                        label={t("soilType")}
                        name="soilType"
                        maxLength={100}
                        defaultValue={initial?.soilType}
                      />
                      <label className="field-label">
                        {t("testDate")}
                        <input
                          className="control mt-1 w-full min-w-0"
                          type="date"
                          name="testDate"
                          defaultValue={initial?.testDate}
                        />
                      </label>
                      <TextInput
                        label={t("ph")}
                        inputMode="decimal"
                        name="ph"
                        defaultValue={initial?.ph}
                      />
                      {nutrients.map((k) => (
                        <div
                          key={k}
                          className="grid gap-2 rounded-control bg-secondary p-3"
                        >
                          <TextInput
                            label={t(k)}
                            inputMode="decimal"
                            name={k}
                            defaultValue={initial?.[k]?.value}
                          />
                          <Select
                            name={k + "Unit"}
                            label={t("unit")}
                            aria-label={t(k) + " · " + t("unit")}
                            placeholder={t("unknownUnit")}
                            defaultValue={initial?.[k]?.unit ?? ""}
                          >
                            {(k === "organicCarbon"
                              ? ["%", "g/kg", "mg/kg"]
                              : ["kg/ha", "mg/kg", "ppm"]
                            ).map((u) => (
                              <option key={u}>{u}</option>
                            ))}
                          </Select>
                        </div>
                      ))}
                      <label className="grid min-w-0 gap-2">
                        {t("card")}
                        <input
                          className="min-h-11 w-full min-w-0 file:min-h-11 file:rounded-control file:bg-secondary file:px-3"
                          type="file"
                          name="card"
                          accept="image/jpeg,image/png"
                        />
                      </label>
                      {initial?.hasCard && (
                        <label className="flex min-h-11 items-center gap-2">
                          <input type="checkbox" name="remove" />
                          {t("removeCard")}
                        </label>
                      )}
                    </>
                  ) : (
                    water.map((k) => (
                      <TextInput
                        key={k}
                        autoFocus={k === "method"}
                        name={k}
                        label={t(k)}
                        maxLength={100}
                        defaultValue={initial?.[k]}
                      />
                    ))
                  )}
                </fieldset>
                {error}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" loading={busy}>
                    {t("save")}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => edit()}
                  >
                    {t("cancel")}
                  </Button>
                </div>
              </form>
            )}
            {isSoil ? (
              <>
                <p>{t(result.tests.length ? "history" : "noSoil")}</p>
                {result.tests.map(entry)}
                {!editor && (
                  <div className="flex flex-wrap gap-2">
                    {page > 1 && (
                      <Button variant="outline" onClick={() => load(page - 1)}>
                        {t("recent")}
                      </Button>
                    )}
                    {result.more && (
                      <Button variant="outline" onClick={() => load(page + 1)}>
                        {t("older")}
                      </Button>
                    )}
                  </div>
                )}
              </>
            ) : result.irrigation ? (
              entry(result.irrigation)
            ) : (
              <p>{t("noWater")}</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
