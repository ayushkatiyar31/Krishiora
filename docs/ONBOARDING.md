# Account onboarding

## Retailer profile · Step 6.3

After OTP login or initial selection, a verified PENDING account with RETAILER as its sole role and incomplete onboarding goes to /hi/onboarding/retailer or /en/onboarding/retailer. A resume link is available on the localized account page. Signed-out visitors return to login. Farmers and accounts without the grant cannot open the form.

1. Enter the owner's name and Indian shop mobile number. The login number is suggested. Changing the shop number leaves the verified login number untouched. The shop contact is self-reported.
2. Enter the shop name, business category, state, district, village or city, six-digit PIN and address. The PIN must start with a nonzero digit. Devanagari digits are accepted in the browser.
3. Choose one or more product categories. Registration and licence reference numbers are optional. Do not enter identity documents. The form accepts no attachments.
4. Review the details, correct them with Back and confirm activation. After a successful commit, the browser rechecks /me and opens the localized retailer dashboard. The account page remains available for session management. Other tabs revalidate. An ACTIVE account with a completed profile still shows UNVERIFIED business status. No sale, inventory or marketplace permissions are issued.

Draft recovery uses a tab-scoped sessionStorage entry matched to the user, with a 30-minute recovery window after the last change. It excludes both optional reference numbers. A reload or language switch from review returns to the product step to allow re-entry. Completion and logout clear drafts. The form remains usable when storage is blocked. A failed submission allows retry. Reload the account to resolve an uncertain response.

### Retailer dashboard

At /hi/retailer/dashboard and /en/retailer/dashboard the owner sees their shop contact, location, category, selected product categories and current business verification status. The seven upcoming business tools are informational only. Registration and licence numbers stay off the overview.

Edit profile opens the four-step shop form with the saved values. Changes remain in memory until confirmed. Cancel, reload and language changes discard unsaved edits. A conflicting write requires reloading the saved values and reviewing changes again. Shop details and applicable licences still require a separate review, which is not available yet.

### Retailer API

Use the access cookie at /api/v1/onboarding/retailer. POST and PUT require the trusted Origin, X-Krishiora-CSRF set to 1 and application/json with the shared 4 KB body limit. Both share a persistent budget of 30 writes per account per fixed hour. The server takes ownership from the live session. Unknown fields, including user IDs, roles, account flags and business verification status, are rejected. See [OpenAPI](auth.openapi.json) for field limits and category values.

| Method | Permission | Response |
| --- | --- | --- |
| POST | retailer-profile:create:self | 204 after atomic creation and activation. Omit version. |
| GET | retailer-profile:read:self | 200 with own profile, version and read-only businessVerificationStatus. |
| PUT | retailer-profile:update:self | 204 on full replacement. Supply the current version, omit read-only status. Omitted optional references are cleared. |

GET and PUT require an ACTIVE completed sole retailer. A stale version or concurrent conflict returns 409. A subsequent POST loses permission and returns 403. Invalid profiles or phone numbers return 400. Missing or revoked sessions return 401. Ineligible users and invalid CSRF return 403. GET returns 404 for a missing profile. Throttling returns 429. Unavailable transactions return 503. Never infer verification from the presence of a reference number. Only the business status is added to the existing account identity, with no reference numbers or shop contact data.

## Retailer business and licence verification · Step 9.2

At `/hi/retailer/verification` and `/en/retailer/verification`, an ACTIVE retailer owner can submit business identity, applicable licence details and private supporting documents. The page is bilingual and mobile-first. It is also reachable from the retailer dashboard.

- `GET /api/v1/onboarding/retailer/verification` returns the owner's verification status, submitted metadata and document metadata. Private document bytes are never returned in JSON.
- `POST /api/v1/onboarding/retailer/verification` submits or resubmits an allowed verification. It requires the retailer update permission, trusted Origin, `X-Krishiora-CSRF: 1`, JSON and application ownership.
- `GET /api/v1/onboarding/retailer/verification/documents/:documentId` streams a decrypted document only to its owner.

Submission accepts PDF, JPEG or PNG files up to 5 MB, validates file signatures rather than relying on the client MIME type, and encrypts document bytes with AES-256-GCM before MongoDB storage. Documents remain private and are not exposed through public profile APIs. Submission, document access and denied access are audit logged. Requests are persisted and rate limited. PENDING and VERIFIED submissions cannot be resubmitted; UNVERIFIED, REJECTED and NEEDS_RESUBMISSION may move to PENDING. No public/admin approval endpoint is implemented in this step.

## Admin retailer verification approval · Step 9.3

