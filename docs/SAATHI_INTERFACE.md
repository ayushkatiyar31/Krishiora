# Krishi Saathi conversational interface — Step 11.4

## Routes and architecture

For the visibility follow-up, actual running-site verification, screenshots and provider activation instructions, see [Saathi discovery and configuration](SAATHI_VISIBILITY.md). Public Home/Services links, a prominent dashboard card and shared farmer navigation now expose the existing routes even when AI is disabled. Fully disabled chat initialization avoids the unavailable history endpoint; consent and backend access controls remain unchanged.

The private `/hi/farmer/saathi` and `/en/farmer/saathi` pages reuse Next App Router, next-intl, the dashboard frame, shared controls, global fonts and colour tokens. Metadata is localized and noindex. The farmer dashboard links to the interface and its Saathi service entry opens the working route. Access requires the existing `saathi:use:self` permission and a regular, ACTIVE, phone-verified, onboarded sole FARMER. Server authentication/ownership remain authoritative.

`features/saathi` separates frontend API types, conversation state, composition and response/source rendering. `services/saathi.ts` validates response shapes; `services/auth.ts` and the existing session store supply credentialed, no-store requests, CSRF headers and session handling. No new backend endpoint, business permission, provider or authentication bypass is added. The only new runtime dependency is `react-markdown` (10.1.0 at installation); its dependency audit reported zero vulnerabilities at installation.

The interface supports saved paginated history, new conversations, safe suggested questions, explicit conversation language, farm selection with pagination, category consent, an unpersisted context preview, structured responses, citations, freshness/uncertainty, text-only copying, retry and confirmed deletion. Generation is request/response, not streaming. Loading indicators represent actual requests; there are no invented typing progress, confidence scores or expert endorsements. Voice and image diagnosis are not implemented.

## API integration and consent

The UI consumes existing capabilities, conversation create/list/read/delete/message and context-preview endpoints. Farm selector metadata comes from the existing owner-scoped ACTIVE farm listing. AI provider/model/storage keys stay on the server. It does not read geolocation, upload files, invoke record mutations or call LLM providers directly.

Capabilities determine whether model topics, RAG and farm context are offered. Disabled services show an unavailable or recorded-data-only explanation; an inactive provider is never shown as connected. Provider identity, configured chat retention, external-processing limitations, sensitive-information guidance and agricultural safety notices are displayed before consent. The client recognizes the current `saathi-privacy-1` / `saathi-farm-context-1` contracts; a changed consent contract requires a corresponding UI update rather than silently assuming new terms.

- A new conversation requires separate storage consent.
- Each question/retry requires processing consent. It is cleared after the attempt.
- FARM_CONTEXT requires an explicitly selected owned farm, selected data categories and context consent. The UI never chooses every category automatically.
- WEATHER additionally requires permission to process the saved farm location with the existing weather provider. No device GPS permission is requested.
- Preview uses the same category/location consent, is not stored, and clears context/weather consent; sending requires confirmation again.
- New chats, navigation/account changes and successful sends clear transient consent. Categories/selection can remain visible for convenience, without retaining the permission flag.

Each chat keeps its server-recorded Hindi/English language. A different language requires a new chat. Website language switching does not translate existing records or quietly send another provider request; saved conversations can be reopened in their original language. Unsent text is intentionally not persisted and may be lost on navigation.

## Retry, lifecycle and privacy

The shared session client can coordinate authenticated reads using the existing cross-tab refresh mechanism. Generation writes are never automatically replayed after refresh or transport errors. Saathi fetches have a 45-second client deadline to accommodate the existing bounded backend operations.

A pending attempt keeps its UUID, conversation and request payload only in component memory. The composer/scope controls are frozen while it is pending. For an uncertain network/timeout/gateway result, explicit retry first reads the conversation; a stored matching request is recovered without another generation. If needed, the original UUID is reused so backend idempotency/operation status remains authoritative. A confirmed failed attempt can receive a new UUID only after another explicit, consented retry. The UI explains that a new attempt can incur provider usage. Processing/rate limits use server retry information and a visible cooldown; there is no background generation retry loop. Discarding an uncertain attempt warns that the server may still finish it.

