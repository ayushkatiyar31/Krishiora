# Development progress

## Phase 1 · Step 1 · 14 December 2026

**Completed and verified locally.** Initialized Git, separate npm projects and lockfiles, a strict TypeScript frontend and API, bilingual catalogs, central design tokens, a temporary responsive brand page, configuration examples and project documentation.

### Verification

- Installed dependencies with Node 24.11.0 and npm 11.11.0. Switched from deprecated ESLint 9 to ESLint 10 with the official Next plugin and typescript-eslint to resolve peer warnings. npm reported zero vulnerabilities at installation. npm ls also listed three extraneous local transitive packages (sharp-wasm32, @emnapi/runtime and tslib).
- Both projects passed ESLint, TypeScript checks and production builds. Next prerendered the page. Both built servers started locally. The first smoke test passed the API port to both processes. Explicitly setting the frontend port to 3000 resolved the conflict.
- Backend automated test passed (1/1), including response and configured CORS origin. Live GET /api/v1/health returned 200 and {"status":"ok"}. Malformed JSON returned 400, oversized JSON 413 and an unknown route 404.
- Headless Edge verified the bilingual content and no horizontal overflow at 320, 390, 768 and 1440 CSS pixels. Browser font inspection confirmed Noto Sans Devanagari and Inter rendered glyphs. Edge logged a named-pipe access warning but completed the checks. No physical-device or screen-reader testing. No frontend test suite yet.
- No commits or credentials. Git ignored backend/.env and frontend/.env.local. Git required a command-scoped safe.directory exception under the Windows user because the sandbox account initialized the repository. No global Git setting was changed.

## Step 2 · Global design system · 14 December 2026

**Completed and verified locally.** Extracted the existing mark, extended Tailwind tokens and bilingual catalogs, configured selective shadcn/ui components, and added reusable controls, feedback, overlays and Krishiora layouts. The [design system guide](DESIGN_SYSTEM.md) covers usage and the 14-section preview.

### Verification

- Frontend and backend ESLint, strict TypeScript checks and production builds passed. Backend health and configured CORS test passed (1/1). Backend code was unchanged.
- Six development Playwright tests passed in headless Edge. Both pages fit 320, 360, 390, 768, 1024 and 1440 CSS pixels. Browser font inspection confirmed Inter and Noto Sans Devanagari.
- Checked button states, validation, password visibility, switch, retry, tabs, dropdown selection, toast dismissal, dialog and sheet keyboard focus, Escape and visible focus restoration.
- Axe found no violations in the selected WCAG 2.0/2.1 A and AA checks on the initial preview main content, including contrast. This does not cover every interaction state, physical devices or screen readers.
- The production Playwright test passed (1/1). The root remained available. The preview returned HTTP 200 in development and HTTP 404 in production. Playwright emitted a harmless terminal colour environment warning.

## Public homepage · 14 December 2026

The root route still rendered Step 1's FoundationPage because Step 2 explicitly retained it. No other homepage existed. Replaced it at the existing route and kept the design-system preview separate.

The server-rendered homepage defaults to Hindi. The English link opens /?lang=en. Section links, topic filters, expandable descriptions of all nine planned services, farmer protections, FAQs and a return-to-top link work without an account or external API. Filtering uses local state with a GET form fallback. Module descriptions explain planned capabilities. They do not accept requests or issue advice.

### Verification

- Frontend lint, strict TypeScript and production build passed. Five production browser checks passed, including the preview's 404, language switching, navigation, disclosures, filtering without JavaScript and automated accessibility checks.
- All 10 development tests passed on the final run. One earlier run selected the wrong preview menu item. The keyboard test now waits for focus on the intended item before pressing Enter.
- Verified both languages at 320, 360, 390, 768, 1024 and 1440 CSS pixels in headless Edge without horizontal overflow. Inspected Hindi screenshots at 320 and 1280px. Physical devices and screen readers remain unverified.

## Step 3.1 · Landing page refinement · 14 December 2026

Refined the existing homepage, logo and landscape in place. Added responsive navigation, a dismissible mobile menu, farmer and retailer entry points and benefits, a proposed four-step workflow, retailer transparency, eight FAQs and footer navigation. Both catalogs cover the new content. Services are explicitly upcoming. No sign-up, live advice, commerce or dashboard was added.

### Findings and fixes

- The original development log recorded an uncontrolled-to-controlled input warning immediately after the service form was hot-reloaded. It did not include a component stack. A fresh load also requested a missing favicon. An early Edge screenshot reproduced a “1 Issue” hydration warning when Playwright changed the hidden language input's caret style before hydration. The precise original badge could not be matched to a stack trace.
- Replaced the hidden field and form with server-rendered topic links carrying the locale and category. Added a site icon from the existing mark and restored the default Next.js development indicator. Follow-up screenshots and browser console checks showed no further issue. The icon returned 200.
- The old page rendered all nine services. At 390px wide the first began around 946px down the page and descriptions were collapsed. All nine descriptions are now visible in the default list with module names, icons and availability badges. The Services anchor leads to the filters and first cards.
- Verified five filters, audience and navigation links, mobile menu dismissal, eight keyboard-operated FAQ disclosures, language switching and no horizontal overflow at 320, 360, 390, 768, 1024 and 1440px in both languages using headless Edge. No physical-device, screen-reader or throttled-network testing.

- Final checks passed for frontend and backend ESLint, strict TypeScript and production builds. All 10 development browser tests, 5 production homepage checks and the backend health test passed. The production showcase returned 404. The automated homepage accessibility scan found no violations under the tested rules. The final browser runs reported no console errors, warnings or failed HTTP responses on homepage interactions.

## Step 4 · Hindi and English internationalization · 14 December 2026

Reused the existing bilingual homepage and catalogs. Added next-intl request configuration, prefixed public routes, a Hindi-first root redirect and compatibility with old language links. Explicit locale URLs override a one-year HTTP-only preference cookie. The shared switcher preserves the current path, query and active anchor. Fragments require JavaScript when changing languages.

