# Browser authentication · Step 5.2

The backend implements one SMS proof flow for new and returning ordinary users. The [Step 5.3 browser client](FRONTEND_AUTHENTICATION.md) uses all six endpoints. No production SMS adapter is available. The normal server returns 503 on valid delivery requests. Readiness tests database health independently of SMS availability.

Privileged administrator authentication is a separate password-plus-TOTP flow and does not reuse SMS sessions. See [Step 9.1 administrator authentication](ADMIN_AUTHENTICATION.md) and [admin OpenAPI](admin-auth.openapi.json).

## Running locally

Use Node 24.11+ on Node 24 and follow [database setup](DATABASE_DESIGN.md). Copy backend/.env.example to backend/.env only on first setup. Keep PORT, MONGODB_URI with an application database and an exact FRONTEND_ORIGIN. Run the following twice in a private terminal and put each different result in one of JWT_ACCESS_SECRET and OTP_HMAC_SECRET. Do not paste values into tickets, source or shell commands.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Both keys must be independent random 64-character hex values. The startup checks reject missing, identical and low-variety values. Checks cannot establish randomness. Use a secret manager in deployment and the same keys and limits on all replicas. Set NODE_ENV=production and an HTTPS origin. Leave SMS_PROVIDER=disabled. Rotating the signing key invalidates access tokens but existing refresh sessions survive. Revoke affected sessions separately on compromise. Rotating the OTP key invalidates outstanding codes and changes counter keys.

Run `npm run dev --prefix backend` from the root. For a full test flow run `npm test --prefix backend` with mongod on PATH. Tests spawn fresh loopback databases and inject a capturing provider in process with NODE_ENV=test and SMS_PROVIDER=test. No HTTP bypass, console OTP or developer inbox exists. Setting an environment variable alone cannot enable delivery. The test provider is outside the compiled application.

## API contract

See [OpenAPI 3.0](auth.openapi.json). The path prefix is `/api/v1/auth`. Send JSON objects of at most 4 KB, without compression or extra fields. Send no body or an empty object for cookie-only actions. Phone numbers are strings accepted by the existing Indian mobile validator, for example ten digits or +91 with optional spaces or hyphens. The server normalizes to E.164. Tokens appear only in Set-Cookie. All six responses use Cache-Control no-store.

| Method and path | Required input | Success |
| --- | --- | --- |
| POST /request-otp | phoneNumber and preferredLanguage (hi or en) | 200 with challengeId (43 base64url characters), expiresAt and resendAt (UTC ISO timestamps) after provider acceptance |
| POST /verify-otp | phoneNumber, challengeId and otp (exactly six ASCII digits as a string) | 204 with both cookies |
| POST /refresh | kr_refresh | 204 with both replacement cookies |
| GET /me | kr_access | 200 with id, optional fullName, own phoneNumber, roles, permissions, preferredLanguage, accountStatus, phoneVerified, onboardingCompleted, requiresOnboarding and scope |
| POST /logout | Either cookie if available | 204, revoke presented sessions and clear both cookies. Repeating without cookies succeeds |
| POST /logout-all | Valid kr_access | 204, revoke all sessions for the authenticated account and clear both cookies |

Errors contain a stable `code`. Rate errors also contain `retryAfter` in seconds and the Retry-After header. The frontend maps codes to matching Hindi and English messages using next-intl, with a generic fallback. New and returning accounts see the same flow until verification.

