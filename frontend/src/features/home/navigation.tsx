import { ArrowUp, Languages } from "lucide-react";
import { KrishioraLogo } from "@/components/brand";
import { PageContainer } from "@/components/shared";
import { home, type HomeContent } from "./content";
import { MobileMenu } from "./mobile-menu";

type Locale = keyof typeof home;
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

function LanguageLink({ locale }: { locale: Locale }) {
  const other = locale === "hi" ? "en" : "hi";
  return (
    <a
      lang={other}
      hrefLang={other}
      href={other === "hi" ? "/" : "/?lang=en"}
      className="gap-1.5 rounded-full border border-primary px-2 text-sm font-semibold text-primary hover:bg-secondary sm:px-4 sm:text-base"
    >
      <Languages aria-hidden size={18} />
      {home[other].language}
    </a>
  );
}

export function SiteHeader({ locale }: { locale: Locale }) {
  const t = home[locale];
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
          <LanguageLink locale={locale} />
          <MobileMenu label={t.menu}>
            <Navigation content={t} />
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ locale }: { locale: Locale }) {
  const t = home[locale];
  return (
    <footer className="border-t border-border">
      <PageContainer>
        <div className="cluster justify-between">
          <KrishioraLogo locale={locale} />
          <LanguageLink locale={locale} />
        </div>
        <p className="secondary-copy my-4 max-w-2xl">{t.description}</p>
        <Navigation content={t} footer />
        <div className="cluster mt-5 justify-between border-t border-border pt-4">
          <small className="caption" lang="en">
            © {new Date().getFullYear()} Krishiora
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
