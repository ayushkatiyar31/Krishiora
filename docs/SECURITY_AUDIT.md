# Krishiora authentication review · Step 5.5

15 December 2026 · Local development assessment

**Production approval is withheld.** The Atlas owner must rotate the historically exposed credential and review access. Live delivery, stronger privileged authentication and the deployment controls in the [production readiness checklist](PRODUCTION_AUTH_CHECKLIST.md) remain open.

## Scope and method

Reviewed the existing Next.js and Express integration, environment validation, Indian phone normalization, challenge storage, SMS boundary, access verification, session rotation, account lifecycle, authorization, request handling, UI, audit retention, indexes and tests. Reviewed all six auth endpoints and both probes. Tests used locally spawned loopback MongoDB processes, generated keys and an in-process SMS adapter. No production or shared application database, carrier or remote deployment was tested. No Git history was rewritten.

This is a scoped engineering review. It does not establish the absence of vulnerabilities. Severity estimates describe potential impact given the observed behaviour. No active abuse was established.

## Findings and actions

| ID and severity | Component and evidence | Potential impact | Action and regression evidence | Remaining risk |
| --- | --- | --- | --- | --- |
| K55-01 · High | A credential-bearing MongoDB URI remains in reachable history for backend/.env.example. Value redacted. Current example uses loopback. | Anyone with a historical copy may have database privileges if the password still works. | Kept the safe example, verified ignore rules and repeated the local scan. No connection was attempted. | **Open.** Owner rotation and access review are unverified. File replacement alone cannot revoke a credential. |
| K55-02 · Medium | Auth router used express.json with an empty-body fallback. Unsupported media types could skip parsing on cookie-only actions. | An invalid request could still change session state when otherwise authorized. Origin and CSRF controls still applied. | Require JSON for nonempty bodies, reject bodies on reads and return 405 with Allow for wrong methods. Transport tests check 400, 403, 405, 413, 415 and absence of cookie updates. | Ingress body limits and forwarding need deployment tests. |
| K55-03 · Medium | Key validation accepted repeated high-variety hex blocks. Configured origins could contain a wildcard hostname despite the exact-origin contract. | A poor key could undermine cryptographic protection. Ambiguous origin settings could break legitimate browser requests. | Reject repeated blocks and wildcard hostnames. Tests cover unsafe config, identical keys, HTTP production origins and test SMS rejection. | A format check cannot prove entropy. Use a secret manager and independent random keys. |
| K55-04 · Low | Web and API responses lacked explicit anti-framing and content-type policies. | Unwanted embedding of the sign-in interface and inconsistent browser handling. | Added frame denial, nosniff, referrer protection and separate CSPs. Disabled Next identification. API and browser header checks and both website suites cover compatibility. | The web CSP is limited to framing, base URI and objects. It does not enforce a script nonce policy. Verify final proxy headers. |
| K55-05 · Low | Forced restoration skipped the in-flight promise. Leaving the document did not explicitly clear the code field or invalidate pending reads. | Redundant identity traffic and stale state during history navigation. | Coalesce concurrent checks, invalidate superseded reads on sign-in and pagehide, clear the code on pagehide and recheck restored state. Three same-tab restoration events generated one identity read. | Browser history snapshots vary by engine. Test physical devices. |
| K55-06 · Informational | npm ls marked @img/sharp-wasm32 and @emnapi/runtime extraneous in the local frontend tree. Both versions are in the lockfile under platform-related dependency paths. | Local installation may differ from a clean release install. | Reviewed the graph and both npm audits. No authentication library or dependency version changed. | Use clean lockfile installs on the release platform and repeat the audits. |

## Controls and evidence