The server sets the document language, translated metadata, localized missing-page copy and Indian display formats. The production origin is configurable. The [internationalization guide](INTERNATIONALIZATION.md) covers translation checks, navigation, formatting and future service boundaries. No backend code changed.

### Verification

- Translation tests compare both catalog pairs, including array keys and ICU variables. The locale suite checks Indian number, currency, percentage, time, day and relative formats, default and explicit URLs, browser restart, refresh, history, anchors, translated text and SEO.
- The shared navigation now wraps whole links. At 320px the header samples were each 48px tall instead of 88–112px. Form controls combine help and validation description IDs. An early browser test caught a fallback favicon 404. The fallback now serves the existing SVG and returned 200.
- Completed locally. Both applications passed lint, strict TypeScript checks and production builds. The backend health test and all three translation checks passed. Edge passed 15 development tests and all 10 applicable production tests. Five development-only showcase checks were intentionally skipped in production, where the preview returned 404.
- Verified Hindi and English at 320, 360, 390, 768, 1024 and 1440px, accessible navigation and automated accessibility scans. No hydration warnings appeared in the monitored final flows. A fresh browser process reused the saved preference. Canonical and alternate URLs were verified with a local test origin.

## Step 5.1 · MongoDB and user database foundation · 15 December 2026

**Step 5.1 completed locally. Step 5 authentication and authorization remains open.** Added one managed Mongoose connection, startup index verification, a database readiness probe, safe error codes and internal pending-user creation and lookups. Users default to Hindi, unverified PENDING status, no roles and incomplete onboarding. No user endpoints, authentication mechanisms or profile collections were added. See [database design](DATABASE_DESIGN.md) for configuration, index rollout and test isolation.

### Verification

- Backend ESLint, strict TypeScript and production build passed. All 10 backend tests passed without skips. Initial lint and test-harness type errors were corrected. A slow outage probe led to a two-second caller timeout.
- A disposable MongoDB 8.2.1 process on a temporary loopback port verified real reads and writes, index enforcement under concurrent equivalent phone inserts, reconnect, refusal of a conflicting non-unique index without replacing it, and unavailable startup. The existing local MongoDB service was not used. On database loss, readiness returned 503 while liveness returned 200.
- A separate compiled-server smoke test returned 200 for both probes against an isolated database. Invoking the SIGTERM handler in-process closed the Mongoose connection. HTTP error tests used simulated driver errors and the readiness unit test used an injected probe.
- No frontend changes. Frontend ESLint, strict TypeScript, production build, three catalog checks and seven selected production browser regressions passed. Atlas connectivity, deployment permissions and production data were not tested. Configure MONGODB_URI with a named database and verify the unique index and readiness in the deployment environment.

## Step 5.2 · Backend OTP and sessions · 15 December 2026

Implemented the six [authentication endpoints](AUTHENTICATION.md), typed account context, restricted onboarding sessions, atomic OTP reservations and verification, refresh rotation with replay revocation, cookies, CSRF controls, persistent throttling, minimal audit events and [OpenAPI contract](auth.openapi.json). Step 5 remains open.

- Backend ESLint, strict TypeScript and production build passed. All 21 tests passed without skips. Real disposable loopback MongoDB exercised atomic quotas across two API instances, OTP races, unique accounts, access checks, rotation, revocation, index handling and outages. SMS was mocked. An initial limiter test changed configuration after router construction. Rebuilding independent routers with a shared budget corrected the fixture. Added a regression for blank proxy configuration.
- Compiled production smoke test on a separate disposable database returned 200 for health and readiness, 503 SMS_PROVIDER_UNAVAILABLE for delivery, and disconnected on the in-process SIGTERM handler.
- Frontend unchanged. Lint, type checks, production build, translation consistency and ten production browser checks passed. Five development-only browser checks skipped in production.
- Replaced a tracked database credential in backend/.env.example with a local example. Rotate the exposed password and review access and Git history. No Atlas connection or external SMS was attempted. Production deployment, delivery compliance and privileged authentication are unverified.

## Step 5.3 · Frontend authentication and backend integration · 15 December 2026

Completed the [bilingual authentication client](FRONTEND_AUTHENTICATION.md). The interrupted working tree already contained localized login and account pages, homepage entry links, translation catalogs, the six-endpoint client and initial session handling. Resumed those files, fixed typed translation lookups, corrected a concurrent refresh wait, adjusted small-screen navigation and added isolated browser tests. The API and account eligibility rules remain unchanged.

- Frontend and backend ESLint, strict TypeScript and production builds passed. The initial frontend type check found three next-intl key errors. The public regression previously expected /hi/login to return 404 and now checks all four supported auth routes and unknown paths.
- All 21 backend tests and four translation checks passed. All 15 development Playwright tests passed. Production passed ten public regressions and skipped five development-only showcase cases as intended.
- Both frontend auth tests passed using the production Next build, real Express and disposable MongoDB, with injected SMS. Verified disabled and failed delivery, localized validation, locale changes during verification, retry limits, pending and returning accounts, cookie attributes, redirect isolation, revocation, logout, logout-all, expiry and outage recovery. Two tabs sharing a session made one refresh after access cookie removal. A lost refresh response did not trigger another rotation. An initial test counted an alert outside main and was corrected to inspect the auth area.
- Checked 320, 360, 390, 768, 1024 and 1440px for overflow and control height on Hindi number entry, English OTP and account screens. Automated axe scans reported no violations on those screens. Verified focus, one-field code entry, paste and keyboard dismissal of confirmation. Physical devices, assistive technology and handset SMS autofill remain unverified.
- Checked Git ignore rules and safe environment examples. The owner must rotate the previously exposed Atlas credential. No credentials were used to reach Atlas. Commercial delivery, production ingress and deployment security remain unverified.

## Step 5.4 · Role-based access control and protected routes · 15 December 2026

Implemented the [authorization foundation](AUTHORIZATION.md). The API resolves current account and session state, applies explicit self permissions to /me and /logout-all, and preserves pending access and restrictions on suspended, mixed and privileged accounts. Added verified phone, lifecycle, role, permission, ownership and organization checks, bounded denial auditing and localized account guards. Updated the OpenAPI identity contract. No new production endpoints, role grants through public requests, business resources or dashboards.

