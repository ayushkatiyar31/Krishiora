# Krishiora internationalization

Retailer dashboard labels at /hi/retailer/dashboard and /en/retailer/dashboard use the auth catalog. The language switch keeps the edit query but discards unsaved edits. Shop details are displayed as entered and product and business category codes use localized labels.

The farmer dashboard at /hi/farmer/dashboard and /en/farmer/dashboard uses the auth catalog and reuses the homepage's localized module descriptions. The language switch keeps the current path and query. Profile names, locations and crops display as entered. Changing the interface language does not update the stored profile preference. Confirm edits before switching languages.

## Request flow

- Supported public locales are Hindi (`hi`) and English (`en`). The default is Hindi, even when the browser prefers English.
- A request for `/` receives a temporary, uncached redirect to the saved language or `/hi`. Old links such as `/?lang=en&topic=trade` resolve to `/en/services?topic=trade` via the locale root. Bookmarked topic queries on the locale root redirect to the service guide. Explicit URL prefixes always win.
- Next.js runs `src/proxy.ts` before routing. It derives the locale from the path and supplies an internal request header to `src/i18n/request.ts`. The next-intl request config validates the locale, selects the catalog and sets the Indian time zone. The root layout renders the correct HTML language on the server.
- The `krishiora_locale` preference cookie lasts one year, has path `/`, uses HttpOnly and SameSite=Lax, and uses Secure over HTTPS. All five public pages, login, role selection, farmer onboarding, retailer onboarding and account document visits save the selected locale. Login also accepts a client-side locale navigation so the in-memory challenge survives. Prefetches are excluded. Clearing site data removes the preference.
- Unknown locales and unimplemented paths return 404. The bilingual development preview remains at `/design-system` and returns 404 in production.

## Authentication

The auth namespace comes from messages/auth/hi.json and messages/auth/en.json. The login language switch uses client navigation to retain the active challenge and drops the typed OTP. Only the locale and route enter the destination. Requests use the active language. A returning account retains its stored preference. The account page shows that preference independently of the current page language. The next-intl catalog tests check matching keys and ICU placeholders including the countdown.

Step 9.1 administrator login and session controls have separate matching Hindi and English catalogs under `messages/admin-login`. The locale switch preserves the admin route, and privileged routes remain outside the ordinary SMS session provider's authorization decisions.

## Adding a page

Place public pages under `frontend/src/app/[locale]`. The locale layout validates the segment. Extend the document-visit cookie condition in the proxy when adding valid public paths. Keep machine endpoints and static files outside localized routing.

Use `localizedPath(locale, pathname, query)` from `@/i18n/navigation` to build links. It replaces an existing locale prefix, preserves deeper segments and removes obsolete lang parameters. Section-only links may use plain fragments. The shared LanguageSwitcher uses a full document link for a locale change, preserving the query and copying the active fragment on activation. Fragments are only available to the browser. With scripting disabled, language links preserve the path and query.

## Messages and components

The UTF-8 catalogs in `frontend/messages` are assembled in `src/config/messages.ts`. Both languages share the same shape.

| Namespace | Responsibility |
| --- | --- |
| brand, common | Identity, taglines and common actions |
| landing | Public page text in home/hi.json and home/en.json, including modules, filters, audience benefits, workflow, trust and questions |
| ui | Reusable labels, validation, actions, statuses, accessibility text and bilingual preview samples |
| errors, seo, footer | Missing pages, page titles and copyright |

Use next-intl in Server Components. Pass the smallest necessary set of translated strings to interactive children. The design-system page intentionally compares both catalogs. Keep UI primitives independent of routing.

```tsx
import { getTranslations } from "next-intl/server";
import { Spinner } from "@/components/ui/display";

export default async function LoadingMessage() {
  const t = await getTranslations("ui");
  return <Spinner label={t("loading")} />;
}
```

Use `getMessages()` for structured collections and `getTranslations()` for ICU interpolation. Preserve array order where a list is paired with icons. Keep interpolation names identical, for example `{year}`. Add a namespace when a feature needs its first translated string. Run `npm run check:translations --prefix frontend` to catch missing or blank entries, invalid ICU, mismatched types and placeholder differences. Browser tests additionally verify translated page content, routing, history, keyboard use and persistence.

## Indian formats

`indianFormats(locale)` in `src/i18n/format.ts` returns number, rupees, date, time, percent and relative functions using hi-IN or en-IN. For example, `indianFormats("hi").rupees(125000)` returns ₹1,25,000. Pass a fraction to percent, such as 0.125 for 12.5%. Relative accepts a signed offset and unit, defaulting to days. Pass Date objects or epoch milliseconds for dates and times. Store instants in UTC. The formatter displays them in Asia/Kolkata without changing the underlying value.

## Metadata and deployment

Set `SITE_ORIGIN` to the actual public HTTP(S) origin without credentials, path or trailing slash. Development defaults to http://localhost:3000. Without a configured production origin the page omits absolute URLs to avoid publishing a guessed domain. Localized public pages have translated titles, descriptions and Open Graph locales. Canonical and hreflang links omit filters, and x-default points to the corresponding Hindi page.

## Adding another Indian language

Register the locale and regional format in `src/i18n/locales.ts`. Add matching shared and homepage catalogs, register them and the native language label in `src/config/messages.ts`, and add an appropriate local font if needed. Extend catalog comparison and browser fixtures, check long labels and keyboard controls, and review the translated copy with native speakers. The switcher lists all other registered locales. Revisit layout and language selection if that list grows.

## Future services

Future REST clients should send the selected regional language tag in Accept-Language. When accounts exist, an authenticated preference may supply an initial choice without overriding an explicit locale URL. Keep API error codes stable across languages. Map them to translated display messages in the client and keep sensitive data out of logs.

Future Krishiora Saathi requests should carry the active language as structured context. Responses and any later speech output should use that language. Expert review for high-risk guidance applies in every language. This step adds no AI, speech, account or database service.

## Saathi interface - Step 11.4

messages/saathi/hi.json and en.json provide chat, consent, safety, errors, sources and freshness strings; the catalog consistency tests include this namespace. The website language and immutable conversation language are distinct. Existing conversations and record/source text retain their original language with explicit lang attributes; starting a new chat selects its response language. Switching the website language preserves existing routing/session behavior but discards unsent in-memory draft/consent. No automatic translation or provider request is implied. Date formatting uses India time; source publication dates stay as supplied.
