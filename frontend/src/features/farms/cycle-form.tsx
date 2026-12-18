"use client";
import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Select, TextInput } from "@/components/ui/forms";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
import type { Parcel } from "./types";

export const seasons = ["KHARIF", "RABI", "ZAID", "OTHER"] as const;
export const stages = [
  "PLANNED",
  "SOWN",
  "GROWING",
  "HARVESTED",
  "FAILED",
  "CANCELLED",
] as const;
type Stage = (typeof stages)[number];
export const nextStages: Record<Stage, Stage[]> = {
  PLANNED: ["PLANNED", "SOWN", "CANCELLED"],
  SOWN: ["SOWN", "GROWING", "HARVESTED", "FAILED"],
  GROWING: ["GROWING", "HARVESTED", "FAILED"],
  HARVESTED: [],
  FAILED: [],
  CANCELLED: [],
};
export type Cycle = {
  _id: string;
  parcelId: string;
  farmId: string;
  status: Stage;
  crop: string;
  season: (typeof seasons)[number];
  area: number;
  unit: Parcel["unit"];
  variety: string;
  sowingDate: string;
  expectedHarvest?: string;
  actualHarvest?: string;
  failureDate?: string;
  actualYield?: number;
  yieldUnit?: "kg" | "tonne" | "quintal";
  version: number;
  archived: boolean;
};
export type Options = {
  items: Cycle[];
  more: boolean;
  masters: ({ _id: string } & Record<Locale, string>)[];
  farms: { _id: string; name: string; status: string }[];
  parcels: {
    _id: string;
    farmId: string;
    name: string;
    status: string;
    area: number;
    unit: Parcel["unit"];
  }[];
};
export function plotLabel(data: Options, p: Options["parcels"][number]) {
  return data.farms.find((f) => f._id === p.farmId)?.name + " · " + p.name;
}
export function available(data: Options) {
  return data.parcels.filter(
    (p) =>
      p.status === "ACTIVE" &&
      data.farms.some((f) => f._id === p.farmId && f.status === "ACTIVE"),
  );
}
export function CycleForm({
  data,
  row,
  initial,
  busy,
  save,
  cancel,
}: {
  data: Options;
  row?: Cycle;
  initial?: string;
  busy: boolean;
  save: (body: object) => void;
  cancel: () => void;
}) {
  const t = useTranslations("farms"),
    locale = useLocale() as Locale;
  const [stage, setStage] = useState<Stage>(row?.status ?? "PLANNED");
  const [plot, setPlot] = useState(row?.parcelId ?? initial ?? "");
  const [requestId] = useState(() => crypto.randomUUID());
  const parcel = available(data).find((p) => p._id === plot);
  const fixed = !!row && row.status !== "PLANNED";
  const ended = stage === "FAILED" || stage === "HARVESTED";
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!parcel || busy) return;
    const form = new FormData(e.currentTarget);
    const value = (key: string) =>
      String(form.get(key) ?? "").trim() || undefined;
    save({
      ...(row ? { version: row.version } : { requestId, parcelId: plot }),
      crop: fixed ? row.crop : value("crop"),
      status: stage,
      season: value("season"),
      variety: value("variety"),
      area: Number(value("area")),
      unit: parcel.unit,
      sowingDate: value("sowingDate"),
      expectedHarvest: value("expectedHarvest"),
      actualHarvest: value("actualHarvest"),
      failureDate: value("failureDate"),
      actualYield: value("actualYield")
        ? Number(value("actualYield"))
        : undefined,
      yieldUnit: value("yieldUnit"),
    });
  }
  return (
    <form
      onSubmit={submit}
      className="grid gap-4 rounded-panel border border-border bg-card p-4 sm:p-6"
    >
      <h2 className="section-title">{t(row ? "cycleEdit" : "registerCrop")}</h2>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <Select
          autoFocus={!row}
          label={t("plot")}
          required
          disabled={!!row}
          placeholder={t("chooseParcel")}
          value={plot}
          onChange={(e) => setPlot(e.target.value)}
        >
          {available(data).map((p) => (
            <option key={p._id} value={p._id}>
              {plotLabel(data, p)} · {p.area} {t(p.unit)}
            </option>
          ))}
        </Select>
        <Select
          label={t("crop")}
          name="crop"
          required
          disabled={fixed}
          placeholder={t("chooseCrop")}
          defaultValue={row?.crop ?? ""}
        >
          {data.masters.map((m) => (
            <option key={m._id} value={m._id}>
              {m[locale]}
            </option>
          ))}
        </Select>
        <TextInput
          label={t("variety")}
          name="variety"
          maxLength={100}
          defaultValue={row?.variety}
        />
        <Select
          label={t("season")}
          name="season"
          required
          placeholder={t("season")}
          defaultValue={row?.season ?? ""}
        >
          {seasons.map((k) => (
            <option key={k} value={k}>
              {t(k)}
            </option>
          ))}
        </Select>
        <Select
          label={t("filter")}
          autoFocus={!!row}
          value={stage}
          onChange={(e) => setStage(e.target.value as Stage)}
        >
          {(row
            ? nextStages[row.status]
            : stages.filter((k) => k !== "CANCELLED")
          ).map((k) => (
            <option key={k} value={k}>
              {t(k)}
            </option>
          ))}
        </Select>
        <TextInput
          label={t("area") + (parcel ? " · " + t(parcel.unit) : "")}
          name="area"
          inputMode="decimal"
          required
          pattern="[0-9]*[.]?[0-9]+"
          defaultValue={row?.area}
        />
        <p className="text-sm text-muted-foreground sm:col-span-2">
          {t("cycleArea")}
        </p>
        {(
          [
            "sowingDate",
            "expectedHarvest",
            "actualHarvest",
            "failureDate",
          ] as const
        ).map((k) =>
          (k === "actualHarvest" && stage !== "HARVESTED") ||
          (k === "failureDate" && stage !== "FAILED") ? null : (
            <label key={k} className="field-label grid min-w-0 gap-1">
              {t(k === "sowingDate" && stage === "PLANNED" ? "plannedDate" : k)}
              <input
                className="control"
                type="date"
                name={k}
                required={k !== "expectedHarvest" || !ended}
                readOnly={fixed && k === "sowingDate"}
                defaultValue={row?.[k]}
              />
            </label>
          ),
        )}
        {stage === "HARVESTED" && (
          <>
            <TextInput
              name="actualYield"
              inputMode="decimal"
              pattern="[0-9]*[.]?[0-9]+"
              label={t("actualYield")}
            />
            <Select
              label={t("yieldUnit")}
              name="yieldUnit"
              placeholder={t("unknownUnit")}
            >
              {(["kg", "quintal", "tonne"] as const).map((k) => (
                <option key={k} value={k}>
                  {t(k)}
                </option>
              ))}
            </Select>
          </>
        )}
      </fieldset>
      <p>{t("terminalHint")}</p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {t("save")}
        </Button>
        <Button variant="outline" disabled={busy} onClick={cancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
