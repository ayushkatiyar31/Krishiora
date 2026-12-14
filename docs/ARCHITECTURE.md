# Architecture

The responsive Next.js client and Express REST service have separate npm lockfiles and build independently. Keep business logic in a modular monolith within the API. Introduce modules as their development steps arrive. The public homepage has no API dependency.

## Frontend

Under frontend/src, app owns App Router layouts, metadata and pages. The root page reads query parameters on the server. It defaults to Hindi and supports English at `/?lang=en`. The homepage under features/home reads translated content from frontend/messages/home and sets the content language. Topic links carry both lang and topic to the server, so filtered views work with JavaScript disabled. Prefetching is disabled on these links to conserve bandwidth. Native details elements handle FAQ disclosure and the mobile menu, with a small client component for dismissal. No personal information or language preference is stored.

Fontsource serves variable fonts locally. CSS unicode ranges let browsers request the scripts they need. styles/globals.css and styles/system.css define Tailwind theme variables and base accessibility rules. Use semantic tokens in components.

config/messages.ts imports UTF-8 catalogs from frontend/messages. Hindi sets the document language. English passages declare their own language. Move catalog selection to next-intl when routing and preferences are introduced.

Keep reusable controls in components/ui and domain-specific components in features. Reserve hooks for shared React hooks, lib for framework-independent helpers, services for REST clients and types for shared contracts. Git omits empty directories. Create them on first use in a new clone.

### Shared UI

Follow [the design system](DESIGN_SYSTEM.md) for all future pages. The original SVG mark lives in components/brand.tsx. Product layouts use components/shared.tsx and compose the controls in components/ui. components.json configures shadcn/ui for Tailwind 4. The locally adapted button uses class-variance-authority and the shared cn helper. Radix handles complex focus and keyboard behavior. Native controls cover basic input. Keep client interactivity in small boundaries and avoid importing the showcase into public pages.

The design-system route checks the server environment and calls notFound outside development. Examples are local, independent of the API and isolated from the root page. Playwright checks both preview behavior and production exclusion.

## Backend

Under backend/src, server.ts validates configuration via config/env.ts before listening. SIGINT and SIGTERM stop new connections and allow ten seconds for active requests. app.ts exposes a factory so tests can use ephemeral ports. Node runs erasable TypeScript in development and tests. TypeScript rewrites relative imports to JavaScript for production.

middleware logs method, status and elapsed time only. CORS specifies one browser origin. It provides no authentication. JSON bodies are limited to 100 KB. routes mounts the versioned health check, followed by JSON 404 and error handlers. Health indicates process availability only.

Keep business capabilities in modules with explicit interfaces. Reserve utils for domain-neutral helpers and types for shared API types. Keep infrastructure access inside backend adapters.

## Future boundaries

- Use Mongoose and Atlas for persistence, Atlas Vector Search for retrieval, and Redis and BullMQ for queued work when needed.
- Isolate LangChain and LangGraph on the server. Require expert review for high-risk advice before delivery.
- Keep storage credentials on the server for Cloudinary or S3-compatible storage.
- Add TanStack Query for server data, Zustand for shared client state and Leaflet with OpenStreetMap for maps only when needed.
- Add authentication and role enforcement at API boundaries before private workflows. No external service is required for Step 1.
