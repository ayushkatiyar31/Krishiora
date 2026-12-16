import { useState } from "react";
import { useTranslations } from "next-intl";
import { LogOut } from "lucide-react";
import { DashboardFrame, type FrameProps } from "./dashboard-frame";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { languageLabels } from "@/config/messages";

import { useSession } from "@/features/auth/session";

export function DashboardLayout({
  locale,
  language,
  navigationLabel,
  links,
  children,
}: Pick<FrameProps, "locale" | "links" | "children"> & {
  language: string;
  navigationLabel?: string;
}) {
  const t = useTranslations("auth");
  const { store } = useSession();
  const [logout, setLogout] = useState<"idle" | "busy" | "failed">("idle");
  return (
    <DashboardFrame
      locale={locale}
      links={links}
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
