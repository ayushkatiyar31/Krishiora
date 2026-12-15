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

type SiteProps = { locale: Locale; content: HomeContent };
const links = ["top", "services", "farmers", "retailers", "about"] as const;

function Navigation({
  content: t,
  footer = false,
}: {
  content: HomeContent;
  footer?: boolean;
}) {
  return (
    <nav
      aria-label={t.nav}
      className={
        footer ? "flex flex-wrap gap-x-6" : "grid lg:flex lg:gap-5 xl:gap-8"
      }
    >
      {(footer ? [...links, "faq" as const] : links).map((id) => (
        <a
          key={id}
          href={"#" + id}
          className="justify-start font-semibold hover:text-primary hover:underline"
        >
          {t[id]}
        </a>
      ))}
    </nav>
  );
}

export function SiteHeader({ locale, content: t }: SiteProps) {
  return (
    <header id="top" className="relative z-10 border-b border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-1 px-3 py-3 sm:px-6 lg:px-10 lg:py-4">
        <a
          href="#top"
          className="[&_[lang=en]]:text-xl sm:[&_[lang=en]]:text-2xl"
        >
          <KrishioraLogo className="w-8 sm:w-11" />
        </a>
        <div className="hidden lg:block">
          <Navigation content={t} />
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
            <Navigation content={t} />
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
        <p className="secondary-copy my-4 max-w-2xl">{t.description}</p>
        <Navigation content={t} footer />
        <div className="cluster mt-5 justify-between border-t border-border pt-4">
          <small className="caption">
            {footer("copyright", { year: String(new Date().getFullYear()) })}
          </small>
          <a
            href="#top"
            className="gap-2 font-semibold text-primary hover:underline"
          >
            {t.back}
            <ArrowUp aria-hidden size={18} />
          </a>
        </div>
      </PageContainer>
    </footer>
  );
}
