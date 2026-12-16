"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ShieldAlert } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
import { localizedPath } from "@/i18n/navigation";
import type { Identity } from "@/services/auth";
import { useSession } from "./session";

type Role = Identity["roles"][number];
type Permission = Identity["permissions"][number];
export function hasAnyRole(user: Identity, roles: readonly Role[]) {
  return (
    user.scope === "regular" &&
    user.accountStatus === "ACTIVE" &&
    user.phoneVerified &&
    user.onboardingCompleted &&
    !user.requiresOnboarding &&
    user.roles.length === 1 &&
    roles.some((role) => user.roles.includes(role))
  );
}
export function hasPermission(user: Identity, permission: Permission) {
  return user.phoneVerified === true && user.permissions.includes(permission);
}
export function canViewDashboard(user: Identity, role: Role = "FARMER") {
  return (
    user.accountStatus === "ACTIVE" &&
    user.onboardingCompleted === true &&
    user.requiresOnboarding === false &&
    user.roles.length === 1 &&
    user.roles[0] === role &&
    hasPermission(
      user,
      role === "FARMER"
        ? "farmer-profile:read:self"
        : "retailer-profile:read:self",
    )
  );
}
export function profileDestination(user: Identity) {
  if (canViewDashboard(user, "RETAILER")) return "retailer/dashboard";
  if (canViewDashboard(user)) return "farmer/dashboard";
  if (hasPermission(user, "farmer-profile:create:self"))
    return "onboarding/farmer";
  if (hasPermission(user, "retailer-profile:create:self"))
    return "onboarding/retailer";
  return "account";
}
export function AuthenticationRequired({
  locale,
  expired,
}: {
  locale: Locale;
  expired: boolean;
}) {
  const t = useTranslations("auth");
  const href = localizedPath(locale, "/login", expired ? "expired=1" : "");
  useEffect(() => {
    window.location.replace(href);
  }, [href]);
  return (
    <>
      <p role="status">{t(expired ? "expired" : "AUTHENTICATION_REQUIRED")}</p>
      <a className={buttonVariants()} href={href}>
        {t("login")}
      </a>
    </>
  );
}

export function AccessDenied({ locale }: { locale: Locale }) {
  const { store, state } = useSession();
  const t = useTranslations("auth");
  const [failed, setFailed] = useState(false);
  return (
    <>
      <ShieldAlert aria-hidden className="text-warning" size={36} />
      <div role="alert">
        <h1 className="card-title">{t("ACCESS_DENIED")}</h1>
        {state.kind === "denied" && state.reason !== "ACCESS_DENIED" && (
          <p className="mt-2">{t(state.reason)}</p>
        )}
      </div>
      <a
        className={buttonVariants({ variant: "outline" })}
        href={localizedPath(locale)}
      >
        {t("home")}
      </a>
      {state.user && hasPermission(state.user, "account:read:self") ? (
        <a
          className={buttonVariants()}
          href={localizedPath(locale, "/account")}
        >
          {t("account")}
        </a>
      ) : (
        <Button
          onClick={() => store.logout(false).catch(() => setFailed(true))}
        >
          {t("logout")}
        </Button>
      )}
      {failed && <p role="alert">{t("logoutFailed")}</p>}
    </>
  );
}

export function RequireAccess({
  locale,
  permission,
  roles,
  children,
}: {
  locale: Locale;
  permission: Permission;
  roles?: readonly Role[];
  children: (user: Identity) => ReactNode;
}) {
  const { state, store } = useSession(true);
  const t = useTranslations("auth");
  if (state.kind === "initializing") return <p role="status">{t("loading")}</p>;
  if (state.kind === "unavailable")
    return (
      <>
        <div role="alert">
          <h1 className="card-title">{t("UNAVAILABLE")}</h1>
        </div>
        <Button onClick={() => store.check(true)}>{t("retry")}</Button>
      </>
    );
  if (state.kind === "denied") return <AccessDenied locale={locale} />;
  if (!state.user)
    return (
      <AuthenticationRequired
        locale={locale}
        expired={state.kind === "expired"}
      />
    );
  if (
    !hasPermission(state.user, permission) ||
    (roles && !hasAnyRole(state.user, roles))
  )
    return <AccessDenied locale={locale} />;
  return children(state.user);
}