| Status | Codes and handling |
| --- | --- |
| 400 | INVALID_REQUEST, VALIDATION_FAILED, INVALID_PHONE_NUMBER, INVALID_OTP or OTP_EXPIRED. Superseded, mismatched and consumed challenges fail generically |
| 401 | AUTHENTICATION_REQUIRED, INVALID_SESSION or SESSION_EXPIRED. After failed refresh require a fresh login |
| 403 | CSRF_REJECTED or an [authorization denial](AUTHORIZATION.md), including ACCOUNT_SUSPENDED, PHONE_VERIFICATION_REQUIRED and SMS_AUTH_NOT_ALLOWED. Account policy errors require proof |
| 405 | METHOD_NOT_ALLOWED. Check Allow for supported application methods |
| 413 / 415 | PAYLOAD_TOO_LARGE, UNSUPPORTED_MEDIA_TYPE for a non-JSON body or INVALID_REQUEST for unsupported encoding |
| 429 | OTP_RESEND_COOLDOWN, OTP_ATTEMPTS_EXCEEDED or RATE_LIMIT_EXCEEDED. Wait for Retry-After. Exhausted challenges require a new request |
| 500 / 502 / 503 | INTERNAL_ERROR or DATABASE_OPERATION_FAILED / SMS_DELIVERY_FAILED / DATABASE_UNAVAILABLE or SMS_PROVIDER_UNAVAILABLE. Do not assume delivery or retry rotation blindly |

## Authorization · Step 5.4

After SMS verification, eligible pending identities also receive onboarding:select-role:self. [Selecting a role](ONBOARDING.md) consumes this grant without rotating tokens. The next /me reads the updated roles. Session expiry, rotation and revocation rules remain unchanged.

The API computes self permissions from current database state after authentication. Reading /me requires account:read:self. Logging out all devices requires sessions:revoke:self. Pending verified users keep both actions. Current logout still supports a refresh cookie when access has expired. See [route policies and audit events](AUTHORIZATION.md).

## Browser boundary and Step 5.3

Only POST is accepted on mutation routes. The identity route supports GET and HEAD. CORS handles preflight. Nonempty authentication bodies require application/json. Bodyless cookie operations remain supported. Read requests reject bodies. Apply exact origins with no wildcard. The API sends no-store on auth responses and disallows embedding and content sniffing. See the [Step 5.5 audit](SECURITY_AUDIT.md).

