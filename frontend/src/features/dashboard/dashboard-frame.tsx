"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { KrishioraLogo } from "@/components/brand";
import type { Locale } from "@/i18n/locales";
export type FrameProps = {
  locale: Locale;
  navigationLabel: string;
  actions: ReactNode;
  links: { href: string; label: string; icon: LucideIcon }[];
  children: ReactNode;
};
export function DashboardFrame({
  locale,
  navigationLabel,
  actions,
  links,
  children,
}: FrameProps) {
  const pathname = usePathname();
  const activeLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const link = activeLink.current, nav = link?.parentElement;
    if (link && nav && window.innerWidth < 1024) nav.scrollTo({ left: link.offsetLeft - nav.clientWidth / 2 + link.clientWidth / 2, behavior: "instant" });
  }, [pathname, links]);
  return (
    <div
      lang={locale}
      className="mx-auto min-h-dvh max-w-[92rem] px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 xl:px-10 lg:pb-10 [overflow-wrap:anywhere]"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 sm:py-4">
        <a href={"/" + locale}>
          <KrishioraLogo locale={locale} className="w-10" />
        </a>
        {actions}{" "}
      </header>
      <div className="mt-5 grid items-start gap-5 lg:mt-7 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8">
        {links.length > 0 && (
          <nav
            aria-label={navigationLabel}
            className="fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto border-t border-border bg-card pb-[env(safe-area-inset-bottom)] shadow-panel lg:sticky lg:top-6 lg:flex-col lg:gap-1 lg:rounded-panel lg:border lg:p-2 lg:shadow-panel"
          >
            {links.map(({ href, label, icon: Icon }) => (
              <a
                key={href}
                ref={!href.includes("#") && pathname === href ? activeLink : undefined}
                href={href}
                aria-current={!href.includes("#") && pathname === href ? "page" : undefined}
                className="dashboard-nav-link flex min-h-16 min-w-20 flex-1 shrink-0 flex-col items-center justify-center gap-1 rounded-control px-1 py-2 text-center text-xs font-semibold text-primary hover:bg-secondary focus-visible:bg-secondary sm:text-sm lg:min-h-12 lg:min-w-0 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base"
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
