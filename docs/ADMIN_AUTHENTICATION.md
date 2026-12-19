# Administrator authentication · Step 9.1

## Trust boundary and account provisioning

Administrator authentication is separate from ordinary SMS login. Public OTP authentication and public role selection continue to permit only FARMER and RETAILER. An administrator must have exactly the ADMIN role, an ACTIVE account and an enabled record in `admincredentials`; mixed-role accounts are denied. A normal SMS cookie is never accepted by admin endpoints.

There is no HTTP registration or bootstrap route. A trusted platform operator with backend host access provisions accounts using an interactive terminal:

1. Set `MONGODB_URI`, `ADMIN_JWT_ACCESS_SECRET`, `ADMIN_MFA_ENCRYPTION_KEY`, and the ordinary required backend settings in `backend/.env` or the deployment secret store.
2. Run `npm run admin:provision --prefix backend` on the backend host. The password is typed without terminal echo and confirmed. It must have 14–128 characters including upper and lowercase letters, a digit and a symbol.
3. The command transactionally creates a new ADMIN user, scrypt password hash, AES-256-GCM encrypted TOTP secret and audit event. It prints the `otpauth://` URI once. Transfer it to the administrator through a secure channel and remove it from terminal capture or logs. Do not copy it into tickets, source control or chat.
4. The administrator adds the seed to a TOTP authenticator. The seed is not retrievable from the API. Operator recovery requires `npm run admin:reset --prefix backend`, which securely replaces the password and TOTP seed, revokes every active admin session and writes an audit event.

These commands require a transaction-capable MongoDB replica set or Atlas deployment. Provisioning refuses to promote an existing farmer, retailer or other account; phone uniqueness is enforced by the database. Additional administrator accounts use the same host-controlled command. Restrict shell and database access to authorized operators and audit provisioning activity.

## Login and MFA

`POST /api/v1/admin-auth/login` accepts a normalized Indian mobile number, password and six-digit TOTP. Password verification uses Node scrypt with a unique random salt and fixed reviewed parameters. TOTP follows RFC 6238 with a 30-second step, SHA-1, six digits and one-step clock tolerance. An atomic monotonic `lastTotpStep` update prevents reuse, including concurrent requests. Invalid user, password, TOTP, disabled credential, mixed role and suspended account responses do not reveal which check failed. Missing-user attempts perform a dummy password KDF and TOTP calculation.

The successful response returns only minimal identity data and sets host-only, HttpOnly, SameSite=Strict cookies. Access lifetime defaults to 10 minutes; opaque refresh tokens contain 256 bits of entropy and are stored only as SHA-256 digests. Refresh rotates atomically, retains spent-token history and revokes the session on replay or concurrent reuse. The absolute session lifetime defaults to 12 hours and is not extended by refresh. The API exposes only the current administrator's sessions. Individual revocation and logout-all take effect on the next protected request; every `/me` and session request checks live account, credential and session state.

The browser dashboard first verifies `GET /me` and attempts one cookie refresh when appropriate. It shows the existing informational dashboard only after server verification. Session listing, current-session logout, individual revocation, logout-all and password change are available. Password change requires the current password and a fresh TOTP; password hash replacement, TOTP-step consumption, revocation of all sessions and audit event are one MongoDB transaction.

## Cookies and request protections

Cookie names are `kr_admin_access` and `kr_admin_refresh`; both are host-only, HttpOnly, SameSite=Strict and Secure in production. The access cookie is scoped to `/api/v1`; refresh is scoped to `/api/v1/admin-auth`. Deletion matches the same paths and attributes. State-changing endpoints require the exact configured Origin and `X-Krishiora-CSRF: 1`. Responses set Cache-Control no-store. Production should use a same-origin HTTPS site/API deployment. Never copy either cookie into JavaScript storage, logs or URLs.

## Limits, audit and operations

MongoDB-backed atomic counters persist across API replicas. Defaults are 20 sign-in attempts per IP/hour, 10 per normalized account/hour, 60 refresh requests per IP/hour and 10 per session/hour. The windows are fixed UTC hours; brief boundary bursts are possible. Limits throttle temporarily and never permanently lock the administrator account. Configure trusted proxy addresses before using forwarded client IPs.

Audit events include provisioning, operator reset, sign-in success/failure, replay rejection, rate limit, session refresh/revocation, logout and password change. Records contain actor ID, event, keyed IP digest and expiry only. They omit passwords, TOTP values/seeds, cookies, JWTs and raw IPs. Audit writes for successful login, credential changes and provisioning are fail-closed/transactional. Retention defaults to 180 days with MongoDB TTL cleanup; cleanup is asynchronous. No public audit-log API is included.

Configure independent high-entropy 32-byte values for `ADMIN_JWT_ACCESS_SECRET` and `ADMIN_MFA_ENCRYPTION_KEY`. Generate each with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` in a private terminal and put them in the secret store. Production startup fails if either key is absent, weak or equal. They must differ from ordinary `JWT_ACCESS_SECRET` and from each other. All API replicas require the same values. Encryption-key loss or rotation makes stored TOTP seeds unreadable; perform operator reset/re-enrollment before rotating that key. JWT-key rotation invalidates admin access tokens; revoke active admin sessions when rotating after compromise.

## API contract and limitations

See [administrator OpenAPI](admin-auth.openapi.json). The login UI has localized Hindi and English copy, mobile-friendly labeled controls and no registration link. The admin dashboard's user management, audit-log viewing, analytics and service controls remain unavailable; its existing cards are still marked upcoming. This step adds no admin CRUD, role assignment, farmer/retailer management operation or audit-feed endpoint.

TOTP is phishing-sensitive and depends on administrator device security and synchronized clocks. No recovery codes, hardware security key, WebAuthn, approval workflow, independent security alert channel or offline break-glass procedure is implemented. Protect operator access and authenticator setup delivery. Complete deployment threat review, backups and incident response before production use.