Chats, prompts, context, consent flags, tokens and active conversation IDs are not stored in localStorage/sessionStorage or URL parameters. Existing session/language hints remain unchanged. Component state is keyed by the authenticated owner and discarded when access changes; pending asynchronous results cannot populate another account. History and farm pagination guard against overlapping results. New chats, reads, sends and deletes invalidate older background transcript reads so they cannot restore obsolete content.

The backend checks ownership and snapshot/source validity on every conversation read. The UI refreshes an active conversation when the page becomes visible and offers explicit reload. Dated farm replies/previews are hidden after their supplied expiry; copied replies include safety, source and freshness notes. This is not instant push-based source revocation: public citations or already copied text cannot be remotely recalled. Existing encrypted retention, deletion and provider/backup policies still apply. Delete uses the existing owner-only endpoint after a confirmation dialog and does not promise success on a failed request.

## Rendering and accessibility

Markdown is restricted to paragraphs, emphasis, lists, blockquotes and inert code/basic structure. Raw HTML is skipped; no raw-HTML, image, executable-code or highlighting plugin is enabled. Embedded Markdown links/images cannot become clickable sources or tracking requests. This follows the maintained [React Markdown API](https://github.com/remarkjs/react-markdown#readme) controls (`skipHtml` and an element allowlist). Existing backend safety restrictions on generated content remain unchanged.

Only server citation fields can create external source links. The client additionally requires HTTPS without URL credentials; links open with noopener/noreferrer and no referrer. Citations show the original publisher, publication date or explicit unknown date, page and excerpt. Record citations show source/category, selected/as-of/expiry times, a safe existing farm-record destination and uncertainty. Source excerpts and recorded facts are not labelled expert-approved. The interface does not calculate confidence or invent missing context.

Native labelled controls, fieldsets/legends, large targets, visible focus, named landmarks, status/error announcements and the existing confirmation dialog support keyboard/screen-reader access. Hindi/English passages retain their own lang attribute. The layout wraps from 320px and keeps mobile bottom-navigation clearance. New replies scroll into view without changing keyboard focus; reduced-motion preferences disable smooth scrolling. Unavailable/error/loading states use existing design components/tokens.

## Verification

From frontend, use `npm run lint`, `npm run check:translations`, `npm run typecheck`, `npm run build`, production Playwright, `npm run test:saathi` and `npm run test:auth`. On PowerShell, `npm.cmd` avoids local npm.ps1 execution-policy restrictions.

`tests/saathi.spec.ts` uses controlled API fixtures for bilingual responsive/axe/keyboard checks, consent gates, fresh-request retry, uncertain recovery, Markdown/tracker/link safety, expired snapshots, unavailable providers and retailer denial. These are not live AI tests.

`scripts/saathi.integration.test.mjs` starts isolated production Next/Express plus disposable replica-set MongoDB with fresh auth/storage secrets. Real OTP verification through an injected test SMS provider establishes HttpOnly browser sessions. Real onboarding, farm creation, scoped context, encrypted conversations and original synthetic RAG documents support the browser journey in both languages. AI/embedding responses and source permissions are controlled test fixtures; no live SMS, agricultural publication, production database or external model is used. The harness checks preview/reconsent, citations, clipboard notes, history, loss-after-commit recovery without duplicate model calls, anonymous/cross-account denial, deletion, browser errors and axe/320/768/1440px screenshots. Test screenshots live under ignored `.local-checks/step114`.

Actual final counts, initial failures and remaining limits are recorded in DEVELOPMENT_PROGRESS.md. Passing fixture tests does not establish production model accuracy, real farmer usability, publisher rights, legal consent adequacy or agricultural safety. Existing deployment/provider/privacy/expert-review gates remain.
