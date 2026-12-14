import type { Metadata } from "next";
import { defaultLocale, messages } from "@/config/messages";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-devanagari";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: `${messages.hi.brand.name} | ${messages.en.brand.name}`,
  description: messages.hi.brand.tagline,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={defaultLocale}>
      <body>{children}</body>
    </html>
  );
}
