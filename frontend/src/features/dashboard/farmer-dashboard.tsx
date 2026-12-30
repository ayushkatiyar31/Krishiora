"use client";
import { ProfitInvitation } from "@/features/profit/invitation";
import { DemandInvitation } from "@/features/demand/invitation";

import { useProfile } from "./use-profile";
import { FarmSummary } from "@/features/farms/summary";
import { WeatherSummary } from "@/features/farms/weather";
import { MandiSummary } from "@/features/markets/mandi";
import { AlertSummary } from "@/features/alerts/farmer-alerts";
import { SaathiDiscoveryCard } from "@/features/saathi/discovery-card";
import { CropHealthInvitation } from "@/features/crop-health/invitation";
import { TwinInvitation } from "@/features/twin/invitation";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  House,
  Wheat,
  LayoutGrid,
  UserRound,
  MapPin,
  CircleCheck,
  ChevronDown,
  Pencil,
  Settings,
  Sprout,
  LandPlot,
  MessagesSquare,
} from "lucide-react";
import {
  RequireAccess,
  AccessDenied,
  canViewDashboard,
  hasPermission,
} from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { FarmerForm } from "@/features/onboarding/farmer-form";
import { fromProfile, units } from "@/features/onboarding/farmer-input";
import { Landscape } from "@/features/home/landscape";
import { services } from "@/features/home/services";
import type { HomeContent } from "@/features/home/content";
import { languageLabels } from "@/config/messages";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/display";
import { mask, type Identity } from "@/services/auth";
import type { Locale } from "@/i18n/locales";
import { DashboardLayout } from "./dashboard-layout";

type Props = Pick<HomeContent, "modules" | "upcoming"> & {
  locale: Locale;
  language: string;
};
const panel = "rounded-panel border border-border bg-card p-4 sm:p-6";
export function FarmerDashboard(props: Props) {
  const { locale } = props;
  return (
    <RequireAccess locale={locale} permission="farmer-profile:read:self">
      {(user) =>
        canViewDashboard(user) ? (
          <Dashboard key={user.id} user={user} {...props} />
        ) : (
          <AccessDenied locale={locale} />
        )
      }
    </RequireAccess>
  );
}

