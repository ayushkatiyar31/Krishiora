import { getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";

export async function generateMetadata() {
  const { farms, brand } = await getMessages();
  return {
    title: farms.title + " · " + brand.name,
    robots: { index: false, follow: false },
  };
}
export default async function Layout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const { auth, farms } = await getMessages();
  return (
    <NextIntlClientProvider locale={locale} messages={{ auth, farms }}>
      {children}
    </NextIntlClientProvider>
  );
}
