import { isLocale, type Locale } from "./locales";

// Only local paths are accepted. Replacing the leading locale leaves deeper routes intact.
export function localizedPath(locale: Locale, pathname = "/", query = "") {
  const parts = pathname.split("/").filter(Boolean);
  if (isLocale(parts[0])) parts.shift();
  const params = new URLSearchParams(query);
  params.delete("lang");
  return "/" + [locale, ...parts].join("/") + (params.size ? "?" + params : "");
}
