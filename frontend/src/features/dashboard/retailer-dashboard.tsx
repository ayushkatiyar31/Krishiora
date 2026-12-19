"use client";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Store,
  MapPin,
  Package,
  ChartColumn,
  Users,
  ReceiptText,
  MessagesSquare,
  Warehouse,
  TrendingUp,
  ShieldAlert,
  Settings,
  Pencil,
  House,
  PanelsTopLeft,
} from "lucide-react";
import {
  RequireAccess,
  AccessDenied,
  canViewDashboard,
  hasPermission,
} from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { ShopForm } from "@/features/onboarding/retailer-form";
import { categories, products } from "@/features/onboarding/retailer-input";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/display";
import type { Identity } from "@/services/auth";
import type { Locale } from "@/i18n/locales";
import { DashboardLayout } from "./dashboard-layout";
import { useProfile } from "./use-profile";

type Props = { locale: Locale; language: string; upcoming: string };
const tools = [
  [Warehouse, "inventory"],
  [Store, "storefront"],
  [MessagesSquare, "enquiries"],
  [ReceiptText, "billing"],
  [ChartColumn, "analytics"],
  [Users, "customers"],
  [TrendingUp, "demandInsights"],
] as const;
const panel = "rounded-panel border border-border bg-card p-4 sm:p-6";
export function RetailerDashboard(props: Props) {
  return (
    <RequireAccess
      locale={props.locale}
      permission="retailer-profile:read:self"
    >
      {(user) =>
        canViewDashboard(user, "RETAILER") ? (
          <Shop key={user.id} user={user} {...props} />
        ) : (
          <AccessDenied locale={props.locale} />
        )
      }
    </RequireAccess>
  );
}
function Shop({
  user,
  locale,
  language,
  upcoming,
}: Props & { user: Identity }) {
  const t = useTranslations("auth");
  const { store } = useSession();
  const edit = useSearchParams().get("edit") === "1";
  const canEdit = hasPermission(user, "retailer-profile:update:self");
  const { result: p, retry } = useProfile(store.readRetailer, edit);
  const root = "/" + locale + "/retailer/dashboard",
    account = "/" + locale + "/account";
  if (edit && !canEdit) return <AccessDenied locale={locale} />;
  if (!p) return <p role="status">{t("loading")}</p>;
  if (typeof p === "string")
    return (
      <main className="mx-auto grid max-w-lg gap-4 p-6">
        <h1 className="section-title">{t("shopDashboard")}</h1>
        <p role="alert">
          {t(p === "missingProfile" ? "shopMissing" : "UNAVAILABLE")}
        </p>
        <Button onClick={retry}>{t("retry")}</Button>
        <a className={buttonVariants({ variant: "outline" })} href={account}>
          {t("account")}
        </a>
      </main>
    );
  const category = categories.find((c) => c === p.businessCategory);
  const selected = products.filter((k) => p.productCategories.includes(k));
  if (!category || selected.length !== p.productCategories.length)
    return <p role="alert">{t("UNAVAILABLE")}</p>;
  const links = [
    { href: "#overview", label: t("overview"), icon: House },
    { href: "#profile", label: t("myShop"), icon: Store },
    { href: "#products", label: t("shopProducts"), icon: Package },
    { href: "#tools", label: t("shopTools"), icon: PanelsTopLeft },
  ];
  return (
    <DashboardLayout
      locale={locale}
      language={language}
      navigationLabel={t("shopDashboard")}
      links={
        edit
          ? links.map((link) => ({ ...link, href: root + link.href }))
          : links
      }
    >
      {edit ? (
        <ShopForm user={user} profile={p} locale={locale} />
      ) : (
        <>
          <section
            id="overview"
            className="overflow-hidden rounded-panel bg-primary text-primary-foreground"
          >
            <div aria-hidden className="flex h-4">
              {Array.from({ length: 16 }, (_, i) => (
                <span
                  key={i}
                  className={
                    i % 2
                      ? "flex-1 rounded-b-full bg-leaf"
                      : "flex-1 rounded-b-full bg-secondary"
                  }
                />
              ))}
            </div>
            <div className="flex items-center justify-between gap-4 p-5 sm:p-8">
              <div>
                <p className="font-medium">
                  {t("greeting", { name: p.ownerName })}
                </p>
                <h1 className="section-title my-3 text-primary-foreground">
                  {p.shopName}
                </h1>
                <p className="flex items-start gap-2">
                  <MapPin aria-hidden size={20} className="shrink-0" />
                  {[p.villageCity, p.district, p.state].join(", ")}
                </p>
              </div>
              <Store
                className="hidden shrink-0 text-secondary sm:block"
                size={88}
                strokeWidth={1.3}
                aria-hidden
              />
            </div>
          </section>
          <section className={panel}>
            <div className="flex flex-wrap items-center gap-3">
              <ShieldAlert className="text-warning" aria-hidden />
              <h2 className="card-title">{t("businessStatus")}</h2>
              <Badge>
                {t(
                  p.businessVerificationStatus === "UNVERIFIED"
                    ? "unverified"
                    : "statusUnknown",
                )}
              </Badge>
            </div>
            <p className="mt-3">{t("verificationNote")}</p>
            <a
              className={buttonVariants({ variant: "outline", className: "mt-4" })}
              href={"/" + locale + "/retailer/verification"}
            >
              {t("openVerification")}
            </a>
            <a
              className={buttonVariants({ variant: "outline", className: "mt-4" })}
              href={"/" + locale + "/retailer/management"}
            >
              {t("shopManagement")}
            </a>
          </section>
          <section id="profile" className={panel}>
            <h2 className="card-title">{t("retailerTitle")}</h2>
            <dl className="my-5 grid gap-4 sm:grid-cols-2">
              {(
                [
                  "ownerName",
                  "businessCategory",
                  "contactNumber",
                  "address",
                  "villageCity",
                  "district",
                  "state",
                  "pinCode",
                  "status",
                ] as const
              ).map((key) => (
                <div key={key}>
                  <dt className="secondary-copy">{t(key)}</dt>
                  <dd className="font-semibold">
                    {key === "status"
                      ? t(user.accountStatus)
                      : key === "businessCategory"
                        ? t(category)
                        : p[key]}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              {canEdit && (
                <a className={buttonVariants()} href={root + "?edit=1"}>
                  <Pencil size={18} aria-hidden />
                  {t("editProfile")}
                </a>
              )}
              <a
                className={buttonVariants({ variant: "outline" })}
                href={account}
              >
                <Settings size={18} aria-hidden />
                {t("account")}
              </a>
            </div>
          </section>
          <section id="products" className={panel}>
            <h2 className="card-title">{t("productCategories")}</h2>
            <ul className="my-3 flex flex-wrap gap-2">
              {selected.map((k) => (
                <li
                  key={k}
                  className="rounded-full bg-secondary px-4 py-2 font-medium text-primary"
                >
                  {t(k)}
                </li>
              ))}
            </ul>
            <p className="secondary-copy">{t("categoryNote")}</p>
          </section>
          <section id="tools">
            <h2 className="card-title mb-3">{t("shopTools")}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {tools.map(([Icon, key]) => (
                <li
                  key={key}
                  className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-card p-4"
                >
                  <Icon aria-hidden className="text-primary" />
                  <span className="grow font-medium">{t(key)}</span>
                  <Badge>{upcoming}</Badge>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </DashboardLayout>
  );
}
