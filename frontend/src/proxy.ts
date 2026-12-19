import { paths } from "@/features/home/routes";
import { NextResponse, type NextRequest } from "next/server";
import {
  defaultLocale,
  isLocale,
  localeHeader,
  preferenceCookie,
} from "@/i18n/locales";

export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  const saved = request.cookies.get(preferenceCookie)?.value;
  const segment = url.pathname.split("/")[1];
  const legacy = url.searchParams.get("lang");

  // Only the unprefixed entry point negotiates language. Never infer it from the browser.
  if (url.pathname === "/") {
    const locale = isLocale(legacy)
      ? legacy
      : isLocale(saved)
        ? saved
        : defaultLocale;
    url.pathname = "/" + locale;
    url.searchParams.delete("lang");
    const redirect = NextResponse.redirect(url);
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  // Preserve bookmarked filters from the former homepage guide.
  if (
    isLocale(segment) &&
    url.pathname === "/" + segment &&
    url.searchParams.has("topic")
  ) {
    url.pathname += paths.services;
    return NextResponse.redirect(url);
  }
  const headers = new Headers(request.headers);
  headers.set(localeHeader, isLocale(segment) ? segment : defaultLocale);
  const response = NextResponse.next({ request: { headers } });
  if (
    isLocale(segment) &&
    ([
      ...Object.values(paths).map((path) => "/" + segment + path),
      "/" + segment + "/login",
      "/" + segment + "/account",
      "/" + segment + "/admin/login",
      "/" + segment + "/admin/dashboard",
      "/" + segment + "/admin/retailer-verifications",
      "/" + segment + "/farmer/dashboard",
      "/" + segment + "/farmer/crops",
      "/" + segment + "/farmer/activities",
      "/" + segment + "/retailer/dashboard",
      "/" + segment + "/retailer/verification",
      "/" + segment + "/retailer/management",
      "/" + segment + "/onboarding/role",
      "/" + segment + "/onboarding/farmer",
      "/" + segment + "/onboarding/retailer",
    ].includes(url.pathname) ||
      new RegExp(
        "^/" +
          segment +
          "/farmer/farms(?:/(?:new|[a-fA-F0-9]{24}(?:/edit)?))?$",
      ).test(url.pathname)) &&
    saved !== segment &&
    request.method === "GET" &&
    !request.headers.has("next-router-prefetch") &&
    request.headers.get("purpose") !== "prefetch" &&
    (!request.headers.has("rsc") || url.pathname.endsWith("/login"))
  ) {
    response.cookies.set(preferenceCookie, segment, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: url.protocol === "https:",
      maxAge: 365 * 24 * 60 * 60,
    });
  }
  return response;
}

export const config = { matcher: ["/((?!api/|_next/|.*\\..*).*)"] };