Privileged administrators use `/hi/admin/retailer-verifications` or `/en/admin/retailer-verifications`. The separate administrator password/TOTP session is required; the page and APIs fail closed for regular accounts.

- `GET /api/v1/admin/retailer-verifications` lists applications by status and optional bounded search.
- `GET /api/v1/admin/retailer-verifications/:id/documents/:documentId` provides an owner-privacy-checked encrypted document preview to an authenticated eligible administrator.
- `POST /api/v1/admin/retailer-verifications/:id/decision` atomically compares status and review version, then approves, rejects or requests corrections.

Only PENDING applications can receive a decision. Reject and correction decisions require a 5–500 character reason; approval optionally accepts a reason. The review version is a concurrency control and stale submissions return 409. An administrator cannot act on their own retailer account. Successful decisions update both verification and retailer profile status, append immutable review history and produce audit records. Admin approval and admin document-preview events are retained separately from regular-account audit events.

Statuses are `UNVERIFIED`, `PENDING`, `NEEDS_RESUBMISSION`, `REJECTED` and `VERIFIED`. Only VERIFIED should be used by future regulated-commerce gates. No regulated-commerce module exists in this repository step, so no marketplace sale route is newly enabled; future routes must enforce VERIFIED server-side and must not rely on a client-only status check. Self-approval and an admin approval workflow are intentionally absent.

## Retailer business management · Step 9.4

The authenticated localized `/hi/retailer/management` and `/en/retailer/management` pages manage shop identity/location/contact, opening hours, service categories, availability and public visibility. The API is `/api/v1/onboarding/retailer/shop`; GET requires retailer read access and PUT requires retailer update access, the trusted Origin, CSRF header and live ownership.

- PUT accepts current profile and shop versions for concurrency protection.
- Public visibility can only be enabled when the retailer profile status is `VERIFIED`.
- Sensitive profile changes set the retailer profile and verification workflow to `NEEDS_RESUBMISSION`, clear public visibility and are audit logged.
- Opening hours, services and availability are management-only fields; this step does not expose public discovery or create sales, payments or regulated listings.
- Private 9.2/9.3 documents and personal information remain unavailable through public shop management responses.

Stale versions return 409, unverified visibility requests return 403, invalid management input returns 400 and missing profiles return 404. Sensitive changes require a MongoDB transaction in supported replica-set deployments.

## Farmer profile · Step 6.2

After OTP login or role selection, a verified PENDING user with exactly FARMER and incomplete onboarding receives `farmer-profile:create:self`. The browser opens /hi/onboarding/farmer or /en/onboarding/farmer and offers a resume link on the account page. Signed-out visitors return to localized login. Retailers, unassigned and privileged identities cannot submit the form. Completed farmers go to /hi/farmer/dashboard or /en/farmer/dashboard.

1. Enter full name, state or union territory, district, village and preferred language. Place names are self-reported. The language preference starts from the account and is independent of the current display language.
2. Optionally choose activities, enter up to ten distinct comma-separated crops and supply a positive approximate land size with its unit. Leave both land fields empty to omit them. Skip clears this optional step. Local units have no assumed conversion.
3. Review the values. Back allows corrections. Save and activate submits once, then refreshes the live identity across tabs. The farmer dashboard confirms completion and links to the account page. Editing reuses the same form with the current profile version. Edits stay in memory and require review before saving. Leaving the page discards unsaved edits. No business permissions or retailer verification are granted.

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

The protected pages /hi/onboarding/role and /en/onboarding/role use the shared language switcher and messages/auth catalogs. Signed-out visitors go to localized login. Pending farmers and retailers continue to their respective profiles. Completed users return to the localized account page. Eligible users can revisit the picker from their account. An audience hint may reorder the two cards. Neither starts checked. Use Tab, Space and arrow keys or touch to select, then Continue to confirm. A language change starts with an unconfirmed choice cleared.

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

Phone verification, preferred language, login metadata and session identity survive selection. The account stays pending and incomplete. The next /me loses the selection grant and retains account read and session revocation. Farmers and retailers gain only their respective profile creation grant. Cross-tab signals carry no profile data. A lost response can be resolved by reloading the account. Retrying cannot overwrite a saved choice.

Independent business verification remains future work. Neither choosing RETAILER nor completing the profile grants a licence or commerce permission. A future second role needs its own eligibility, profile, verification, authorization and active-role rules before mixed accounts may sign in.

## Local checks

Run npm test --prefix backend with local mongod available, then npm run build --prefix frontend and npm run test:auth --prefix frontend. The harness starts disposable MongoDB and injects a test SMS adapter in process. Check the output for skips. Never point these checks at the application database.
