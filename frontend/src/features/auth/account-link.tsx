"use client";
import { ArrowRight, UserRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { Locale } from "@/i18n/locales";
import { localizedPath } from "@/i18n/navigation";
import { useSession } from "./session";
import hi from "../../../messages/auth/hi.json";
import en from "../../../messages/auth/en.json";

export function AccountLink({
  locale,
  header = false,
  audience,
}: {
  audience?: "farmer" | "retailer";
  locale: Locale;
  header?: boolean;
}) {
  const { state } = useSession();
  const label = locale === "hi" ? hi : en;
  const active = !!state.user;
  return (
    <a
      href={localizedPath(
        locale,
        active ? "/account" : "/login",
        !active && audience ? "audience=" + audience : "",
      )}
      className={buttonVariants({
        size: header ? "sm" : "md",
        className: header ? "hover:bg-hover" : "mt-6 me-2 hover:bg-hover",
      })}
    >
      {active && <UserRound aria-hidden />}
      {active ? label.account : header ? label.login : label.start}
      {!header && <ArrowRight aria-hidden />}
    </a>
  );
}
