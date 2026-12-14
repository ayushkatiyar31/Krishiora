# Architecture

The responsive Next.js client and Express REST service have separate npm lockfiles and build independently. Keep business logic in a modular monolith within the API. Introduce modules as their development steps arrive. The temporary page has no API dependency.

## Frontend

Under frontend/src, app owns App Router layouts, metadata and pages. The page is a static Server Component with decorative inline SVGs. Fontsource serves variable fonts locally. CSS unicode ranges let browsers request the scripts they need. styles/globals.css defines Tailwind theme variables and base accessibility rules. Use semantic tokens in components.

config/messages.ts imports UTF-8 catalogs from frontend/messages. Hindi sets the document language. English passages declare their own language. Move catalog selection to next-intl when routing and preferences are introduced.

Keep reusable controls in components/ui and domain-specific components in features. Reserve hooks for shared React hooks, lib for framework-independent helpers, services for REST clients and types for shared contracts. Git omits empty directories. Create them on first use in a new clone.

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