- Both projects passed ESLint, strict TypeScript and production builds. The initial backend type check found a nullable test server address in a closure. Capturing the checked base URL resolved it. All 24 backend tests passed with no skips.
- Disposable MongoDB verified current account and role changes, pending scope, denial after revocation and infrastructure failures. Test-only HTTP handlers used synthetic owners and memberships. No application or Atlas database was used. Verified the OpenAPI permission list and six paths, and checked that backend tests are excluded from the build.
- Both frontend authentication tests passed using real isolated MongoDB and simulated SMS. Verified no profile during a delayed identity response, rejected forged authorization fields, localized denial in Hindi and English at 320, 360, 390, 768, 1024 and 1440px, automated accessibility, OTP, session restoration, multi-tab rotation and logout. All four translation checks passed. Development browser tests passed 15/15. Production passed 10 applicable tests and intentionally skipped five development-only showcase checks.
- No commercial SMS, physical device, manual screen-reader, privileged authentication or production deployment verification. Atlas credential rotation remains the owner's responsibility.

## Step 5.5 · Authentication integration and hardening · 15 December 2026

**Step 5 is complete for local development. Production launch remains blocked.** See the [security audit](SECURITY_AUDIT.md) and [production checklist](PRODUCTION_AUTH_CHECKLIST.md). Hardened media type and method handling, origin and secret validation, browser and API headers, concurrent restoration and page lifecycle cleanup. Kept the existing permissions, cookie paths, single-use OTP and replay policy. No new production route or dependency.

- Backend ESLint, strict TypeScript and production build passed. All 27 backend tests passed without skips. Fixed an initial TypeScript error in the new missing-header test by constructing typed Headers. A separate compiled smoke test passed across two server processes. Another smoke verified health and readiness, disabled delivery and the shutdown handler.
- Real isolated MongoDB tests covered OTP races, quotas, indexes, audit retention, connection loss and recovery, session persistence, rotation, replay, revocation and current authorization. A driver write failure was simulated. Resource ownership and membership used fixtures. No shared database was used.
- Frontend ESLint, strict TypeScript and production build passed. Both auth tests passed including the production Next journey with simulated SMS. Verified concurrent restores, refresh on reload, logout during rotation, logout-all across tabs, lost responses and fallback without Web Locks. Both locales passed layout checks from 320 through 1440px and automated axe scans. Four translation checks passed. Development browser tests passed 15/15. Production passed ten applicable checks and intentionally skipped five showcase cases.
- Both npm audits returned zero known vulnerabilities. A redacted local scan found the previous Atlas credential in reachable history. No matching secret was found in current examples or scanned build artifacts. Owner rotation remains unverified. No Git history was modified. Deployment, live SMS, privileged authentication, physical devices and manual accessibility review remain outstanding.

## Step 6.1 · Farmer and retailer role selection · 15 December 2026

Complete for local development. Step 6 remains open. See [onboarding](ONBOARDING.md) and [the API contract](auth.openapi.json).

- Verified pending accounts with no role and incomplete onboarding can explicitly choose one initial role. The conditional database write removes the temporary selection grant and preserves pending status, verification, language and existing sessions. No activation, business access or profile form was added.
- Localized login now routes eligible users to the protected picker. The account page shows the next step. Live identity reads synchronize tabs. Homepage audience hints only order cards.
- Both projects passed ESLint, strict TypeScript and production builds. Backend passed 33/33 with real disposable MongoDB plus the compiled restart smoke test. Four racing submissions produced one 204 and three 409 responses. Checked forged input, CSRF, quotas, eligibility, outages, session expiry, revocation, audit events and live permissions.
- Translation checks passed 4/4. Production browser authentication passed 2/2 using isolated Express, MongoDB and simulated SMS. Checked both choices, failure recovery, duplicate prevention, keyboard interaction, language switching, multiple tabs, refresh and logout. Both languages passed overflow and touch-target checks at 320, 360, 390, 768, 1024 and 1440 px. Automated axe scans passed after the width sweep.
- Public browser tests passed 10 applicable production cases with five development-only skips. Development passed 14/15 initially. Navigation interrupted the homepage axe scan, which passed on an isolated rerun. OpenAPI JSON, path count and role enum were checked locally.
- No external database or commercial SMS was tested. A separate working-tree change in backend/.env.example appeared to contain Atlas user information. Keep credentials out of examples and commits. Rotation, Atlas verification, telecom compliance, production HTTPS and security configuration, privileged authentication, physical-device and manual accessibility checks remain outstanding.

## Secret exposure remediation · 15 December 2026

Replaced the live credentials in the backend environment template with the loopback MongoDB URI and empty signing-key placeholders. The existing setup test rejects database or signing credentials in the committed template. Added a staged-secret pre-commit guard and a repository secret-scan workflow. Git history was not rewritten and local `.env` files were not deleted.

- A redacted history scan identified the live MongoDB application credential in the environment template and database documentation, and JWT and OTP HMAC signing secrets in the environment template.
- The MongoDB URI is attributable to commit `470f7ab` in database documentation and commit `5ea9983` in backend/.env.example; the JWT/HMAC secrets were added to backend/.env.example in commit `ee8b5e3`. They require Atlas and application-key rotation.
- Current tracked source contains only safe placeholders. No credential values are reported here.
- Owner actions: rotate the Atlas database password, rotate JWT and OTP HMAC secrets, revoke any now-unused database user credentials, and enable GitHub push protection and secret scanning alerts for this repository.

## System verification through Step 6.1 · 16 December 2026

