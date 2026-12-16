# Frontend authentication · Step 5.3

## Pages and responsibilities

After verification, onboarding:select-role:self directs the user to /{locale}/onboarding/role and the applicable profile creation grant directs a pending farmer or retailer to /{locale}/onboarding/farmer or /{locale}/onboarding/retailer. Verified ACTIVE farmers who finished onboarding and hold the self-read permission go to /{locale}/farmer/dashboard. Equivalent RETAILER accounts go to /{locale}/retailer/dashboard. Other valid identities continue to account. All [onboarding pages](ONBOARDING.md) use RequireAccess. Successful submissions invalidate earlier identity reads and trigger /me locally and across tabs via BroadcastChannel or a timestamp-only storage signal. A 401, 403 or 409 triggers revalidation without replaying the write. Recoverable network errors preserve the form.

Use /hi/login or /en/login for the same two-stage flow for new and returning accounts. The header and both audience sections link to this flow. Audience links never assign roles. Authenticated visitors see account links. /hi/account and /en/account are temporary destinations. Fixed, locale-prefixed redirects ignore user-supplied destinations. The browser checks identity before displaying a profile.

The App Router pages delegate to features/auth/page.tsx for the brand, layout, metadata and next-intl messages. Login uses one labeled telephone field followed by one text input with numeric keyboard, one-time-code autocomplete and support for paste and leading zeros. A short-lived in-memory draft carries the number, challenge and retry time across an explicit login language change. The code is never included. Changing the number discards the challenge. Reloading the document starts the form over.

The client checks the Indian number format and sends normalized +91 digits. The API does the full number validation. The SMS request includes the current locale. Only an accepted challenge opens the code field. Resend uses resendAt and retry instructions. The server checks expiry, supersession and attempts. Errors are mapped to an allowlist in messages/auth. Unknown failures use localized fallback text. Credentials, phone numbers and challenges stay out of URLs.

## Backend connection

See [authentication contracts](AUTHENTICATION.md) and [OpenAPI](auth.openapi.json). Set frontend AUTH_API_ORIGIN to a public origin only. It is sent to the browser. Never supply secrets or a URL containing credentials. Development defaults to http://localhost:4000. Serve the website at http://localhost:3000 and use exactly that FRONTEND_ORIGIN in the API. Use the same hostname for both. Production defaults to the page origin. Route /api/v1/* to Express at the HTTPS ingress, preserving Origin, Set-Cookie, cookie paths, request headers and response cache controls.

services/auth.ts sends credentialed fetch requests with no-store, redirects disabled and a 15-second timeout. Every POST sends JSON with X-Krishiora-CSRF set to 1. GET /me supplies identity. POST /request-otp returns challenge timing. POST /verify-otp and /refresh set HttpOnly cookies. POST /logout and /logout-all revoke sessions and expire cookies. No token is copied to application state, browser storage or a tab message. Failed logout is reported and can be retried. All-device logout requires confirmation.

## Session coordination

The root provider owns an external store per document. It exposes initializing, unauthenticated, authenticated, onboarding, expired and unavailable states. The public homepage uses a non-secret hint to avoid unnecessary anonymous traffic. Login and account pages always check /me. Signed-in visible pages periodically recheck and revalidate after tab or history restoration. A database or network outage exposes retry controls without assuming a successful logout.

One in-flight promise shares current-user checks. On 401 the client can refresh only with Web Locks and a shared storage marker. It acquires the origin-wide lock, rechecks /me and rotates only if still unauthorized and the marker is active. The only automatically repeated API read after rotation is /me, once. No state-changing action is replayed. Verification and logout use the same lock. A generation counter rejects stale responses. BroadcastChannel carries only sign-in and sign-out signals, with storage events as fallback.

The localStorage key krishiora.session contains only active, blocked or out. It never authorizes a request. The blocked marker is written before rotation. If delivery of the response is uncertain, the next check can recover via /me or require a fresh login. The client never blindly retries a possibly spent token. When reliable coordination is unavailable the current access cookie still works until it expires, then the user must sign in again. The backend revokes the whole family on refresh reuse.

## Protected account routes · Step 5.4

Step 5.5 coalesces simultaneous restore requests, including history restoration. A pagehide event invalidates outstanding reads and clears the visible identity and code input. A restored document rechecks identity. A sign-in notification replaces obsolete in-flight work. Logout waits behind ongoing rotation through the same Web Lock. See [integration evidence](SECURITY_AUDIT.md).

features/auth/access.tsx provides RequireAccess, AuthenticationRequired, AccessDenied, hasAnyRole and hasPermission. Both account routes require account:read:self from /me. The confirmation action requires sessions:revoke:self. Use the optional roles list for regular sessions only. Render protected information inside the guard callback. Check permissions again on every API operation. The store now distinguishes denied from expired and unavailable. A 403 displays localized guidance without rotating cookies or redirecting repeatedly. See [authorization](AUTHORIZATION.md).

## Account boundaries

Only backend-provided account fields are shown. The number is masked. A verified PENDING account remains limited to onboarding scope after initial role selection. Activation, profile completion and business verification are separate. All mixed roles and privileged roles remain blocked by the API. FARMER plus RETAILER needs a product and security decision before role-based routing. Future protected operations must enforce authorization on the server.

## Local verification

Install dependencies for both projects, use Node 24.11+ on Node 24, and put mongod on PATH. From the repository root run the commands below. Playwright uses Edge on Windows. Set BROWSER_CHANNEL for another installed channel.

```sh
npm run build --prefix frontend
npm run test:auth --prefix frontend
```

The harness starts the production Next build, a loopback Express instance and a disposable MongoDB process. It generates temporary secrets, injects an in-process test provider, and privately supplies actual generated test codes to browser automation. It shortens the cooldown and one access lifetime to exercise timing. It never reads the configured MongoDB URI. Missing mongod skips the integration case. Check the test totals. No manual OTP bypass, public inbox or universal code exists.

For normal local development follow the README and keep SMS_PROVIDER=disabled. A valid send request displays a localized service-unavailable error. A commercial provider, provider compliance review, Atlas credential rotation by the owner and production deployment verification are still required. Automated browser testing does not establish real SMS delivery, handset autofill or screen-reader behaviour.
