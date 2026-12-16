"use client";
import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { BadgeCheck, Check, ArrowRight, Store, Wheat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Landscape } from "@/features/home/landscape";
import { RequireAccess } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { AuthError, type Identity } from "@/services/auth";
import type { Locale } from "@/i18n/locales";

type Role = Identity["roles"][number];
const errors = [
  "INVALID_ROLE_SELECTION",
  "ROLE_ALREADY_SELECTED",
  "ONBOARDING_NOT_ELIGIBLE",
  "PHONE_VERIFICATION_REQUIRED",
  "ACCOUNT_NOT_PENDING",
  "ACCESS_DENIED",
  "RATE_LIMIT_EXCEEDED",
  "NETWORK",
  "TIMEOUT",
  "AUTHENTICATION_REQUIRED",
] as const;

export function RolePicker({ locale }: { locale: Locale }) {
  const { state } = useSession(true);
  const t = useTranslations("auth");
  const redirect = state.user?.permissions.includes(
    "farmer-profile:create:self",
  )
    ? "onboarding/farmer"
    : state.user &&
        (state.user.roles.length > 0 || state.user.accountStatus === "ACTIVE")
      ? "account"
      : null;
  useEffect(() => {
    if (redirect) window.location.replace("/" + locale + "/" + redirect);
  }, [locale, redirect]);
  if (redirect) return <p role="status">{t("loading")}</p>;
  return (
    <RequireAccess locale={locale} permission="onboarding:select-role:self">
      {(user) => <Choice key={user.id} locale={locale} />}
    </RequireAccess>
  );
}

function Choice({ locale }: { locale: Locale }) {
  const t = useTranslations("auth");
  const { store } = useSession();
  const [choice, setChoice] = useState<Role>();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState("");
  const retailerFirst = useSearchParams().get("audience") === "retailer";
  const options: Role[] = retailerFirst
    ? ["RETAILER", "FARMER"]
    : ["FARMER", "RETAILER"];
  async function submit() {
    if (!choice || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await store.selectRole(choice);
    } catch (e) {
      const code =
        e instanceof AuthError
          ? errors.find((key) => key === e.message)
          : undefined;
      setError(t(code ?? "UNAVAILABLE"));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-4 py-2 text-sm font-semibold text-primary">
        <BadgeCheck size={20} aria-hidden />
        {t("verified")}
      </span>
      <h1 className="section-title">{t("roleWelcome")}</h1>
      <form
        className="grid w-full min-w-0 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={busy} className="min-w-0">
          <legend className="mx-auto mb-6 text-lg">{t("roleQuestion")}</legend>
          <div className="grid gap-4 md:grid-cols-2">
            {options.map((role) => {
              const selected = choice === role;
              const farmer = role === "FARMER";
              const Icon = farmer ? Wheat : Store;
              return (
                <label
                  key={role}
                  className={
                    "relative overflow-hidden rounded-panel border-2 text-left shadow-panel focus-within:outline-3 focus-within:outline-offset-4 focus-within:outline-primary " +
                    (selected
                      ? "border-primary bg-secondary"
                      : "border-border bg-card hover:border-primary")
                  }
                >
                  <input
                    type="radio"
                    className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                    name="role"
                    value={role}
                    checked={selected}
                    onChange={() => {
                      setChoice(role);
                      setError("");
                    }}
                    aria-labelledby={role}
                    aria-describedby={role + "-detail"}
                  />
                  <span
                    aria-hidden
                    className="relative block h-20 overflow-hidden bg-background md:h-32"
                  >
                    {farmer ? <Landscape /> : <ShopIllustration />}
                    <span className="absolute bottom-2 left-4 rounded-full bg-card p-2 text-primary shadow-panel md:p-3">
                      <Icon size={32} />
                    </span>
                    <span
                      className={
                        "absolute top-3 right-3 grid size-7 place-items-center rounded-full border-2 border-primary " +
                        (selected ? "bg-primary text-card" : "bg-card")
                      }
                    >
                      {selected && <Check size={18} strokeWidth={3} />}
                    </span>
                  </span>
                  <span className="block p-4 md:p-6">
                    <span id={role} className="card-title block text-primary">
                      {t(farmer ? "chooseFarmer" : "chooseRetailer")}
                    </span>
                    <span id={role + "-detail"} className="mt-1 block">
                      {t(farmer ? "farmDescription" : "shopDescription")}
                      <span className="mt-2 block text-sm leading-relaxed">
                        {t(farmer ? "farmPlans" : "shopPlans")}
                      </span>
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <p className="text-sm" id="confirmation">
          {t("roleConfirmation")}
        </p>
        {error && (
          <p role="alert" className="font-semibold text-error">
            {error}
          </p>
        )}
        <Button
          type="submit"
          aria-describedby="confirmation"
          disabled={!choice}
          loading={busy}
          size="lg"
          className="w-full sm:mx-auto sm:w-72"
        >
          {t(busy ? "savingRole" : "continueRole")}
          <ArrowRight aria-hidden />
        </Button>
      </form>
      <a
        href={"/" + locale + "/account"}
        className="font-semibold text-primary underline underline-offset-4"
      >
        {t("account")}
      </a>
    </>
  );
}

function ShopIllustration() {
  return (
    <svg
      className="block size-full bg-secondary"
      viewBox="0 0 360 128"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden
    >
      <circle cx="251" cy="37" r="23" className="fill-earth" />
      <path d="M0 92Q95 30 194 78T360 68V128H0Z" className="fill-leaf" />
      <path d="M0 100Q172 74 360 108V128H0Z" className="fill-success" />
      <path d="M106 45H254V114H106Z" className="fill-card" />
      <path
        d="M116 63H167V114H116ZM178 63H244V99H178Z"
        className="fill-primary"
      />
      <path d="M173 96H249V114H173Z" className="fill-earth" />
      {[186, 210, 234].map((x) => (
        <circle key={x} cx={x} cy="87" r="9" className="fill-leaf" />
      ))}
      <path d="M105 22H255L264 46H96Z" className="fill-earth" />
      {Array.from({ length: 7 }, (_, i) => (
        <path
          key={i}
          d="M0 46V48a12 12 0 0 0 24 0V46Z"
          transform={"translate(" + (96 + i * 24) + " 0)"}
          className={i % 2 ? "fill-card" : "fill-primary"}
        />
      ))}
      <path
        d="M100 115H260"
        className="stroke-foreground"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}
