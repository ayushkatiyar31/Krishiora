"use client";
import { useEffect, useState } from "react";

import { useTranslations } from "next-intl";
import { CircleCheck, LogOut } from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button, buttonVariants } from "@/components/ui/button";
import { audienceHint } from "./audience";
import { ConfirmationDialog } from "@/components/ui/interactive";
import type { Locale } from "@/i18n/locales";
import { AuthError, mask, type Identity } from "@/services/auth";
import { useSession } from "./session";
import { Login } from "./login";
import {
  RequireAccess,
  AccessDenied,
  hasPermission,
  profileDestination,
} from "./access";

type Props = {
  page: "login" | "account";
  locale: Locale;
  labels: Record<Locale, string>;
  language: string;
};
export function AuthView(props: Props) {
  const { locale, page, labels, language } = props;
  const { state, store } = useSession(true);
  const t = useTranslations("auth");
  const target =
    state.user && page === "login"
      ? hasPermission(state.user, "onboarding:select-role:self")
        ? "onboarding/role"
        : profileDestination(state.user)
      : null;
  useEffect(() => {
    document.documentElement.lang = locale;
    if (target)
      window.location.replace(
        "/" +
          locale +
          "/" +
          target +
          (target === "onboarding/role" ? audienceHint() : ""),
      );
  }, [target, locale]);
  const switcher = (
    <LanguageSwitcher value={locale} labels={labels} label={language} />
  );
  if (
    !target &&
    page === "login" &&
    ["expired", "unauthenticated"].includes(state.kind)
  )
    return <Login {...props} expired={state.kind === "expired"} />;
  return (
    <section className="grid min-w-0 content-center gap-5 p-5 sm:p-10">
      <div className="flex justify-end">{switcher}</div>
      {page === "account" ? (
        <RequireAccess locale={locale} permission="account:read:self">
          {(user) => <Profile {...props} user={user} />}
        </RequireAccess>
      ) : state.kind === "denied" ? (
        <AccessDenied locale={locale} />
      ) : state.kind === "unavailable" ? (
        <>
          <div role="alert">
            <h1 className="card-title">{t("UNAVAILABLE")}</h1>
          </div>
          <Button onClick={() => store.check(true)}>{t("retry")}</Button>
        </>
      ) : (
        <p role="status">{t("loading")}</p>
      )}
    </section>
  );
}
function Profile({ user, locale, labels }: Props & { user: Identity }) {
  const { store } = useSession();
  const t = useTranslations("auth");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function logout(all: boolean) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await store.logout(all);
    } catch (error) {
      setFailed(true);
      if (error instanceof AuthError && error.status === 401)
        await store.check();
    } finally {
      setBusy(false);
    }
  }
  const rows = [
    [t("phone"), mask(user.phoneNumber)],
    [t("language"), labels[user.preferredLanguage]],
    [t("verified"), t(user.phoneVerified ? "yes" : "no")],
    [t("status"), t(user.accountStatus)],
    ...(hasPermission(user, "retailer-profile:read:self")
      ? [
          [
            t("businessStatus"),
            t(
              user.businessVerificationStatus === "UNVERIFIED"
                ? "unverified"
                : "statusUnknown",
            ),
          ],
        ]
      : []),
    ...user.roles.map((role) => [t("role"), t(role)]),
    [t("setup"), t(user.onboardingCompleted ? "yes" : "no")],
  ];
  return (
    <>
      <h1 className="section-title">{user.fullName || t("account")}</h1>
      {hasPermission(user, "retailer-profile:read:self") && (
        <>
          <p className="rounded-control bg-secondary p-4 text-primary">
            {t("shopSaved")}
          </p>
          <a
            className="font-semibold underline"
            href={"/" + locale + "/retailer/dashboard"}
          >
            {t("shopDashboard")}
          </a>
        </>
      )}
      {hasPermission(user, "farmer-profile:read:self") && (
        <>
          <p className="flex gap-2 rounded-control bg-secondary p-4 text-primary">
            <CircleCheck aria-hidden className="shrink-0" />
            {t("profileSaved")}
          </p>
          <a
            className="font-semibold underline"
            href={"/" + locale + "/farmer/dashboard"}
          >
            {t("dashboard")}
          </a>
        </>
      )}
      {user.requiresOnboarding && (
        <p className="flex gap-2 rounded-control bg-secondary p-4 text-primary">
          <CircleCheck aria-hidden className="shrink-0" />
          {t(
            user.roles[0] === "FARMER"
              ? "farmerNext"
              : user.roles[0] === "RETAILER"
                ? "retailerNext"
                : "pending",
          )}
        </p>
      )}
      {hasPermission(user, "farmer-profile:create:self") && (
        <a
          href={"/" + locale + "/onboarding/farmer"}
          className={buttonVariants()}
        >
          {t("farmerTitle")}
        </a>
      )}
      {hasPermission(user, "retailer-profile:create:self") && (
        <a
          href={"/" + locale + "/onboarding/retailer"}
          className={buttonVariants()}
        >
          {t("retailerTitle")}
        </a>
      )}
      {hasPermission(user, "onboarding:select-role:self") && (
        <a
          href={"/" + locale + "/onboarding/role"}
          className={buttonVariants()}
        >
          {t("chooseRole")}
        </a>
      )}
      <dl className="divide-y divide-border">
        {rows.map(([name, value]) => (
          <div key={name} className="flex flex-wrap justify-between gap-2 py-2">
            <dt>{name}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {failed && (
        <p role="alert" className="text-error">
          {t("logoutFailed")}
        </p>
      )}
      <div className="grid gap-2">
        <Button loading={busy} onClick={() => logout(false)}>
          <LogOut aria-hidden />
          {t("logout")}
        </Button>
        {hasPermission(user, "sessions:revoke:self") && (
          <ConfirmationDialog
            lang={locale}
            trigger={
              <Button disabled={busy} variant="outline">
                {t("all")}
              </Button>
            }
            title={t("confirm")}
            description={t("detail")}
            closeLabel={t("cancel")}
            confirmLabel={t("all")}
            onConfirm={() => logout(true)}
          />
        )}
      </div>
    </>
  );
}
