import { useState } from "react";
import { useTranslations } from "next-intl";
import { Leaf, LogOut, MessagesSquare, Sprout, ChartNoAxesCombined, Wallet } from "lucide-react";
import { DashboardFrame, type FrameProps } from "./dashboard-frame";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { languageLabels, messages } from "@/config/messages";

import { useSession } from "@/features/auth/session";
import { hasAnyRole, hasPermission } from "@/features/auth/access";

export function DashboardLayout({
  locale,
  language,
  navigationLabel,
  links: originalLinks,
  children,
}: Pick<FrameProps, "locale" | "links" | "children"> & {
  language: string;
  navigationLabel?: string;
}) {
  const t = useTranslations("auth");
  const { store, state } = useSession();
  const demandPath = `/${locale}/farmer/demand`;
  const demandLinks = state.user && hasPermission(state.user, "farms:manage:self") && !originalLinks.some(l => l.href === demandPath) ? [...originalLinks, { href: demandPath, label: messages[locale].demand.title, icon: ChartNoAxesCombined }] : originalLinks;
  const links = state.user && hasPermission(state.user,"profit:manage:self") && !demandLinks.some(l=>l.href===`/${locale}/farmer/profit`) ? [...demandLinks,{href:`/${locale}/farmer/profit`,label:messages[locale].profit.title,icon:Wallet}] : demandLinks;
  const saathiPath = `/${locale}/farmer/saathi`;
  const showSaathi = state.user && hasAnyRole(state.user, ["FARMER"]) && hasPermission(state.user, "saathi:use:self");
  // Keep the existing five-slot mobile dashboard navigation. Services remain a real page section.
  const assistantLinks = showSaathi && !links.some((link) => link.href === saathiPath)
    ? [...links.filter((link) => !link.href.endsWith("#services")), { href: saathiPath, label: t("saathiNavigation"), icon: MessagesSquare }]
    : links;
  const cropPath = `/${locale}/farmer/crop-health`;
  const visibleLinks = state.user && hasAnyRole(state.user, ["FARMER"]) && hasPermission(state.user, "crop-health:use:self") && !assistantLinks.some((link) => link.href === cropPath) ? [...assistantLinks, { href: cropPath, label: messages[locale].cropHealth.title, icon: Leaf }] : assistantLinks;
  const [logout, setLogout] = useState<"idle" | "busy" | "failed">("idle");
  return (
    <DashboardFrame
      locale={locale}
      links={state.user && hasPermission(state.user, "twins:manage:self") && !visibleLinks.some(l => l.href === `/${locale}/farmer/twin`) ? [...visibleLinks, { href: `/${locale}/farmer/twin`, label: messages[locale].twin.title, icon: Sprout }] : visibleLinks}
      navigationLabel={navigationLabel ?? t("dashboard")}
      actions={
        <>
          {" "}
          <div className="flex flex-wrap items-center gap-2">
            <LanguageSwitcher
              value={locale}
              labels={languageLabels}
              label={language}
            />
            <Button
              variant="outline"
              loading={logout === "busy"}
              onClick={async () => {
                setLogout("busy");
                try {
                  await store.logout(false);
                } catch {
                  setLogout("failed");
                }
              }}
            >
              <LogOut aria-hidden size={18} />
              {t("logout")}
            </Button>
          </div>
          {logout === "failed" && (
            <p className="basis-full" role="alert">
              {t("logoutFailed")}
            </p>
          )}
        </>
      }
    >
      {children}
    </DashboardFrame>
  );
}
