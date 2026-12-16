"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Sprout, MapPin, ClipboardCheck } from "lucide-react";
import { ProfileSteps } from "./profile-steps";
import { TextInput, Select } from "@/components/ui/forms";
import { languageLabels } from "@/config/messages";
import type { Locale } from "@/i18n/locales";
import { AuthError, type FarmerProfile, type Identity } from "@/services/auth";
import { RequireAccess } from "@/features/auth/access";
import { useSession, farmerDraftKey } from "@/features/auth/session";
import {
  activities,
  fromProfile,
  fields,
  optional,
  restore,
  units,
  validate,
  type Errors,
  type Values,
} from "./farmer-input";

export function FarmerOnboarding({ locale }: { locale: Locale }) {
  const { state } = useSession(true);
  const t = useTranslations("auth");
  const complete = state.user?.permissions.includes("farmer-profile:read:self");
  useEffect(() => {
    if (complete) window.location.replace("/" + locale + "/farmer/dashboard");
  }, [complete, locale]);
  if (complete) return <p role="status">{t("loading")}</p>;
  return (
    <RequireAccess locale={locale} permission="farmer-profile:create:self">
      {(user) => <FarmerForm key={user.id} user={user} locale={locale} />}
    </RequireAccess>
  );
}

export function FarmerForm({
  user,
  locale,
  profile,
}: {
  profile?: FarmerProfile;
  user: Identity;
  locale: Locale;
}) {
  const { store } = useSession();
  const t = useTranslations("auth");
  const [initial] = useState(() =>
    profile
      ? { values: fromProfile(profile), step: 0, recovered: false }
      : restore(user),
  );
  const [values, setValues] = useState(initial.values);
  const [step, setStep] = useState(initial.step);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const [storage, setStorage] = useState(true);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const Icon = [MapPin, Sprout, ClipboardCheck][step];
  const headings = ["personal", "farming", "review"] as const;
  function save(next: Values, nextStep: number) {
    setValues(next);
    setStep(nextStep);
    setErrors({});
    setFailure("");
    try {
      if (!profile)
        sessionStorage.setItem(
          farmerDraftKey,
          JSON.stringify({
            id: user.id,
            values: next,
            step: nextStep,
            until: Date.now() + 1800000,
          }),
        );
    } catch {
      setStorage(false);
    }
    if (nextStep !== step) requestAnimationFrame(() => title.current?.focus());
  }
  function change(patch: Partial<Values>) {
    save({ ...values, ...patch }, step);
  }
  function error(key: keyof Values) {
    const issue = errors[key];
    return issue ? t(issue) : undefined;
  }
  async function submit() {
    if (locked.current) return;
    const { errors: issues, data } = validate(values);
    const first = fields.find((f) => issues[f]);
    const invalid =
      first ??
      (step > 0
        ? (["majorCrops", "landSize", "landUnit"] as const).find(
            (f) => issues[f],
          )
        : undefined);
    if (invalid) {
      setStep(first ? 0 : 1);
      setErrors(issues);
      requestAnimationFrame(() => document.getElementById(invalid)?.focus());
      return;
    }
    if (step < 2) {
      save(values, step + 1);
      return;
    }
    locked.current = true;
    setBusy(true);
    setFailure("");
    try {
      if (profile) {
        await store.updateFarmer({ ...data, version: profile.version });
        window.location.replace("/" + locale + "/farmer/dashboard#profile");
      } else await store.createFarmer(data);
    } catch (e) {
      const code = e instanceof AuthError ? e.message : "";
      const message =
        profile && e instanceof AuthError && e.status === 409
          ? "profileConflict"
          : (
              [
                "NETWORK",
                "TIMEOUT",
                "RATE_LIMIT_EXCEEDED",
                "AUTHENTICATION_REQUIRED",
                "ACCESS_DENIED",
              ] as const
            ).find((k) => k === code);
      setFailure(
        t(
          message ??
            (code === "INVALID_FARMER_PROFILE"
              ? "profileInvalid"
              : "UNAVAILABLE"),
        ),
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const rows = [
    ...fields.map((k) => [t(k), values[k].trim()]),
    [t("preferredLanguage"), languageLabels[values.preferredLanguage]],
    [t("activities"), values.activities.map((a) => t(a)).join(", ")],
    [t("majorCrops"), values.majorCrops],
    [
      t("landSize"),
      values.landUnit
        ? values.landSize + " " + t(units.find((u) => u === values.landUnit)!)
        : "",
    ],
  ];
  return (
    <ProfileSteps
      editing={!!profile}
      locale={locale}
      step={step}
      headings={headings.map((key) => t(key))}
      Icon={Icon}
      title={title}
      description={t(
        step === 0
          ? "requiredNote"
          : step === 1
            ? "optionalNote"
            : profile
              ? "confirmEdit"
              : "profileConfirm",
      )}
      recovered={initial.recovered}
      storage={storage}
      busy={busy}
      failure={failure}
      submit={submit}
      back={() => save(values, step - 1)}
      skip={
        !profile && step === 1
          ? () => save({ ...values, ...optional }, 2)
          : undefined
      }
      rows={rows}
    >
      {step === 0 && (
        <>
          {fields.map((k) => (
            <TextInput
              key={k}
              id={k}
              label={t(k)}
              required
              maxLength={k === "fullName" ? 120 : 80}
              value={values[k]}
              error={error(k)}
              onChange={(e) => change({ [k]: e.target.value })}
            />
          ))}
          <Select
            label={t("preferredLanguage")}
            id="preferredLanguage"
            required
            value={values.preferredLanguage}
            onChange={(e) =>
              change({
                preferredLanguage: e.target.value === "hi" ? "hi" : "en",
              })
            }
          >
            {(["hi", "en"] as const).map((l) => (
              <option lang={l} key={l} value={l}>
                {languageLabels[l]}
              </option>
            ))}
          </Select>
        </>
      )}
      {step === 1 && (
        <>
          <fieldset className="min-w-0">
            <legend className="field-label mb-2">{t("activities")}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {activities.map((a) => {
                const checked = values.activities.includes(a);
                return (
                  <label
                    key={a}
                    className={
                      "relative flex min-h-12 cursor-pointer items-center gap-3 rounded-control border p-3 focus-within:outline-2 focus-within:outline-primary " +
                      (checked ? "border-primary bg-secondary" : "border-input")
                    }
                  >
                    <input
                      type="checkbox"
                      className="h-11 w-5 shrink-0 -my-3"
                      checked={checked}
                      onChange={() =>
                        change({
                          activities: checked
                            ? values.activities.filter((item) => item !== a)
                            : [...values.activities, a],
                        })
                      }
                    />
                    {t(a)}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div>
            <TextInput
              label={t("majorCrops")}
              id="majorCrops"
              aria-describedby="crop-hint"
              maxLength={420}
              value={values.majorCrops}
              error={error("majorCrops")}
              onChange={(e) => change({ majorCrops: e.target.value })}
            />
            <p id="crop-hint" className="caption mt-1">
              {t("cropHint")}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput
              label={t("landSize")}
              id="landSize"
              inputMode="decimal"
              maxLength={12}
              value={values.landSize}
              error={error("landSize")}
              onChange={(e) => change({ landSize: e.target.value })}
            />
            <Select
              label={t("landUnit")}
              id="landUnit"
              placeholder={t("selectUnit")}
              value={values.landUnit}
              error={error("landUnit")}
              onChange={(e) => change({ landUnit: e.target.value })}
            >
              {units.map((u) => (
                <option key={u} value={u}>
                  {t(u)}
                </option>
              ))}
            </Select>
          </div>
        </>
      )}
    </ProfileSteps>
  );
}