- **Proof of phone control.** Node crypto generates six digits. A dedicated HMAC binds purpose, normalized number, challenge ID and code. Tests cover invalid input, protected storage, failed delivery, timing-safe verification code path, replacement, expiry, five-attempt exhaustion, rolling failures across resends, cooldown, parallel reservation and single consumption. The request path does not query users. New and returning accounts share the response shape. Provider acceptance is simulated.
- **Accounts and authorization.** The registry still grants only account:read:self and sessions:revoke:self to eligible verified users. Login and refresh use current account state. Role, phone verification, status, onboarding and scope checks are applied server-side. Tests cover unknown and mixed roles, forged fields, suspension, revocation, ownership mismatch and changed membership. Business resources are isolated test fixtures. No role-assignment route exists.
- **Session integrity.** The server pins HS256, validates issuer, audience, expiry, subject and session ID, and looks up live sessions. Opaque 256-bit refresh values are persisted only as digests. Rotation preserves absolute expiry and atomically records the old digest. Reuse revokes the family. Tests exercise invalid claims, wrong signatures, expiry, direct concurrent rotation, replay, logout and logout-all.
- **Browser concurrency.** Two tabs with an expired or removed access cookie shared a single refresh on reload. Logout queued behind a held rotation. Logout-all removed access in another active tab. A lost refresh response did not cause another rotation. Without Web Locks the browser required login. No raw credentials travel in tab signals. Browser storage holds only the non-secret coordination marker. A real access lifetime was shortened in the test process.
- **Transport and errors.** Credentialed CORS is limited to the configured origin. Each mutation requires that origin and the custom CSRF header. Tests cover missing and incorrect values, payload limits, malformed JSON, content types, wrong methods, cache protection, matching cookie removal, HttpOnly, Secure in production, strict SameSite and host-only paths. Logging excludes request bodies, cookies and rejected values. See [OWASP header guidance](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html).
- **Persistence.** Inspected actual TTL indexes on all four auth collections, unique current digest, history and revocation indexes. Expiry is evaluated before accepting an OTP or session independently of TTL cleanup. Tested database disconnect, reconnect, an actual server outage and persistent counters across instances. Injected a driver network error on session writes to confirm safe 503 responses and no replacement or deletion cookies. This fault was simulated. Two compiled API processes restored the same disposable session and shared the request budget across restart. A separate shutdown smoke invoked the SIGTERM handler and confirmed disconnection.
- **Privacy.** A local pattern scan used Git and Node because gitleaks was unavailable. It checked working files, eight reachable commits, client assets, Next server artifacts and compiled API text for credential-shaped MongoDB URIs, selected provider tokens, private key markers and secret assignments. Client assets were also checked for backend-only names. One multiline false positive at a blank example assignment was resolved by checking each line. Only K55-01 remained. This scan cannot rule out all encodings, unreachable objects or copies outside this checkout.
- **Usability.** The automated journey includes the public entry point, locale change, invalid input, network disruption, disabled and failed delivery, replacement and verification, pending and existing accounts, denied and unavailable states, session recovery and logout. The harness checks Hindi and English phone, OTP, account, denial and confirmation views for horizontal overflow and control height at 320, 360, 390, 768, 1024 and 1440px. Axe runs after each width sweep. Tests cover keyboard focus, numeric hints, alert text, leading zeros, one-edit multi-digit entry, cancellation and retained locale. They do not certify actual clipboard integration on smartphones, carrier autofill or screen-reader announcements.

## Reproduction

Use Node 24, npm, installed browser tooling and mongod on PATH. Run from the repository root. Check skip counts. No Atlas URI or carrier credentials are needed.

```sh
npm run lint --prefix backend
npm run typecheck --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run test:smoke --prefix backend
npm run lint --prefix frontend
npm run typecheck --prefix frontend
npm run build --prefix frontend
npm run test:auth --prefix frontend
npm run check:translations --prefix frontend
npm test --prefix frontend
npm audit --prefix backend
npm audit --prefix frontend
```

Repeat the frontend browser suite with TEST_PRODUCTION=1 as described in the [README](../README.md). The production run intentionally excludes five development showcase cases. See [development progress](DEVELOPMENT_PROGRESS.md) for final totals and [deployment gates](PRODUCTION_AUTH_CHECKLIST.md) for required external evidence. Both npm audits reported zero known vulnerabilities and neither lockfile contained deprecation flags. Results cover the tested dependency snapshot only.
