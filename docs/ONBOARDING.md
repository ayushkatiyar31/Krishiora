# Account onboarding

## Farmer profile · Step 6.2

After OTP login or role selection, a verified PENDING user with exactly FARMER and incomplete onboarding receives `farmer-profile:create:self`. The browser opens /hi/onboarding/farmer or /en/onboarding/farmer and offers a resume link on the account page. Signed-out visitors return to localized login. Retailers, unassigned and privileged identities cannot submit the form. Completed farmers go to account.

1. Enter full name, state or union territory, district, village and preferred language. Place names are self-reported. The language preference starts from the account and is independent of the current display language.
2. Optionally choose activities, enter up to ten distinct comma-separated crops and supply a positive approximate land size with its unit. Leave both land fields empty to omit them. Skip clears this optional step. Local units have no assumed conversion.
3. Review the values. Back allows corrections. Save and activate submits once, then refreshes the live identity across tabs. The account page confirms completion. No business permissions or retailer verification are granted.

The browser keeps one account-bound draft in sessionStorage for recovery in the same tab after reload or language changes. Recovery expires after 30 minutes without edits or navigation between steps. Logout and confirmed completion clear the draft. It contains personal details, never credentials. If storage is blocked the form works in memory. Network failures allow retry. After an uncertain result, reload to check the account before retrying.

### Own profile API

Use /api/v1/onboarding/farmer with the access cookie. Writes require the trusted Origin, X-Krishiora-CSRF set to 1 and application/json under the shared 4 KB limit. Writes share 30 attempts per account per fixed hour. No user ID, roles, status or verification flags are accepted. See [OpenAPI](auth.openapi.json).

| Method | Permission | Result |
| --- | --- | --- |
| POST | farmer-profile:create:self | 204 after transaction commit. Send required fields and any optional fields without version. |
| GET | farmer-profile:read:self | 200 with own fields and version. No internal identifiers. |
| PUT | farmer-profile:update:self | 204 on full replacement. Include the current integer version from GET. Omitted optional details are cleared. |

GET and PUT require an ACTIVE, verified, completed sole FARMER. They are self-service permissions only. Invalid data returns 400, authentication failures 401 and ineligible accounts or CSRF failures 403. A missing profile returns 404 on read. Competing writes or stale versions return 409. A later repeated creation loses permission and returns 403. Rate limiting returns 429. Transactions require a replica set or compatible deployment. A standalone server returns 503 for unsupported transactions. No partial activation is allowed.

## Initial role selection · Step 6.1

## Eligibility and workflow

After OTP login the browser reads GET /api/v1/auth/me. The API checks the live SMS session and account on each request. Only a verified PENDING account with empty roles and onboardingCompleted false receives `onboarding:select-role:self`. The operation requires onboarding scope. Suspended, unverified, privileged and mixed-role identities remain blocked. Access to a business operation would require separate policy and lifecycle checks.

The protected pages /hi/onboarding/role and /en/onboarding/role use the shared language switcher and messages/auth catalogs. Signed-out visitors go to localized login. Pending farmers continue to their profile. Other selected and active accounts return to the localized account page. Eligible users can revisit the picker from their account. An audience hint may reorder the two cards. Neither starts checked. Use Tab, Space and arrow keys or touch to select, then Continue to confirm. A language change starts with an unconfirmed choice cleared.

## API contract

POST /api/v1/onboarding/select-role accepts exactly `{"role":"FARMER"}` or `{"role":"RETAILER"}`. Send application/json, the credentialed access cookie, the configured frontend Origin and X-Krishiora-CSRF set to 1. The shared router rejects compressed or oversized JSON (4 KB limit). The server derives the subject from authentication alone. Responses use no-store.

| HTTP | Meaning |
| --- | --- |
| 204 | Stored once, empty response, no new cookies. Recheck /me. |
| 400 | INVALID_ROLE_SELECTION or VALIDATION_FAILED for unsupported roles or invalid fields |
| 401 | Missing, expired, invalid or revoked session |
| 403 | CSRF_REJECTED, ACCOUNT_NOT_PENDING, ONBOARDING_NOT_ELIGIBLE or an existing account restriction |
| 409 | ROLE_ALREADY_SELECTED for a repeat or different choice on a pending account |
| 429 | RATE_LIMIT_EXCEEDED with Retry-After, 20 authenticated attempts per account per fixed hour |
| 500 or 503 | Storage failure or database unavailable. Check /me before assuming an outcome. |

Errors use the existing code envelope. Invalid authenticated attempts use ROLE_SELECTION_DENIED with five-minute deduplication. Successful writes emit ROLE_SELECTED. Both use existing anonymous audit retention. Authentication failures keep their existing handling.

## Persistence and lifecycle

A single MongoDB update matches the authenticated _id, PENDING, a date-valued phoneVerifiedAt, an empty roles array and onboardingCompleted false. It sets only roles to a single-element array plus the normal updatedAt timestamp. No upsert or new collection is needed. Competing updates cannot both match. A miss triggers a read to distinguish a conflict from lost eligibility. There is no public change or removal operation.

Phone verification, preferred language, login metadata and session identity survive selection. The account stays pending and incomplete. The next /me loses the selection grant and retains account read and session revocation. Farmers also gain the profile creation grant. Cross-tab signals carry no profile data. A lost response can be resolved by reloading the account. Retrying cannot overwrite a saved choice.

Agricultural shop setup and independent business verification remain future work. Selecting retailer grants no licence or commerce permission. A future second role needs its own eligibility, profile, verification, authorization and active-role rules before mixed accounts may sign in.

## Local checks

Run npm test --prefix backend with local mongod available, then npm run build --prefix frontend and npm run test:auth --prefix frontend. The harness starts disposable MongoDB and injects a test SMS adapter in process. Check the output for skips. Never point these checks at the application database.
