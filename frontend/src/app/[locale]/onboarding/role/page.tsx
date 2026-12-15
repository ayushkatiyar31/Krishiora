import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { KrishioraLogo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { languageLabels } from "@/config/messages";
import { RolePicker } from "@/features/onboarding/role-picker";

export async function generateMetadata() {
  const { auth, brand } = await getMessages();
  return {
    title: auth.chooseRole + " · " + brand.name,
    robots: { index: false, follow: false },
  };
}
export default async function RolePage() {
  const locale = await getLocale();
  if (!isLocale(locale)) notFound();
  const { auth, ui } = await getMessages();
  return (
    <div lang={locale} className="mx-auto min-h-dvh max-w-5xl px-4 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3 py-4">
        <a href={"/" + locale}>
          <KrishioraLogo locale={locale} className="w-10" />
        </a>
        <LanguageSwitcher
          value={locale}
          labels={languageLabels}
          label={ui.language}
        />
      </header>
      <main className="mx-auto grid max-w-3xl justify-items-center gap-4 py-4 text-center sm:py-10">
        <NextIntlClientProvider locale={locale} messages={{ auth }}>
          <RolePicker locale={locale} />
        </NextIntlClientProvider>
      </main>
    </div>
  );
}
