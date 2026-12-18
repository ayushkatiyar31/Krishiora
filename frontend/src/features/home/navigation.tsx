import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/language-switcher";
import { languageLabels, messages } from "@/config/messages";
import { KrishioraLogo } from "@/components/brand";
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
}: {
  locale: Locale;
  content: HomeContent;
}) {
  return (
    <nav
      aria-label={t.nav}
      className="grid lg:flex lg:gap-4 xl:gap-7"
    >
      {links.map((id) => (
        <PublicLink
          key={id}
          label={t[id]}
          href={localizedPath(locale, paths[id])}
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
    <footer className="border-t border-border bg-secondary/30">
      <div className="site-width flex flex-wrap items-center justify-between gap-x-8 gap-y-5 py-6 sm:py-8">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href={localizedPath(locale)} aria-label={messages[locale].brand.name}>
            <KrishioraLogo locale={locale} className="w-8" />
          </Link>
          <p className="text-sm text-muted-foreground">{messages[locale].brand.tagline}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <Link href={localizedPath(locale, paths.about) + "#faq"} className="font-medium text-primary underline-offset-4 hover:underline">{t.faq}</Link>
          <Link href="#top" className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline-offset-4 hover:underline">
            {t.back}<ArrowUp aria-hidden size={18} />
          </Link>
          <small className="text-muted-foreground">{footer("copyright", { year: String(new Date().getFullYear()) })}</small>
        </div>
      </div>
    </footer>
  );
}