- Development Playwright passed 15/15, including the five showcase checks for fonts, layout, form errors, accessible keyboard controls and focus restoration. The Node module-format and terminal colour warnings did not affect results.
- Reviewed the Next.js and Express boundaries, environment validation, API contract, authorization policy and MongoDB startup and index checks. All 37 direct package versions matched their lockfiles. Both npm audits reported zero known vulnerabilities. npm listed two optional frontend WASM packages as extraneous. Both are recorded in the lockfile.
- Backend and frontend ESLint, strict TypeScript checks and production builds passed. Backend tests passed 34/34 with no skips. The compiled restart smoke test missed its startup deadline on an earlier parallel run and passed 1/1 on rerun with unchanged assertions and timeout.
- Database tests used fresh loopback mongod processes. Verified phone uniqueness, TTL and session indexes, outage behaviour, OTP limits, JWT checks, cookies, live authorization, replay rejection and atomic role selection. Concurrent conflicting submissions produced one success and three conflicts. Pending users retained limited access.
- Browser authentication passed 2/2 on production Next.js with isolated Express, disposable MongoDB and simulated SMS. The expanded browser test follows the Hindi retailer link from the homepage through OTP, explicit selection and account status. Also verified Farmer selection, loading and error states, keyboard interaction, cross-tab restoration, refresh, revocation and both logout actions. No unexpected browser console errors or uncaught exceptions were reported in those journeys.
- Translation checks passed 4/4. Public production Playwright passed 10 applicable tests and skipped the five development-only showcase cases. Confirmed the production preview returns 404. Checked Hindi and English navigation, filters, FAQs, preference persistence, responsive layout and automated accessibility. Widths covered 320, 360, 390, 768, 1024 and 1440 px.
- Rechecked the sanitized setup template and credential regression test after the earlier remediation. Only example environment files are tracked. A targeted scan found no matching credential patterns in 197 compiled JS, JSON, HTML and CSS files. No exposed credentials, shared database or live SMS service were used. Git history still contains exposed credentials. Owner rotation, session invalidation and access review remain unverified.
- Local Step 6.2 development can proceed with isolated data and fresh keys. Production release remains blocked by credential remediation and the [production checklist](PRODUCTION_AUTH_CHECKLIST.md), including Atlas, SMS and telecom compliance, HTTPS deployment, stronger privileged authentication, physical devices and manual accessibility. No Step 6.2 work was started.

## Step 6.2 · Farmer profile onboarding · 16 December 2026

- Backend lint, strict TypeScript and production build passed. All 38 tests passed with no skips, plus the compiled restart smoke test. The final standalone check confirmed HTTP 503 with the user still pending and zero profiles created.
- Added an owner-only FarmerProfile collection and credentialed POST, GET and PUT at /api/v1/onboarding/farmer. A transaction saves the profile and activates a verified, incomplete PENDING account with FARMER as its only role. The unique owner index prevents duplicate profiles. Versioned replacement protects concurrent edits. No business permissions or session scope upgrades were added.
- The Hindi and English farmer routes follow role selection and returning login. The three steps collect name, state, district, village and language, allow optional activities, crops and land estimates, then show a review and explicit activation action. A tab-scoped draft can be restored for 30 minutes after the last change. The account page confirms completion across tabs.
- Tested authorization, CSRF, validation, concurrent submissions and updates, rollback on duplicate profile insertion and database outages. Tests use fresh keys, isolated loopback MongoDB and a disposable replica set. The standalone test initially found a generic 500. Added an explicit transaction capability check before writing.
- Frontend lint, strict TypeScript, production build and all four translation checks passed. Browser authentication passed 2/2 with simulated SMS, including switching languages, draft recovery, optional fields, failed submission and retry, retailer denial and completed-user redirects. Layout checks covered 320, 360, 390, 768, 1024 and 1440 px with automated axe checks. Development Playwright passed 15/15. Production passed all ten applicable cases and skipped five development-only cases.
- The [onboarding guide](ONBOARDING.md), [API contract](auth.openapi.json) and [database setup](DATABASE_DESIGN.md) describe the transition and replica-set requirement. Location and farm details are self-reported. Live provider delivery, production Atlas, credential rotation, deployment security and manual device and accessibility checks remain unverified.

## Step 6.3 · Retailer profile onboarding · 16 December 2026

- Complete for local development. Development Playwright passed all 15 cases, including the component showcase and public-site regressions. Step 6.4 can proceed with isolated test infrastructure.
- Added owner-only POST, GET and versioned PUT at /api/v1/onboarding/retailer. The unique RetailerProfile owner index and the same transaction helper used by farmers protect account and profile consistency. The server takes identity from the session. Shop contact changes leave the login number unchanged. Business status remains UNVERIFIED after account activation and profile edits. No inventory, marketplace or regulated commerce access was added.
- The Hindi and English four-step form collects owner details, shop details, product categories and optional registration and licence references, then asks for confirmation. The account page displays activation and business verification separately. Account-bound drafts support reloads and language changes for 30 minutes in the same tab. Both reference numbers are excluded from drafts and must be re-entered after a reload or language change.
- Both projects passed lint, strict TypeScript checks and production builds. Backend passed 41/41 plus the compiled restart smoke test. Fresh keys and a disposable MongoDB replica set covered role and ownership checks, CSRF, strict validation, duplicate rollback, concurrent creation and versioned updates, revocation, suspension and rejection of verification changes.
- Browser authentication passed 2/2 with simulated SMS, including both profile journeys, cross-role denial, Hindi and English navigation, draft recovery, validation, retry after a network failure and the ACTIVE account with an UNVERIFIED shop. Layout checks covered 320, 360, 390, 768, 1024 and 1440 px. Automated axe checks passed on the tested screens. Translation consistency passed 4/4. Production Playwright passed 10 applicable tests with five development-only skips.
- See [onboarding](ONBOARDING.md), [database design](DATABASE_DESIGN.md) and [OpenAPI](auth.openapi.json). Business information is self-reported. No licence review or business verification was performed. Production Atlas, historical credential rotation, commercial SMS, telecom compliance, deployment security, physical devices and manual screen reader testing remain outstanding.

## Local login availability recovery · 15 December 2026

Resolved a local login outage caused by backend startup configuration in the ignored `backend/.env` file. The duplicate MongoDB URI key was removed, the application database name was restored, and separate local JWT and OTP HMAC secrets were generated. The backend now listens on port 4000 and `/api/v1/health` returns HTTP 200. A login OTP request reaches Express and returns the existing `SMS_PROVIDER_UNAVAILABLE` response while `SMS_PROVIDER=disabled`; this prevents live login until a commercial SMS adapter is configured. No local environment file was added to Git.

