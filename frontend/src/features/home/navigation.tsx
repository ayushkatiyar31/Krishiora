import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/language-switcher";
import { languageLabels, messages } from "@/config/messages";
import { KrishioraLogo } from "@/components/brand";
import { PageContainer } from "@/components/shared";
import type { HomeContent } from "./content";
import type { Locale } from "@/i18n/locales";
import { MobileMenu } from "./mobile-menu";
import { AccountLink } from "@/features/auth/account-link";

import { PublicLink } from "./public-link";
import { paths } from "./routes";
import { localizedPath } from "@/i18n/navigation";
type SiteProps = { locale: Locale; content: HomeContent };
const links = ["top", "services", "farmers", "retailers", "about"] as const;

function Navigation({
  content: t,
  locale,
  footer = false,
}: {
  locale: Locale;
  content: HomeContent;
  footer?: boolean;
}) {
  return (
    <nav
      aria-label={footer ? t.footerNav : t.nav}
      className={
        footer
          ? "mt-4 flex flex-wrap gap-x-6"
          : "grid lg:flex lg:gap-4 xl:gap-7"
      }
    >
      {(footer ? [...links, "faq" as const] : links).map((id) => (
        <PublicLink
          key={id}
          label={t[id]}
          href={
            id === "faq"
              ? localizedPath(locale, paths.about) + "#faq"
              : localizedPath(locale, paths[id])
          }
        />
      ))}
    </nav>
  );
}

export function SiteHeader({ locale, content: t }: SiteProps) {
  return (
    <header id="top" className="relative z-10 border-b border-border bg-card">
      <div className="site-width flex flex-wrap items-center justify-between gap-1 py-3 lg:py-4">
        <a
          href={localizedPath(locale)}
          className="[&_[lang]]:text-xl sm:[&_[lang]]:text-2xl"
        >
          <KrishioraLogo locale={locale} className="w-8 sm:w-11" />
        </a>
        <div className="hidden lg:block">
          <Navigation locale={locale} content={t} />
        </div>
        <div className="flex items-center gap-1 sm:gap-3">
          <div className="hidden sm:block">
            <AccountLink locale={locale} header />
          </div>
          <LanguageSwitcher
            value={locale}
            label={messages[locale].ui.language}
            labels={languageLabels}
          />
          <MobileMenu label={t.menu}>
            <Navigation locale={locale} content={t} />
            <div className="sm:hidden">
              <AccountLink locale={locale} header />
            </div>
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}

export async function SiteFooter({ locale, content: t }: SiteProps) {
  const footer = await getTranslations("footer");
  return (
    <footer className="border-t border-border">
      <PageContainer>
        <div className="cluster justify-between">
          <KrishioraLogo locale={locale} />
          <LanguageSwitcher
            value={locale}
            label={messages[locale].ui.language}
            labels={languageLabels}
          />
        </div>
        <Navigation locale={locale} content={t} footer />
        <div className="cluster mt-5 justify-between border-t border-border pt-4">
          <small className="caption">
            {footer("copyright", { year: String(new Date().getFullYear()) })}
          </small>
          <Link
            prefetch={false}
            href="#top"
            className="gap-2 font-semibold text-primary hover:underline"
          >
            {t.back}
            <ArrowUp aria-hidden size={18} />
          </Link>
        </div>
      </PageContainer>
    </footer>
  );
}