Serve the frontend and API on one HTTPS origin in production. For development use the same hostname and scheme on ports 3000 and 4000. Use fetch with credentials set to include. Every POST requires the browser Origin to equal FRONTEND_ORIGIN and a custom `X-Krishiora-CSRF: 1` header, including login and logout. Missing or null origins fail. Credentialed CORS allows one configured origin. This protection depends on the browser preflight boundary and a trustworthy frontend. Prevent XSS and restrict sibling origins. See [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

Host-only kr_access uses /api/v1 and kr_refresh uses /api/v1/auth. Both use HttpOnly, SameSite=Strict, Secure in production, Max-Age and Expires bounded by absolute session expiry. Logout expires both with matching paths and flags. Never copy tokens into JavaScript, URLs or web storage. Use /me for current state.

Serialize refresh in one in-flight promise per tab and a shared Web Lock across tabs. Recheck /me after acquiring the lock in case another tab refreshed. Broadcast only state changes. Retry an eligible request once. A lost refresh response may require login again. Avoid replaying non-idempotent operations automatically.

## OTP and identity lifecycle

The request path never queries users. A conditional upsert reserves one slot per phone before sending. A replacement invalidates the earlier challenge immediately, including when the new send fails. Only provider acceptance for the same unexpired reservation enables verification. Each six-digit code uses crypto.randomInt. HMAC-SHA256 binds the OTP to SMS_LOGIN, phone and a random 256-bit challenge ID. Verification uses a timing-safe comparison and a conditional write checking phone, challenge, purpose, delivery, expiry, attempts, failure budget and unused state. One write consumes a correct code or increments failure state. TTL removal is housekeeping.

After consumption the existing repository creates or retrieves one user under the unique phone index, retries lookup on a duplicate and updates verification and login times with a status and role guard. A new user keeps PENDING, no roles, incomplete onboarding and the verified flow's language. Returning users retain their settings. Phone proof establishes control of the number only. Activation changes account status. Role assignment is an authorized action. Onboarding records required profile completion. Retailer business verification is a separate future check. None of those four actions is performed by SMS.

Suspended users, ADMIN, EXPERT, BUYER, FPO and all mixed roles are denied, including FARMER plus RETAILER. Only ACTIVE, onboarded users with one ordinary role receive regular scope. All other eligible accounts receive onboarding scope for identity and session management only. No business permission is granted. A limited session cannot upgrade automatically. Future business routes must require regular scope and their own authorization checks. Future account suspension, phone and privilege changes should revoke all sessions.

## Tokens and consistency

Access JWTs use jose, HS256 only, JWT type, JWT_ISSUER (krishiora), JWT_AUDIENCE (krishiora-web), subject user ID, random session ID, issued time and expiry. JWT_ACCESS_TTL_MINUTES defaults to 15. The API checks the live session and current verified, eligible account on protected requests and refresh. A revoked session blocks even an unexpired JWT.

One session represents one login and token family. Each opaque refresh value has 32 random bytes. MongoDB stores SHA-256 digests only. A compare-and-swap updates the current digest, appends its predecessor to history and updates activity without extending AUTH_SESSION_TTL_DAYS (7). Reuse revokes the family, including the winning replacement from simultaneous requests. Other devices remain independent. No grace period applies. At 2048 rotations require login again to bound history. See the rotation rationale in [RFC 9700 section 4.14](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14).

Authentication alone works on standalone MongoDB. [Farmer and retailer profile writes](ONBOARDING.md) require transactions. OTP consumption precedes account and session writes. A later failure can leave a pending user or an undelivered session and requires fresh verification. A failed rotation never returns tokens. Database failures can prevent revocation, so a failed logout must be retried. Use durable primary reads and majority writes in deployment, synchronized clocks and monitoring. Test failover before launch.

## Limits and audit

| Environment setting | Default | Scope |
| --- | --- | --- |
| OTP_TTL_SECONDS / OTP_RESEND_COOLDOWN_SECONDS | 300 / 60 | Validity and minimum time between reservations |
| OTP_MAX_ATTEMPTS | 5 | Wrong codes per challenge |
| OTP_MAX_REQUESTS_PER_HOUR / OTP_FAILURES_PER_HOUR | 5 / 15 | Rolling hour per phone across replacements, including failed sends and wrong codes on current challenges |
| OTP_REQUESTS_PER_IP_HOUR / OTP_VERIFICATIONS_PER_IP_HOUR | 120 / 600 | Requests per IP including invalid challenges |
| REFRESH_PER_IP_HOUR / REFRESH_PER_SESSION_HOUR | 1200 / 60 | Refresh requests by IP and recognized current session |
| AUTH_AUDIT_DAYS | 30 | Event retention target before asynchronous TTL cleanup |

IP and session counters use UTC clock hours and atomic increments. Bursts across a boundary are possible. Phone windows remain rolling. TRUSTED_PROXY_IPS defaults to empty. List only individual proxy addresses separated by commas and require proxies to sanitize forwarding headers. Tune IP budgets for shared networks and apply edge abuse controls before launch.

Audit records contain event type and timestamps only. Events cover OTP acceptance, delivery failure, failed and successful checks, throttling, login, refresh, replay, suspension, logout and revocation. Writes are best effort. Monitor AUTH_AUDIT_UNAVAILABLE. The HTTP logger records method, status and duration. Configure infrastructure to omit bodies, headers, cookies, phone numbers and credentials. Protect databases, backups and logs with least privilege.

## Production SMS gate

Select an Indian provider and implement SmsProvider with bounded timeouts, explicit acceptance semantics and sanitized failures. Add validated secret configuration and production wiring only after review. Acceptance does not prove handset delivery. Verify Hindi Unicode and English templates, delivery receipts, cost limits, retention and incident handling. Confirm the current TCCCPR and operator DLT process with the provider and legal counsel, including principal entity registration, assigned header, template registration, transmission of entity and content identifiers, applicable consent and sender-chain rules. See [TRAI guidance for senders](https://trai.gov.in/advice-to-senders). Existing test copy is unapproved. SMS carries SIM swap and number recycling risks. Privileged authentication requires a separate stronger mechanism.