## Step 6.4 · Farmer dashboard · 16 December 2026

Completed /hi/farmer/dashboard and /en/farmer/dashboard with protected login and onboarding redirects, responsive navigation, language switching, logout, self-reported crop and activity summaries, location, completion status and reviewed profile edits. The dashboard uses existing permission, session and versioned profile APIs. All nine service descriptions, weather, mandi prices and notifications are explicitly upcoming.

- Both applications passed lint, strict type checks and production builds. Backend tests passed 41/41 and compiled smoke passed 1/1. Translation checks passed 4/4. Public Playwright passed 15/15 in development and 10/10 applicable in production with five development-only skips.
- Production authentication tests passed 2/2 with isolated replica-set MongoDB and simulated SMS. Covered both onboarding journeys, unauthorized access, login, edit persistence, missing profile, retry, refresh and logout. An initial account confirmation assertion failed after adding the dashboard link. Separating the link from the message fixed the regression and the full rerun passed.
- Layout and touch-target checks passed at 320, 360, 390, 768, 1024 and 1440 px. Automated axe checks passed on the tested screens. Physical devices, manual screen readers, live SMS and production infrastructure were not tested.

## Step 6.5 - Retailer dashboard - 16 December 2026

Implemented /hi/retailer/dashboard and /en/retailer/dashboard for verified-phone, ACTIVE, onboarded sole retailers. The layout and profile loading logic are shared with the farmer dashboard. Login and onboarding route eligible users to the shop overview. The dashboard shows the owner's shop, location, contact, business category, products and separate business verification status. All seven planned tools are informational. No marketplace or regulated commerce permissions were added.

- The four-step editor uses the existing GET and PUT endpoints. It submits the current version, keeps edits in memory and excludes server-owned fields. Optional registration and licence references are only displayed during editing and review.
- Backend lint, type checks, build, 41/41 tests and 1/1 compiled smoke passed. Frontend lint, type checks, build and 4/4 translation checks passed.
- Production browser authentication passed 2/2 with isolated replica-set MongoDB and simulated SMS. Covered both dashboards, role restrictions, onboarding, saved edits, stale version rejection, preservation of the UNVERIFIED status, language changes and logout. Layout and touch checks covered 320, 360, 390, 768, 1024 and 1440 px. Automated axe checks passed on tested screens.
- Public production Playwright passed 10 applicable tests with five development-only skips. The combined shell command exited nonzero despite passing counts. A direct development rerun passed 15/15 with exit code 0. Physical devices, manual screen readers, commercial SMS and deployed infrastructure were not tested.

## Step 6.6 - Admin dashboard foundation - 16 December 2026

Completed the Hindi and English layout using the shared dashboard frame. All nine areas are marked upcoming. No records, statistics, administrative operations, login mechanisms or new grants were introduced. The /hi/admin/dashboard and /en/admin/dashboard server pages always return 404 pending stronger administrator authentication. Only Playwright renders the isolated fixture. See [architecture](ARCHITECTURE.md) and [authorization](AUTHORIZATION.md).

- Both applications passed ESLint, TypeScript and production builds. Backend tests passed 41/41, compiled smoke 1/1, translations 5/5 and production browser authentication 2/2 using disposable MongoDB and simulated SMS. Farmer and retailer regressions passed. Signed-out requests, claimed admin roles and both ordinary session types were denied.
- Production Playwright passed 13 applicable tests with five development-only skips. Development passed 17/18 initially. The unknown-locale routing test timed out during concurrent suites and passed alone in 9.9 seconds with the same timeout.
- The isolated bilingual layout passed keyboard navigation, touch size and overflow checks at widths from 320 to 1440 px, with axe at 320 and 1440 px. Physical devices and manual screen readers remain unverified. Real admin sign-in is intentionally unavailable.

## Public UI and routing refinement - 16 December 2026

The five public destinations use /hi and /en with the locale root for Home and /services, /farmers, /retailers and /about for the other pages. Existing home anchors and topic links still work. Header, footer and mobile navigation expose the active page. Audience pages describe the planned tools, list profile requirements and preserve login audience hints. The shared metadata helper generates route-specific canonical and language links.

The wider fluid container aligns header, hero and page sections. Typography, action sizing, icon treatments and card spacing use the existing palette and illustrations. Hover and entrance motion use CSS and respect reduced motion. No new dependencies or business routes were added.

- Both applications passed lint, strict type checks and production builds. Backend tests passed 41/41, compiled smoke 1/1 and translation checks 5/5.
- The first public browser run found duplicate navigation labels and skipped heading levels. Distinct landmark names and corrected section headings resolved both issues. Tablet review also identified text crossing the illustrated hillside. The revised layout gives the copy more contrast and keeps tablet actions compact.
- Production Playwright passed all 16 applicable checks, with five development-only skips. Coverage includes locale-specific pages, service filters, audience destinations, history, saved language, reduced motion, keyboard interaction, responsive layouts from 320 through 1440 px, automated accessibility and the locked admin routes.

- The development suite passed 19/21 initially. After a browser back-navigation race and an FAQ disclosure hydration warning, the history test now waits for navigation and the FAQ link stays on the current page. Both language tests passed on rerun. The final production run passed all 16 applicable checks again.
- An initial 360 px retailer onboarding check failed. Button lift is now scoped to public pages. The full authentication suite passed 2/2 on rerun with simulated SMS and disposable MongoDB, including farmer and retailer dashboards. Physical devices, live SMS and manual screen readers were not tested.

- Corrected service icon hover contrast with a mint background and a forest-green stroke. Verified the Hindi Bazaar card visually and added bilingual hover coverage. Frontend lint, type checks, build and all seven public page tests passed.

- The public header now passes the active locale to the logo. Frontend lint, types and build passed. The combined browser run was interrupted. The targeted 320 px keyboard test passed on rerun, including Hindi to English and back, with the correct brand name.

## Multi-page public website - 16 December 2026

