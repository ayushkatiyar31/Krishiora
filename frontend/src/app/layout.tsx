import { getLocale } from "next-intl/server";
import { SessionProvider } from "@/features/auth/session";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-devanagari";
import "@/styles/globals.css";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const origin =
    process.env.AUTH_API_ORIGIN ??
    (process.env.NODE_ENV === "development" ? "http://localhost:4000" : "");
  if (
    origin &&
    (!URL.canParse(origin) ||
      new URL(origin).origin !== origin ||
      (!/^https:\/\//.test(origin) &&
        !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)))
  )
    throw Error("Invalid AUTH_API_ORIGIN");
  return (
    <html lang={await getLocale()}>
      <body>
        <SessionProvider origin={origin}>{children}</SessionProvider>
      </body>
    </html>
  );
}
