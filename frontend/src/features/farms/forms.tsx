"use client";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { TextInput, Select, Textarea } from "@/components/ui/forms";
import type { Farm, Parcel } from "./types";

type FormProps<T> = {
  initial?: T;
  busy: boolean;
  save: (values: Record<string, unknown>) => Promise<void>;
  cancel: () => void;
};
export function FarmForm({ initial, busy, save, cancel }: FormProps<Farm>) {
  const t = useTranslations("farms");
  const [invalid, setInvalid] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const latitude = String(f.get("latitude") ?? "").trim();
    const longitude = String(f.get("longitude") ?? "").trim();
    if (
      !!latitude !== !!longitude ||
      (latitude &&
        (!Number.isFinite(Number(latitude)) ||
          !Number.isFinite(Number(longitude)) ||
          Math.abs(Number(latitude)) > 90 ||
          Math.abs(Number(longitude)) > 180))
    ) {
      setInvalid(true);
      return;
    }
    const values = Object.fromEntries(
      ["name", "state", "district", "village", "ownershipType"].map((k) => [
        k,
        String(f.get(k)).trim(),
      ]),
    );
    if (Object.values(values).some((v) => !v)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    await save({
      ...values,
      ...(latitude
        ? { latitude: Number(latitude), longitude: Number(longitude) }
        : {}),
      ...(initial ? { version: initial.version } : {}),
    });
  }
  return (
    <form onSubmit={submit} className="grid gap-5">
      <p className="text-muted-foreground">{t("required")}</p>
      <fieldset disabled={busy} className="grid min-w-0 gap-5 sm:grid-cols-2">
        {(["name", "state", "district", "village"] as const).map((key) => (
          <TextInput
            key={key}
            name={key}
            label={t(key)}
            defaultValue={initial?.[key]}
            maxLength={100}
            required
          />
        ))}
        <Select
          name="ownershipType"
          label={t("ownershipType")}
          defaultValue={initial?.ownershipType ?? "OWNED"}
          required
        >
          {(["OWNED", "LEASED", "SHARED"] as const).map((key) => (
            <option key={key} value={key}>
              {t(key)}
            </option>
          ))}
        </Select>
        <p
          id="coordinates-hint"
          className="self-center text-sm text-muted-foreground"
        >
          {t("coordinatesHint")}
        </p>
        {(["latitude", "longitude"] as const).map((key) => (
          <TextInput
            key={key}
            name={key}
            label={t(key)}
            inputMode="decimal"
            defaultValue={initial?.[key]}
            maxLength={20}
            aria-describedby="coordinates-hint"
          />
        ))}
      </fieldset>
      {invalid && (
        <p role="alert" className="text-destructive">
          {t("invalid")}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {t("save")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={cancel}
        >
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
export function ParcelForm({ initial, busy, save, cancel }: FormProps<Parcel>) {
  const t = useTranslations("farms");
  const [invalid, setInvalid] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const area = Number(f.get("area"));
    const name = String(f.get("name")).trim();
    if (!name || !Number.isFinite(area) || area < 0.000001 || area > 1000000) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    await save({
      name,
      area,
      unit: f.get("unit"),
      description: String(f.get("description") ?? "").trim(),
      ...(initial ? { version: initial.version } : {}),
    });
  }
  return (
    <form onSubmit={submit} className="grid gap-5">
      <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <TextInput
          name="name"
          label={t("parcelName")}
          defaultValue={initial?.name}
          required
          maxLength={100}
          autoFocus
        />
        <TextInput
          name="area"
          label={t("area")}
          inputMode="decimal"
          defaultValue={initial?.area}
          required
          maxLength={20}
        />
        <Select
          name="unit"
          label={t("unit")}
          defaultValue={initial?.unit ?? "ACRE"}
          required
        >
          {(["ACRE", "HECTARE", "BIGHA"] as const).map((key) => (
            <option key={key} value={key}>
              {t(key)}
            </option>
          ))}
        </Select>
        <Textarea
          name="description"
          label={t("description")}
          defaultValue={initial?.description}
          maxLength={500}
        />
      </fieldset>
      <p className="text-sm text-muted-foreground">{t("regionalHint")}</p>
      {invalid && (
        <p role="alert" className="text-destructive">
          {t("invalid")}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>
          {t("save")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={cancel}
        >
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