Moved all five public pages under the App Router (public) group without changing their URLs. The shared layout owns the localized header, footer, skip link and current-page indication. The template applies a short transition unless reduced motion is preferred. Hindi and English homepages now show the illustrated hero, two audience actions and three linked highlights. No full catalog, checklists or FAQ appear on Home.

- /services owns topic filters and the nine planned modules. Locale-root topic bookmarks redirect there. /farmers and /retailers own their respective benefits, profile checklists and login actions. /about owns the proposed workflow, principles and FAQ. The footer links to the FAQ there.
- Both apps passed lint, type checks and production builds after an unused import was removed. Backend tests passed 41/41, compiled smoke 1/1 and translation checks 5/5. Browser authentication passed 2/2 with isolated MongoDB and simulated SMS, including the retailer journey via its dedicated page. Physical devices and manual screen readers were not tested.

- Initial tests exposed a language-switch timing race and an incorrect Back destination after keyboard skip navigation. The tests now confirm Home has loaded before switching languages. Skip moves focus without creating another history entry. All 22 development Playwright tests passed across runs, including the three corrected cases. Final production Playwright passed 17/17 applicable tests with five development-only skips. Verified reduced motion, automated accessibility, metadata, filters, locale persistence and keyboard history. Reviewed screenshots at 320, 768 and 1440 px.

## Pending steps

Step 7.1 implementation is described below. Privileged authentication, retailer verification, multiple-role eligibility, unrelated business permissions, live data feeds, expert review and all nine business modules remain pending. Set SITE_ORIGIN before deployment. Voice controls remain presentation examples.

## Step 7.1 — Farm and land parcel management · 17 December 2026

Status: completed and verified. Stopped at Step 7.1.

Implemented separate Farm and LandParcel collections; owner-isolated APIs; strict inputs; optional coordinate pairs; literal search, status filters and pagination; versioned transactional updates; request-ID creation deduplication; and non-destructive archival. Parcel transactions compare the parent version to prevent races with farm edits and archival. Only live verified ACTIVE onboarded sole FARMER identities receive farms:manage:self. Other grants and session scope remain unchanged.

Final security review retained the existing session ceiling: farm routes also require regular session scope. A newly activated account with an onboarding session gets a Hindi/English sign-in-again action and must complete fresh OTP authentication before managing farms. Limited onboarding sessions are explicitly rejected in API tests. Existing implementations were preserved when the task was resumed; only the missing session restriction, accessible reauthentication state, verification and documentation were completed.

Localized farm list/new/detail/edit routes reuse the dashboard shell, language and logout controls, forms and confirmation dialogs. They include loading, empty and recovery states. The farmer dashboard links to management and shows the actual active farm count. Area totals derive from ACTIVE parcels; regional bigha is shown separately without a guessed conversion. No unrelated agriculture modules, mapping, new dependencies or exposed credentials were introduced. Contracts and limitations are documented in FARMS_API.md, DATABASE_DESIGN.md, AUTHORIZATION.md and ARCHITECTURE.md.

Verification: final backend lint, TypeScript checks and production build passed; 49/49 backend tests passed with disposable local replica sets, including farm CRUD, ownership, strict validation, standard/partial area totals, duplicate requests, concurrent writes, rollback, archival and limited-session rejection. Compiled server smoke passed 1/1. Final frontend lint, TypeScript checks and production build passed; translation checks passed 6/6. Production public-page Playwright passed 17/17 applicable tests, with five development-only tests skipped by design.

The final authentication integration suite passed 2/2 using a real isolated MongoDB replica set, fresh secrets and in-process simulated SMS. It covers fresh OTP reauthentication after onboarding, farmer/retailer regressions, farm and parcel creation/editing, network-failure recovery, archive cancellation/confirmation, status filtering and protected farm routes. Responsive checks at 320, 360, 390, 768, 1024 and 1440 px and automated axe checks passed. Reviewed Hindi farm-detail screenshots at 320 and 1440 px. The initial browser locator mismatch was corrected; a filter button missing its explicit submit type was fixed during review. No live SMS delivery or physical-device/manual screen-reader verification is claimed.

Limits: bigha remains in its original units until verified regional conversion data is available. Farm transactions/detail snapshots require replica-set MongoDB. Archived records are retained and read-only; restoration is not included. Existing SMS-provider and privileged-authentication production blockers remain. No new dependencies or actual environment files were added. Step 7.2 and all excluded agricultural features remain unimplemented.

Final development Playwright run passed 22/22, including the five component-showcase tests excluded from production. This covers keyboard focus, dialogs, shared controls, responsive typography, automated accessibility, public navigation and language persistence. Git diff whitespace checks passed; no actual environment files are tracked. Test logs and reviewed screenshots are retained under ignored `.local-checks/step71-*` paths.

## Step 7.2 — Soil and irrigation management · 18 December 2026

Completed. The production browser suite exited successfully with 17 applicable checks passing and five development-only skips. The production authentication journey passed 2/2 with disposable MongoDB and simulated SMS after narrowing an ambiguous Hindi test selector. It covered invalid pH, soil and irrigation entry, language switching, existing farm operations, automated axe checks and responsive layouts from 320 to 1440 px. Card validation and download were tested at API level. Physical devices, manual screen readers and live SMS were not tested. Stopped at Step 7.2.

Each parcel has an expandable bilingual soil and water section. Farmers can add and correct soil observations and lab report entries, browse history, manage an optional card, and create, edit or archive one current irrigation profile. Unknown readings stay blank. Lab entries are labelled as transcribed by the farmer. The UI shows loading, validation, conflicts, retry and empty states. Water frequency is descriptive only.

The [records API](FARMS_API.md) reuses regular-session FARMER access and transactional owner checks. A parcel-level records version protects concurrent changes. Sharp validates and re-encodes private JPEG/PNG uploads. Individual soil record archival clears the card, while parent archival preserves read-only history. The [database design](DATABASE_DESIGN.md) describes indexes and retention. No recommendations, dosage, scheduler or crop cycles were added.

