import { getLocale } from "next-intl/server";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-devanagari";
import "@/styles/globals.css";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang={await getLocale()}>
      <body>{children}</body>
    </html>
  );
}
