"use client";
import type { ReactNode, RefObject } from "react";
import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/forms";
import type { Locale } from "@/i18n/locales";

export function ProfileSteps({
  locale,
  step,
  headings,
  Icon,
  title,
  description,
  editing = false,
  retailer = false,
  recovered,
  storage,
  busy,
  failure,
  submit,
  back,
  skip,
  rows,
  children,
}: {
  locale: Locale;
  step: number;
  headings: readonly string[];
  Icon: LucideIcon;
  title: RefObject<HTMLHeadingElement | null>;
  description: string;
  editing?: boolean;
  retailer?: boolean;
  recovered: boolean;
  storage: boolean;
  busy: boolean;
  failure: string;
  submit: () => Promise<void>;
  back: () => void;
  skip?: () => void;
  rows: string[][];
  children: ReactNode;
}) {
  const t = useTranslations("auth");
  const review = step === headings.length - 1;
  return (
    <section className="w-full min-w-0 max-w-xl text-left">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="section-title">
          {t(
            editing
              ? "editProfile"
              : retailer
                ? "retailerTitle"
                : "farmerTitle",
          )}
        </h1>
        <span
          role="status"
          className="shrink-0 rounded-full bg-secondary px-3 py-2 text-sm font-semibold text-primary"
        >
          {t(retailer ? "shopStep" : "progressLabel", { step: step + 1 })}
        </span>
      </div>
      <div aria-hidden className="mb-5 flex gap-2">
        {headings.map((key, index) => (
          <span
            key={key}
            className={
              "h-2 flex-1 rounded-full " +
              (index <= step ? "bg-primary" : "bg-border")
            }
          />
        ))}
      </div>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="grid min-w-0 gap-5 rounded-panel border border-border bg-card p-4 shadow-panel sm:p-7"
      >
        <div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-secondary p-3 text-primary">
              <Icon aria-hidden />
            </span>
            <h2 tabIndex={-1} ref={title} className="card-title">
              {headings[step]}
            </h2>
          </div>
          <p className="secondary-copy mt-3">{description}</p>
        </div>
        {recovered && (
          <p role="status" className="text-primary">
            {t("draftRecovered")}
          </p>
        )}
        {children}
        {review && (
          <dl className="min-w-0 divide-y divide-border">
            {rows.map(([label, value]) => (
              <div key={label} className="grid gap-1 py-2 sm:grid-cols-2">
                <dt className="secondary-copy">{label}</dt>
                <dd className="font-semibold [overflow-wrap:anywhere]">
                  {value || t("profileMissing")}
                </dd>
              </div>
            ))}
          </dl>
        )}
        <p className="caption">
          {t(editing ? "editNote" : storage ? "draftNote" : "noStorage")}
        </p>
        {failure && <FieldError id="profile-error">{failure}</FieldError>}
        <div className="flex flex-wrap gap-3">
          {step > 0 && (
            <Button disabled={busy} variant="outline" onClick={back}>
              {t("backStep")}
            </Button>
          )}
          {skip && (
            <Button variant="outline" onClick={skip}>
              {t("skipStep")}
            </Button>
          )}
          <Button
            className="grow basis-full sm:basis-auto"
            type="submit"
            loading={busy}
          >
            {t(
              busy
                ? "profileBusy"
                : review
                  ? editing
                    ? "saveChanges"
                    : "saveProfile"
                  : "continueRole",
            )}
          </Button>
        </div>
      </form>
      <div className="mt-3 text-center">
        <a
          className="font-semibold text-primary underline"
          href={
            "/" +
            locale +
            (editing
              ? retailer
                ? "/retailer/dashboard#profile"
                : "/farmer/dashboard#profile"
              : "/account")
          }
        >
          {t(editing ? "cancel" : "account")}
        </a>
      </div>
    </section>
  );
}