function Dashboard({
  user,
  locale,
  language,
  modules,
  upcoming,
}: Props & { user: Identity }) {
  const { store } = useSession();
  const t = useTranslations("auth");
  const s = useTranslations("saathi");
  const edit = useSearchParams().get("edit") === "1";
  const canEdit = hasPermission(user, "farmer-profile:update:self");
  const { result, retry } = useProfile(store.readFarmer, edit);
  const root = "/" + locale + "/farmer/dashboard";
  const account = "/" + locale + "/account";
  if (!result) return <p role="status">{t("loading")}</p>;
  if (typeof result === "string")
    return (
      <main className="mx-auto grid max-w-lg gap-4 p-6">
        <h1 className="section-title">{user.fullName || t("dashboard")}</h1>
        <p role="alert">{t(result)}</p>
        <Button onClick={retry}>{t("retry")}</Button>
        <a className={buttonVariants({ variant: "outline" })} href={account}>
          {t("account")}
        </a>
      </main>
    );
  const profile = result;
  const values = fromProfile(profile);
  const unit = units.find((u) => u === profile.landUnit);
  const locationText = [profile.village, profile.district, profile.state].join(
    ", ",
  );
  const links = [
    { href: "#overview", label: t("overview"), icon: House },
    { href: "/" + locale + "/farmer/farms", label: t("myFarm"), icon: Wheat },
    { href: "/" + locale + "/farmer/shops", label: t("nearbyShops"), icon: MapPin },
    { href: "#services", label: t("servicesTitle"), icon: LayoutGrid },
    { href: "#profile", label: t("myProfile"), icon: UserRound },
  ];
  if (edit && !canEdit) return <AccessDenied locale={locale} />;
  return (
    <DashboardLayout
      locale={locale}
      language={language}
      links={
        edit
          ? links.map((link) => ({
              ...link,
              href: link.href.startsWith("#") ? root + link.href : link.href,
            }))
          : links
      }
    >
      {edit ? (
        <FarmerForm profile={profile} user={user} locale={locale} />
      ) : (
        <>
          {hasPermission(user, "saathi:use:self") && <SaathiDiscoveryCard locale={locale} />}
          {hasPermission(user, "crop-health:use:self") && <CropHealthInvitation locale={locale} />}
          {hasPermission(user, "twins:manage:self") && <TwinInvitation locale={locale} />}
          {hasPermission(user, "farms:manage:self") && <DemandInvitation locale={locale} />}
          {hasPermission(user,"profit:manage:self") && <ProfitInvitation locale={locale} />}
          <FarmSummary locale={locale} />
          <WeatherSummary locale={locale} />
          <MandiSummary locale={locale} />
          <AlertSummary locale={locale} />
          <section
            id="overview"
            className="relative overflow-hidden rounded-panel bg-secondary"
          >
            <div className="relative z-10 p-5 sm:w-3/5 sm:p-8">
              <p className="font-semibold text-primary">{t("dashboard")}</p>
              <h1 className="section-title my-3">
                {t("greeting", { name: profile.fullName })}
              </h1>
              <p className="flex items-start gap-2">
                <MapPin className="shrink-0" aria-hidden size={20} />
                {locationText}
              </p>
              <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-primary">
                <CircleCheck className="shrink-0" size={18} aria-hidden />
                {t("profileSaved")}
              </p>
            </div>
            <div className="h-32 overflow-hidden sm:absolute sm:inset-y-0 sm:right-0 sm:h-auto sm:w-2/5 sm:[mask-image:linear-gradient(to_right,transparent,black_25%)]">
              <div className="h-full w-[160%] -translate-x-[37.5%]">
                <Landscape />
              </div>
            </div>
          </section>
          <section
            aria-label={t("quickActions")}
            className="flex flex-wrap gap-2"
          >
            {hasPermission(user, "saathi:use:self") && <a className={buttonVariants({ variant: "outline" })} href={`/${locale}/farmer/saathi`}><MessagesSquare size={18} aria-hidden />{s("title")}</a>}
            {canEdit && (
              <a className={buttonVariants()} href={root + "?edit=1"}>
                <Pencil aria-hidden size={18} />
                {t("editProfile")}
              </a>
            )}
            <a
              className={buttonVariants({ variant: "outline" })}
              href={account}
            >
              <Settings aria-hidden size={18} />
              {t("account")}
            </a>
          </section>
          <section id="farm">
            <h2 className="card-title mb-3">{t("myFarm")}</h2>
            <dl className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  [Wheat, t("majorCrops"), profile.majorCrops.join(", ")],
                  [
                    Sprout,
                    t("activities"),
                    values.activities.map((a) => t(a)).join(", "),
                  ],
                  [
                    LandPlot,
                    t("landSize"),
                    unit ? values.landSize + " " + t(unit) : "",
                  ],
                ] as const
              ).map(([Icon, label, value]) => (
                <div className={panel} key={label}>
                  <dt className="flex items-center gap-2 text-primary">
                    <Icon aria-hidden className="shrink-0" />
                    {label}
                  </dt>
                  <dd className="mt-3 font-semibold">
                    {value || t("profileMissing")}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          <section id="services">
            <h2 className="card-title">{t("servicesTitle")}</h2>
            <p className="secondary-copy my-2">{t("serviceHint")}</p>
            <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {services.map(([key, , Icon]) => key === "saathi" && hasPermission(user, "saathi:use:self") ? <a key={key} className="grid gap-3 rounded-panel border border-border bg-card p-4 transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2" href={`/${locale}/farmer/saathi`}><Icon className="text-primary" aria-hidden /><strong>{s("title")}</strong><p>{s("intro")}</p></a> : (
                <details
                  key={key}
                  className="group rounded-panel border border-border bg-card"
                >
                  <summary className="flex min-h-16 cursor-pointer items-center gap-3 rounded-panel p-4 hover:bg-secondary">
                    <Icon className="shrink-0 text-primary" aria-hidden />
                    <span className="grid min-w-0 justify-items-start gap-1">
                      <strong lang="en">
                        {key[0].toUpperCase() + key.slice(1)}
                      </strong>
                      {modules[key][0]}
                      <Badge>{upcoming}</Badge>
                    </span>
                    <ChevronDown
                      className="ml-auto shrink-0 group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <p className="px-4 pb-4">{modules[key][1]}</p>
                </details>
              ))}
            </div>
          </section>
          <section id="profile" className={panel}>
            <h2 className="card-title">{t("farmerTitle")}</h2>
            <dl className="my-4 grid gap-4 sm:grid-cols-2">
              {(
                [
                  "fullName",
                  "village",
                  "district",
                  "state",
                  "phone",
                  "preferredLanguage",
                ] as const
              ).map((key) => (
                <div key={key}>
                  <dt className="secondary-copy">{t(key)}</dt>
                  <dd className="font-semibold">
                    {key === "phone"
                      ? mask(user.phoneNumber)
                      : key === "preferredLanguage"
                        ? languageLabels[profile.preferredLanguage]
                        : profile[key]}
                  </dd>
                </div>
              ))}
            </dl>
            {canEdit && (
              <a
                className={buttonVariants({ variant: "outline" })}
                href={root + "?edit=1"}
              >
                {t("editProfile")}
              </a>
            )}
          </section>
        </>
      )}
    </DashboardLayout>
  );
}
