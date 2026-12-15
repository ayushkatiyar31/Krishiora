"use client";

import { Languages } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { locales, type Locale } from "@/i18n/locales";
import { localizedPath } from "@/i18n/navigation";

export function LanguageSwitcher({
  value,
  labels,
  label,
  onSwitch,
}: {
  value: Locale;
  labels: Record<Locale, string>;
  label: string;
  onSwitch?: (locale: Locale) => void;
}) {
  const path = usePathname();
  const query = useSearchParams();
  return (
    <div role="group" aria-label={label} className="cluster">
      {locales
        .filter((locale) => locale !== value)
        .map((locale) => (
          <a
            key={locale}
            lang={locale}
            hrefLang={locale}
            href={localizedPath(locale, path, query.toString())}
            onClick={(event) => {
              if (
                onSwitch &&
                !event.metaKey &&
                !event.ctrlKey &&
                !event.shiftKey
              ) {
                event.preventDefault();
                onSwitch(locale);
                return;
              }
              event.currentTarget.hash = window.location.hash;
            }}
            className="gap-1.5 rounded-full border border-primary px-2 text-sm font-semibold text-primary hover:bg-secondary sm:px-4 sm:text-base"
          >
            <Languages aria-hidden size={18} />
            {labels[locale]}
          </a>
        ))}
    </div>
  );
}