Both apps passed lint, TypeScript checks and production builds. The isolated backend suite passed 50/50 and the compiled smoke test passed 1/1. All nine farm checks passed again after adding coverage for retained cards and frozen parcels. Tests exercised invalid units and dates, missing readings, cross-owner denial, conflicting edits, historical test retention, malformed uploads and private downloads. Translation checks passed 6/6. Development Playwright reported 22/22 passing. The PowerShell wrapper returned 1 while redirecting Node color warnings to the log.

## Step 7.3 — Crop and crop cycle management · 18 December 2026

Completed. Both applications passed lint, strict type checks and production builds. Backend tests passed 51/51 with isolated MongoDB, including concurrent reservations, mixed cropping, date boundaries, pagination, archival and ownership. Compiled smoke passed 1/1 and translations passed 6/6. The initial authenticated browser run found a small archive checkbox on the 320 px history page. After increasing its touch height, the production integration suite passed 2/2 with simulated SMS and a disposable replica set. Registration, sowing, harvesting, yield, Hindi history, 320–1440 px layouts, automated axe checks and existing authenticated workflows passed. Physical devices, manual screen readers and live SMS were not tested.

Added a 16-entry bilingual crop catalog, versioned owner-scoped cycles, cultivation history, seasonal and status filters, search, pagination, date timelines and dashboard/farm totals. Both /hi/farmer/crops and /en/farmer/crops use the regular farmer session. Soil and water remain parcel records. The [farm API](FARMS_API.md) and [database design](DATABASE_DESIGN.md) document transitions, capacity and retention.

Mixed crops use allocated shares in the parcel unit. The date range includes the last day and uses the farmer’s expected harvest until harvest or failure is recorded. Archived cultivation still counts against historical capacity. Terminal cycles are read-only. No predictions, recommendations, activities or financial tracking were introduced.

PowerShell investigation reproduced a false failure with combined output redirection. A Node process writing a warning and returning 0 left PowerShell’s success flag false. A deliberate exit 7 also left it false but retained native code 7. The verification commands ran directly without merging stderr. When capturing logs in Windows PowerShell, preserve and propagate $LASTEXITCODE immediately after the native command and retain the failure output. The production public suite passed 17 applicable tests and the five development-only component checks passed separately, both with exit code 0.
## Step 7.4 — Farming activities · 18 December 2026

Completed. Added bilingual activity catalog, owner-scoped versioned activity records, CRUD and archive API, localized activity workspace with date-grouped calendar and chronological timeline views, farm/parcel/crop/type/date/status filters, optional private supporting photos and a dashboard summary based on actual records. Existing farmer permission and regular-session rules are reused. Planned work may be edited, completed or cancelled; overdue is derived. Completion and cancellation become read-only history that can be archived.

Both apps passed lint, type checks and production builds. Backend tests passed 52/52 against disposable replica-set MongoDB, including new activity lifecycle, owner/parcel/crop relationship isolation, overdue filtering, concurrent version conflict, malformed photo rejection and private normalized photo retrieval. Frontend translation checks passed 6/6, development Playwright regression and automated accessibility checks passed 22/22, and the authenticated production browser regression passed 2/2 with disposable MongoDB and simulated SMS. Its first run failed on an existing Hindi farm-detail text wait while a concurrent frontend rebuild was changing the production Next output; an isolated rerun passed. The new activity page itself was not separately exercised in a browser or on a physical device; its layout and screen-reader experience remain unverified. Live SMS remains unavailable. No AI-generated tasks, chemical advice, reminders or financial tracking were added.

## Public footer refinement · 19 December 2026

Replaced the oversized repeated navigation and second language switcher in the shared public footer with a compact brand/tagline row, Questions link, back-to-top link and copyright. Hindi and English remain supported through the existing header control. Frontend lint, TypeScript checks and production build passed. A separate browser screenshot review was not run. The Windows activation watermark and Next.js development badge visible in the reported screenshot are outside the public footer.

## Cross-page UI refinement · 19 December 2026

Refined the shared dashboard shell, active navigation, panel elevation, control transitions, mobile authentication spacing and the activities loading, empty, error, timeline and calendar presentation. The activities page now uses a proper heading sequence, pressed view states and compact header copy. Brand tokens, illustrations, Hindi/English catalogs, routes, APIs and security rules are unchanged. Baseline and after screenshots for six public/auth pages at 360, 768 and 1440px are saved under ignored `.local-checks/ui-{before,after}-*`; authenticated activities screenshots at 360 and 1440px are in `frontend/.local-checks/`. Existing farm-detail screenshots were also reviewed. Edge visual review found no horizontal overflow in the captured public pages. The first dedicated activities accessibility run exposed a heading-order issue, which was fixed; the isolated authenticated browser suite then passed 2/2, checking activities at 320, 360, 390, 768, 1024 and 1440px with axe. The public suite passed 21/22 on the first run; its sole failure was a stale test locator expecting the footer language switcher removed in the earlier footer refinement. The corrected header-locator test passed 1/1. Final frontend lint, type check and production build passed. Manual screenshot review of every authenticated route, physical devices and manual screen-reader review remain unverified.

## Reverted editorial redesign and corrected public nav hover · 19 December 2026

At user request, restored the illustrated homepage and earlier farmer dashboard composition. Removed only the unapproved photograph assets, added copy and sidebar variant from the editorial pilot. Earlier footer and cross-page UI refinements remain. Public navigation keeps the selected route's underline. After review, the oversized hover background was replaced with a small green dot and gentle label lift for unselected routes. No routes, business logic, APIs or permissions changed.

Frontend lint, TypeScript checks and production build passed. Translation checks passed 6/6 and the full public Playwright suite passed 23/23, including the new selected-versus-hover state check. The initial test locator matched hidden mobile and visible desktop links; it was scoped to the visible link and the full suite then passed. The hover was visually reviewed in the production build at 1440px; the capture is in ignored `.local-checks/nav-active-hover.png`. Authenticated regression tests were not rerun because the farmer dashboard code was restored to its pre-pilot state and no authentication code changed in this request.

## Step 7.5 — Farm overview and insights · 19 December 2026

