# Initial role selection · Step 6.1

## Eligibility and workflow

After OTP login the browser reads GET /api/v1/auth/me. The API checks the live SMS session and account on each request. Only a verified PENDING account with empty roles and onboardingCompleted false receives `onboarding:select-role:self`. The operation requires onboarding scope. Suspended, unverified, privileged and mixed-role identities remain blocked. Access to a business operation would require separate policy and lifecycle checks.

The protected pages /hi/onboarding/role and /en/onboarding/role use the shared language switcher and messages/auth catalogs. Signed-out visitors go to localized login. Selected and active accounts return to the localized account page. Eligible users can revisit the picker from their account. An audience hint may reorder the two cards. Neither starts checked. Use Tab, Space and arrow keys or touch to select, then Continue to confirm. A language change starts with an unconfirmed choice cleared.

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

Phone verification, preferred language, login metadata and session identity survive selection. The account stays pending and incomplete. The next /me loses the selection grant and retains account read and session revocation. The browser refreshes identity in open tabs without sending account data through storage. A lost response can be resolved by reloading the account. Retrying cannot overwrite a saved choice.

Farmer profile setup and agricultural shop setup with independent business verification remain separate future work. Selecting retailer grants no licence or commerce permission. A future second role needs its own eligibility, profile, verification, authorization and active-role rules before mixed accounts may sign in.

## Local checks

Run npm test --prefix backend with local mongod available, then npm run build --prefix frontend and npm run test:auth --prefix frontend. The harness starts disposable MongoDB and injects a test SMS adapter in process. Check the output for skips. Never point these checks at the application database.
