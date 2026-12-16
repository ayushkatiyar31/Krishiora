# Architecture

The responsive Next.js client and Express REST service have separate npm lockfiles and build independently. Keep business logic in a modular monolith within the API. Introduce modules as their development steps arrive. Public homepage content remains available independently of optional account checks.

## Frontend

Under frontend/src, app owns App Router layouts, metadata and pages. Public pages live under app/[locale]. The Next.js proxy redirects the root to the saved language or Hindi, accepts legacy language links and passes the explicit locale to next-intl. The homepage under features/home receives server-selected content. Topic links use the locale path and a topic query parameter. Prefetching is disabled on these links to conserve bandwidth. Native details elements handle FAQ disclosure and the mobile menu, with a small client component for dismissal.

Fontsource serves variable fonts locally. CSS unicode ranges let browsers request the scripts they need. styles/globals.css and styles/system.css define Tailwind theme variables and base accessibility rules. Use semantic tokens in components.

config/messages.ts assembles UTF-8 catalogs from frontend/messages. The root layout gets the document language from the next-intl request configuration. See [internationalization](INTERNATIONALIZATION.md) for navigation helpers, cookie handling, metadata, formatters and future service boundaries.

Keep reusable controls in components/ui and domain-specific components in features. Reserve hooks for shared React hooks, lib for framework-independent helpers, services for REST clients and types for shared contracts. Git omits empty directories. Create them on first use in a new clone.

### Shared UI

Follow [the design system](DESIGN_SYSTEM.md) for all future pages. The original SVG mark lives in components/brand.tsx. Product layouts use components/shared.tsx and compose the controls in components/ui. components.json configures shadcn/ui for Tailwind 4. The locally adapted button uses class-variance-authority and the shared cn helper. Radix handles complex focus and keyboard behavior. Native controls cover basic input. Keep client interactivity in small boundaries and avoid importing the showcase into public pages.

The design-system route checks the server environment and calls notFound outside development. Examples are local, independent of the API and isolated from the root page. Playwright checks both preview behavior and production exclusion.

### Browser authentication · Step 5.3

The root layout validates the public API origin and supplies a per-document session store. Localized login and account pages compose existing controls in features/auth. The client in services/auth owns the credentialed API requests. Web Locks serialize refresh, verification and logout across tabs. Only the backend determines current identity and eligibility. See [frontend authentication](FRONTEND_AUTHENTICATION.md).

## Backend

Under backend/src, server.ts validates configuration via config/env.ts and opens the single managed Mongoose connection before listening. config/database.ts creates or checks the unique phone index, monitors connectivity and bounds readiness probes. SIGINT and SIGTERM stop new connections, allow ten seconds for active HTTP requests and disconnect MongoDB. app.ts exposes a factory with an injectable readiness probe. Imports do not initiate database connections. Node runs erasable TypeScript in development and tests. TypeScript rewrites relative imports to JavaScript for production.

middleware logs method, status and elapsed time only. CORS specifies one browser origin. It provides no authentication. JSON bodies are limited to 100 KB. routes mounts versioned liveness and readiness checks, followed by JSON 404 and error handlers. Health indicates process availability only. Readiness also requires a live database and the unique index.

The internal users module exposes pending creation and lookup by phone or ID through a service. Validation accepts only allowed fields and scalar lookup values. The repository checks readiness and maps storage errors to stable codes. The Mongoose schema defaults to an unverified pending account with no roles. No user routes exist. See [database design](DATABASE_DESIGN.md).

Keep business capabilities in modules with explicit interfaces. Reserve utils for domain-neutral helpers and types for shared API types. Keep infrastructure access inside backend adapters.

### Authentication · Step 5.2

Server startup validates auth configuration and provisions auth indexes through the shared connection. The auth router restricts POST origins and headers, sets no-store, limits JSON to 4 KB and requires database readiness. Credentialed CORS covers the configured frontend origin. Express trusts only explicitly configured proxy addresses.

Under modules/auth, routes adapt HTTP and cookies, validation delegates phone normalization to users, and OTP and session services coordinate their respective repositories. Security helpers handle tokens, counters and audit events. The SMS interface permits explicit test injection only. The users repository guards verification metadata updates against concurrent changes. Protected handlers read the live account and session before using the typed request identity. See [authentication](AUTHENTICATION.md) for scope, rotation, failure handling and the client contract.

### Authorization · Step 5.4

modules/authorization/policy.ts defines the static registry, SMS eligibility and role grants. middleware/authorization.ts composes verified account, lifecycle, role, permission and resource checks after requireAuth. The API returns effective self permissions to the frontend guard without disclosing internal policies. See [authorization](AUTHORIZATION.md) for the integration sequence and trust boundaries.

## Onboarding

The onboarding router reuses the auth browser transport, database readiness gate and session middleware. The authorization registry supplies the temporary selection grant. The service delegates the conditional role write to the existing users repository. The localized role picker consumes the shared session store. See [onboarding](ONBOARDING.md) for the transition and API.

The profile repositories share a transaction helper to synchronize User with either FarmerProfile or RetailerProfile. The latter owns the independent business verification status. Each profile has a unique owner and a version for concurrent updates. The localized picker and profile forms share a layout, identity refresh and cross-tab notifications. Profile completion updates account state without widening the current session scope.

## Future boundaries

The [Step 5.5 review](SECURITY_AUDIT.md) covers transport, session coordination and release checks. Next.js and Express both set framing, content-type and referrer policies. Next.js restricts frame ancestors, base URLs and object content without changing script loading. The JSON API disallows resource loading. Configure HTTPS, HSTS and trusted forwarding at the production ingress and verify final headers there.

- Keep persistence behind module repositories. Add Atlas Vector Search for retrieval and Redis and BullMQ for queued work when needed.
- Isolate LangChain and LangGraph on the server. Require expert review for high-risk advice before delivery.
- Keep storage credentials on the server for Cloudinary or S3-compatible storage.
- Add TanStack Query for server data, Zustand for shared client state and Leaflet with OpenStreetMap for maps only when needed.
- Require authorization and appropriate session scope before private workflows. Privileged authentication and commercial SMS remain separate work.
