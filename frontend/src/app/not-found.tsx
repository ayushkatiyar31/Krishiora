import { getLocale, getTranslations } from "next-intl/server";
import { defaultLocale, isLocale } from "@/i18n/locales";
import { localizedPath } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";

export default async function NotFound() {
  const t = await getTranslations();
  const locale = await getLocale();
  return (
    <main className="mx-auto grid min-h-svh max-w-xl place-content-center justify-items-center gap-6 p-6 text-center">
      <h1 className="section-title">{t("errors.notFound")}</h1>
      <a
        className={buttonVariants()}
        href={localizedPath(isLocale(locale) ? locale : defaultLocale)}
      >
        {t("common.home")}
      </a>
    </main>
  );
}
