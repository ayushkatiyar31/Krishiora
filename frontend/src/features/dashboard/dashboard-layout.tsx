import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { LogOut, type LucideIcon } from "lucide-react";
import { KrishioraLogo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button } from "@/components/ui/button";
import { languageLabels } from "@/config/messages";
import type { Locale } from "@/i18n/locales";
import { useSession } from "@/features/auth/session";

export function DashboardLayout({
  locale,
  language,
  navigationLabel,
  links,
  children,
}: {
  locale: Locale;
  language: string;
  navigationLabel?: string;
  links: { href: string; label: string; icon: LucideIcon }[];
  children: ReactNode;
}) {
  const t = useTranslations("auth");
  const { store } = useSession();
  const [logout, setLogout] = useState<"idle" | "busy" | "failed">("idle");
  return (
    <div
      lang={locale}
      className="mx-auto min-h-dvh max-w-7xl px-3 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:pb-10 [overflow-wrap:anywhere]"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3">
        <a href={"/" + locale}>
          <KrishioraLogo locale={locale} className="w-10" />
        </a>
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
      </header>
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[12rem_minmax(0,1fr)]">
        {links.length > 0 && (
          <nav
            aria-label={navigationLabel ?? t("dashboard")}
            className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] shadow-panel lg:sticky lg:top-6 lg:flex-col lg:gap-2 lg:rounded-panel lg:border lg:p-2"
          >
            {links.map(({ href, label, icon: Icon }) => (
              <a
                key={href}
                href={href}
                className="flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-control px-1 py-2 text-center text-sm font-semibold text-primary hover:bg-secondary focus-visible:bg-secondary lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base"
              >
                <Icon aria-hidden size={21} />
                {label}
              </a>
            ))}
          </nav>
        )}
        <main className="grid min-w-0 gap-6 max-lg:[&_*]:scroll-mb-24 [&_section]:scroll-mt-4">
          {children}
        </main>
      </div>
    </div>
  );
}