Implemented `GET /api/v1/farms/insights` in the existing farmer-only farms router. It aggregates active owned farms and parcels, verified-unit area with bigha separate, crop status and season counts, recorded harvest yields by original unit, upcoming and overdue planned work, soil test and farmer-entered lab report counts, and irrigation coverage. Farm and season filters are strictly validated. Archived parents and child records are excluded. A foreign farm ID receives the same not-found response as an unknown farm. The localized insights page uses the shared protected dashboard shell, filter controls, accessible text-backed bars, timeline, loading/empty/error states and actual API records. The farmer dashboard now links to insights and shows a compact real-data summary.

Backend lint, strict TypeScript and build passed. The full isolated backend suite passed 53/53, including the new real MongoDB aggregation and authorization test; compiled smoke passed 1/1. Frontend lint, TypeScript and production build passed; public Playwright passed 23/23 and translation consistency passed 7/7. The authenticated production browser integration passed 2/2 using disposable MongoDB and simulated SMS. It opened the new insights page after real farm and parcel creation and ran responsive and automated accessibility checks. Physical-device and manual screen-reader verification remain outstanding. Live SMS and stronger privileged authentication remain production blockers outside Step 7.5.

## Step 8.1 — Weather intelligence · 19 December 2026

Added an injectable `WeatherProvider` interface and OpenWeather One Call v4 adapter (current conditions, 1-hour timeline and 1-day timeline). `GET /api/v1/farms/{farmId}/weather?lang=hi|en` uses existing farmer-session, active-account, permission and owner checks; returns current conditions, provider-returned hourly/daily values, source, provider observation time, retrieval/freshness timestamps and location accuracy. It prefers saved farm GPS, otherwise geocodes the registered village/district/state. A ten-minute in-process forecast cache, one-day geocode cache, in-flight deduplication, seven-second provider timeouts, persistent per-user rate limiting, explicit stale-cache fallback and stable provider/location errors are implemented. Missing measurements remain null; no sample or derived weather values are supplied. The localized `/hi/farmer/weather` and `/en/farmer/weather` pages include farm selection, current conditions, hourly and seven-day views, accuracy/freshness, loading/empty/error states and linked provider attribution. The farmer dashboard includes a compact live-data summary and a working weather link.

OpenWeather was selected after checking its official [v4 docs](https://openweathermap.org/api/one-call-4), [geocoding docs](https://openweathermap.org/api/geocoding-api) and [pricing](https://openweathermap.org/price): 1,000 One Call requests/day are currently free, additional calls are listed at US$0.0015, its default daily cap is 2,000, and the pricing page states commercial use is permitted with attribution under the listed ODbL terms. A cache miss makes three billable API requests. The API key remains server-side in `OPENWEATHER_API_KEY`; weather returns unavailable until configured. Recheck the provider's current price/license terms before launch.

Backend lint, strict TypeScript, production build and all 56 backend tests passed, including real disposable MongoDB authorization/ownership and unavailable-provider checks plus mocked provider mapping, coalescing, stale fallback and geocoding. Frontend lint, strict TypeScript, production build, translation checks (8/8) and public browser tests (23/23) passed. The final authenticated isolated-browser regression passed 2/2 against disposable MongoDB and in-process SMS/weather fixtures; it verified the English and Hindi weather routes, protected access, farm switching, responsive viewports from 320px through desktop, and automated accessibility checks. No live OpenWeather key was used, so real-provider connectivity and live forecast data remain unverified. The weather cache is per process rather than shared across API replicas. No external agricultural or forecast-quality verification was done.

## Step 8.2 — Mandi price reports · 19 December 2026

Added a replaceable `MarketDataProvider` interface and a server-side data.gov.in adapter for the official AGMARKNET resource `9ef84268-d588-465a-a308-a864a43d0070`. It normalizes source commodity/variety/location/date/price fields, validates min ≤ modal ≤ max, retains `INR/QUINTAL`, ignores malformed rows and uses deterministic source-record IDs for idempotent historical upserts. `mandiprices` indexes support location/commodity/date and commodity/variety/mandi/date access. Provider calls are bounded to 1,000 records and eight seconds; identical queries coalesce, successful batches cache for ten minutes per process, and matching stored observations can be returned with an explicit stale flag on provider outage. A persistent per-user market-read limit reuses the existing MongoDB counter store. No data is fabricated.

Added protected `GET /api/v1/markets` filtering, search and pagination plus `GET /api/v1/markets/summary`. The server requires an existing regular, active, onboarded farmer session and the existing farms permission; registered farmer location is the default and registered/active crop names are prioritized. Added localized `/hi/farmer/mandi` and `/en/farmer/mandi` views with filters, price freshness labels, same-date mandi comparison, history/change display only when multiple matching reports exist, loading/empty/error/stale states, and a compact real-data dashboard summary. Added `DATA_GOV_IN_API_KEY` and `MARKET_REQUESTS_PER_HOUR` placeholders and documented contracts/schema/source constraints in `docs/MARKETS_API.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE_DESIGN.md` and README.

Official catalog, API details, resource, key-help and license pages were reviewed. The catalog describes daily wholesale min/max/modal prices generated through AGMARKNET and lists the Government Open Data License – India. However, the official API details page currently says this resource API does not exist and offers “Request API,” while catalog/search pages still indicate a Data API. No key was supplied and no exposed sample key was used. The adapter uses only the official documented resource URL, fails closed when unavailable, and live data.gov.in connectivity is **unverified**. Confirm resource API enablement and request limits with data.gov.in and configure a server-only authorized key before deployment. The market cache is process-local; API replicas do not share it. Historical chart coverage grows only from records ingested by this application and is not guaranteed complete.

Verification: backend lint, strict TypeScript and production build passed; full backend suite passed 59/59 against disposable replica-set MongoDB and provider fixtures. Frontend lint, strict TypeScript and production build passed; translation consistency passed 9/9; public Playwright passed 23/23; authenticated production browser suite passed 2/2 using isolated MongoDB and an in-process data.gov.in fixture. The authenticated suite exercised Hindi/English routes, provider-backed list/history UI, responsive widths from 320px through desktop and automated axe checks. No live provider connectivity, physical-device check or real-world market data freshness validation was performed. No predictions, trading recommendations, buyer transactions or AI functionality were added.
