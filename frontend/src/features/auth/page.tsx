import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { isLocale } from "@/i18n/locales";
import { KrishioraLogo } from "@/components/brand";
import { Landscape } from "@/features/home/landscape";
import { AuthView } from "./view";
import { languageLabels } from "@/config/messages";

type Page = "login" | "account";
export async function authMetadata(page: Page) {
  const t = await getTranslations();
  return {
    title: t(`auth.${page}` as const) + " · " + t("brand.name"),
    robots: { index: false, follow: false },
  };
}
export async function AuthPage({ page }: { page: Page }) {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const { auth, ui } = await getMessages();
  return (
    <div lang={locale} className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-8">
        <a href={"/" + locale}>
          <KrishioraLogo locale={locale} className="w-10" />
        </a>
        <a
          href={"/" + locale}
          className="gap-2 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft size={18} aria-hidden />
          {auth.home}
        </a>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-start justify-center px-3 pt-6 pb-12 sm:px-8 sm:pt-12 lg:items-center lg:py-16">
        <div className="grid w-full max-w-lg overflow-hidden rounded-3xl border border-border bg-card shadow-panel lg:max-w-5xl lg:grid-cols-2">
          <div className="relative hidden overflow-hidden bg-background lg:block">
            <div className="absolute inset-y-0 right-0 w-[250%]">
              <Landscape />
            </div>
            <p className="relative max-w-md px-10 pt-12 text-4xl font-bold leading-snug text-foreground">
              {auth.slogan}
            </p>
          </div>
          <NextIntlClientProvider locale={locale} messages={{ auth }}>
            <AuthView
              page={page}
              locale={locale}
              labels={languageLabels}
              language={ui.language}
            />
          </NextIntlClientProvider>
        </div>
      </main>
    </div>
  );
}
