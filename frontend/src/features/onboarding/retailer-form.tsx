"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { UserRound, Store, Package, ClipboardCheck } from "lucide-react";
import {
  TextInput,
  PhoneInput,
  Select,
  FieldError,
} from "@/components/ui/forms";
import { RequireAccess } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import {
  AuthError,
  type RetailerProfile,
  type Identity,
} from "@/services/auth";
import type { Locale } from "@/i18n/locales";
import { ProfileSteps } from "./profile-steps";
import {
  shopValues,
  categories,
  products,
  places,
  references,
  steps,
  restore,
  saveDraft,
  validate,
  type Values,
  type Errors,
} from "./retailer-input";

export function RetailerOnboarding({ locale }: { locale: Locale }) {
  const { state } = useSession(true);
  const t = useTranslations("auth");
  const complete = state.user?.permissions.includes(
    "retailer-profile:read:self",
  );
  useEffect(() => {
    if (complete) window.location.replace("/" + locale + "/retailer/dashboard");
  }, [complete, locale]);
  if (complete) return <p role="status">{t("loading")}</p>;
  return (
    <RequireAccess locale={locale} permission="retailer-profile:create:self">
      {(user) => <ShopForm key={user.id} user={user} locale={locale} />}
    </RequireAccess>
  );
}

export function ShopForm({
  user,
  locale,
  profile,
}: {
  profile?: RetailerProfile;
  user: Identity;
  locale: Locale;
}) {
  const t = useTranslations("auth");
  const { store } = useSession();
  const [initial] = useState(() =>
    profile
      ? { values: shopValues(profile), step: 0, recovered: false }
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
  function save(next: Values, index = step) {
    setValues(next);
    setStep(index);
    setErrors({});
    setFailure("");
    try {
      if (!profile) saveDraft(user.id, next, index);
    } catch {
      setStorage(false);
    }
    if (index !== step) requestAnimationFrame(() => title.current?.focus());
  }
  function field(key: Exclude<keyof Values, "productCategories">) {
    const problem = errors[key];
    return {
      id: key,
      label: t(key),
      required: key !== "registrationNumber" && key !== "licenceNumber",
      value: values[key],
      error: problem ? t(problem) : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        save({ ...values, [key]: e.target.value }),
    };
  }
  async function submit() {
    if (locked.current) return;
    const { errors: issues, data } = validate(values);
    for (const [index, keys] of steps.entries()) {
      if (index > step) break;
      const bad = keys.find((k) => issues[k]);
      if (bad) {
        setStep(index);
        setErrors(issues);
        requestAnimationFrame(() => document.getElementById(bad)?.focus());
        return;
      }
    }
    if (step < 3) {
      save(values, step + 1);
      return;
    }
    locked.current = true;
    setBusy(true);
    setFailure("");
    try {
      if (profile) {
        await store.updateRetailer(data, profile.version);
        window.location.replace("/" + locale + "/retailer/dashboard#profile");
      } else await store.createRetailer(data);
    } catch (e) {
      const code = e instanceof AuthError ? e.message : "";
      if (code === "INVALID_PHONE_NUMBER") {
        setStep(0);
        setErrors({ contactNumber: code });
        requestAnimationFrame(() =>
          document.getElementById("contactNumber")?.focus(),
        );
      } else {
        const msg =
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
            msg ??
              (code === "INVALID_RETAILER_PROFILE"
                ? "profileInvalid"
                : "UNAVAILABLE"),
          ),
        );
      }
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const category = categories.find((c) => c === values.businessCategory);
  const rows = steps
    .flat()
    .map((key) => [
      t(key),
      key === "productCategories"
        ? values.productCategories.map((p) => t(p)).join(", ")
        : key === "businessCategory" && category
          ? t(category)
          : values[key].trim(),
    ]);
  return (
    <ProfileSteps
      editing={!!profile}
      retailer
      locale={locale}
      step={step}
      headings={[
        t("ownerStep"),
        t("shopStepTitle"),
        t("productStep"),
        t("review"),
      ]}
      Icon={[UserRound, Store, Package, ClipboardCheck][step]}
      title={title}
      description={t(
        step === 3
          ? profile
            ? "confirmEdit"
            : "shopConfirm"
          : step === 2
            ? "productHint"
            : "requiredNote",
      )}
      recovered={initial.recovered}
      storage={storage}
      busy={busy}
      failure={failure}
      submit={submit}
      back={() => save(values, step - 1)}
      rows={rows}
    >
      {step === 0 && (
        <>
          <TextInput
            {...field("ownerName")}
            maxLength={120}
            autoComplete="name"
          />
          <div>
            <PhoneInput
              {...field("contactNumber")}
              maxLength={40}
              aria-describedby="contactHint"
            />
            <p id="contactHint" className="caption mt-1">
              {t("contactHint")}
            </p>
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <TextInput
            {...field("shopName")}
            maxLength={120}
            autoComplete="organization"
          />
          <Select
            {...field("businessCategory")}
            placeholder={t("chooseCategory")}
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {t(c)}
              </option>
            ))}
          </Select>
          <div className="grid gap-4 sm:grid-cols-2">
            {places.map((k) => (
              <TextInput key={k} {...field(k)} maxLength={80} />
            ))}
            <TextInput
              {...field("pinCode")}
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={6}
            />
          </div>
          <TextInput
            {...field("address")}
            maxLength={250}
            placeholder={t("addressHint")}
          />
        </>
      )}
      {step === 2 && (
        <>
          <fieldset
            className="min-w-0"
            aria-describedby={
              errors.productCategories ? "product-error" : undefined
            }
          >
            <legend className="field-label mb-2">
              {t("productCategories")}
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {products.map((p, i) => {
                const checked = values.productCategories.includes(p);
                return (
                  <label
                    key={p}
                    className={
                      "flex min-h-12 cursor-pointer items-center gap-3 rounded-control border p-3 focus-within:outline-2 focus-within:outline-primary " +
                      (checked ? "border-primary bg-secondary" : "border-input")
                    }
                  >
                    <input
                      id={i === 0 ? "productCategories" : undefined}
                      type="checkbox"
                      className="-my-3 h-11 w-5 shrink-0"
                      checked={checked}
                      onChange={() =>
                        save({
                          ...values,
                          productCategories: checked
                            ? values.productCategories.filter(
                                (item) => item !== p,
                              )
                            : [...values.productCategories, p],
                        })
                      }
                    />
                    {t(p)}
                  </label>
                );
              })}
            </div>
            {errors.productCategories && (
              <FieldError id="product-error">{t("badProducts")}</FieldError>
            )}
          </fieldset>
          <p className="caption" id="referenceHint">
            {t("referenceHint")}
          </p>
          {references.map((k) => (
            <TextInput
              {...field(k)}
              key={k}
              aria-describedby="referenceHint"
              autoComplete="off"
              maxLength={64}
            />
          ))}
        </>
      )}
    </ProfileSteps>
  );
}
