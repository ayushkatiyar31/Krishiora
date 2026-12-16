import { getLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { Farms } from "./farms";

export async function FarmPage({
  mode,
  id,
}: {
  mode: "list" | "new" | "detail" | "edit";
  id?: string;
}) {
  const locale = await getLocale();
  if (!isLocale(locale) || (id !== undefined && !/^[a-f\d]{24}$/i.test(id)))
    notFound();
  return <Farms locale={locale} mode={mode} id={id} />;
}
