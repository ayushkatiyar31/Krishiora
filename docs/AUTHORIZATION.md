# Authorization · Step 5.4

Step 16.1 adds profit:manage:self only to current phone-verified ACTIVE/onboarded sole FARMER accounts with regular sessions. Financial APIs additionally predicate every record/audit/receipt query on owner, validate same-farm child/crop/cycle relationships and recheck current eligibility inside write transactions. Retailers, pending/onboarding sessions, suspended, privileged and mixed-role accounts receive no financial access. No business/admin permission is implied. See PROFIT_API.md.

## Trust boundary

Step 7.1 adds `farms:manage:self` exclusively for phone-verified ACTIVE, onboarded sole FARMER accounts. Farm APIs additionally require a regular session through requireCompletedOnboarding, enforce owner predicates independently and transactionally recheck account eligibility on every write. Existing onboarding sessions require a fresh sign-in even after activation. Retailers, pending users, mixed-role and privileged accounts get no farm grant. See [Farm API](FARMS_API.md).

Authentication verifies the signed access cookie and resolves the live session and user. Authorization checks whether that identity may perform a specific action on a specific record. The Express API makes the decision. Neither a JWT role claim nor browser state is a source of privileges. See [authentication](AUTHENTICATION.md) and [OpenAPI](auth.openapi.json).

## Administrator routes · Step 9.1

Ordinary effective-permission grants still give ADMIN no farm, retailer or self-service SMS capability. SMS login and public onboarding remain restricted to FARMER and RETAILER. An administrator authenticates only through the separate password-plus-TOTP `/api/v1/admin-auth` flow using an operator-provisioned account. Dedicated cookie names, JWT signing key and audience, session collection and live credential checks prevent an ordinary SMS cookie or role hint from opening the administrator session.

The localized login and dashboard pages call the admin API. The Express API is authoritative: `/me`, session listing, password change and revocation require an unrevoked, unexpired privileged session for an ACTIVE user whose only role is ADMIN and whose admin credential is enabled. Session revocation is scoped to the authenticated administrator. Login never creates an account. No admin user CRUD or business-management mutation API is included.

Admin route denial, MFA/password failures, rate limiting, successful sign-in, refresh replay, password change, provisioning and session revocation generate retained audit events without passwords, TOTP codes, cookies, tokens or raw IP addresses. Production startup requires separate high-entropy admin signing and TOTP-encryption keys. See [administrator authentication](ADMIN_AUTHENTICATION.md) and [API contract](admin-auth.openapi.json).

## Current grants

backend/src/modules/authorization/policy.ts derives two baseline grants from the live identity. account:read:self reads the account and sessions:revoke:self terminates its sessions across devices. A temporary third grant, onboarding:select-role:self, permits [initial role selection](ONBOARDING.md). No wildcard or administrative grant is recognized.

| Database roles | SMS eligibility | Effective self permissions |
| --- | --- | --- |
| Empty | Yes, onboarding scope | Baseline plus selection only when PENDING and incomplete |
| FARMER alone | Yes | Baseline plus farmer-profile:create:self when pending and incomplete; farmer-profile:read:self, farmer-profile:update:self and farms:manage:self when active and complete. Farm APIs also require regular session scope. |
| RETAILER alone | Yes | Baseline plus retailer-profile:create:self when pending and incomplete, or retailer-profile:read:self and retailer-profile:update:self when active and complete |
| ADMIN, EXPERT, BUYER or FPO | No | None |
| Multiple roles, duplicates or unknown values | No | None |

These table grants apply only to the ordinary SMS identity. An ACTIVE account requires completed onboarding and one eligible public role for regular scope. An onboarding session stays limited after activation until a fresh login. The requiresOnboarding field describes account progress independently of that session ceiling. Farmer and retailer profile actions are self-service only and grant no business capabilities. Administrator access uses the separate session and checks described above; it is not a grant in effectivePermissions. Current status or role changes take effect at the next API check. Revocation is checked on every protected request.

## Route policy

| Endpoint under /api/v1/auth | Checks |
| --- | --- |
| POST request-otp | Strict input, trusted browser request, quotas, challenge reservation and provider acceptance. No identity lookup |
| POST verify-otp | Strict input, quotas, one-time proof and live SMS eligibility before login |
| POST refresh | Refresh cookie, rate limits, replay detection, live session and verified eligible account. Rotation cannot extend absolute expiry |
| GET me | requireAuth plus account:read:self. Effective permissions are returned for presentation |
| POST logout | Present cookie credentials only, safe to repeat. No user ID is accepted |
| POST logout-all | requireAuth plus sessions:revoke:self. The user ID comes from the verified identity |

Every POST retains the origin and CSRF checks. Authentication endpoints reject client-supplied roles, permissions, status, verification and onboarding fields. The separate onboarding endpoint accepts only one public role.

## Adding a protected API

1. Decide which action is actually implemented. Define its exact permission, eligible roles and lifecycle tests. Account/profile permissions must never authorize business resources. Farm management has its own grant and additionally requires regular session scope. Keep business access out of the unselected and onboarding paths.
2. Apply database readiness, no-store and existing browser protections, including CSRF for mutations. Run requireAuth from modules/auth/auth.routes.ts. It resolves the current user and session through the existing services. Mount the centralized error handler last.
3. Compose guards from middleware/authorization.ts. requirePhoneVerification checks a verified identity. requireActiveAccount additionally requires ACTIVE. requireCompletedOnboarding additionally checks regular scope, one role and completion. requireAnyRole includes these lifecycle checks and matches at least one listed role. requirePermission requires a registered identifier and a current grant. Empty allowlists and missing data deny access. No all-role guard is needed while mixed accounts are blocked.
4. For a private record, add requireResourceAccess with a server-side adapter and a validated :id selector. The owner adapter must constrain lookup by record ID and authenticated user ID. The guard compares the returned ID and owner. The organization adapter obtains the organization from the record and checks current membership using a trusted repository. No request field proves membership. A missing record, mismatched identifier or failed relationship returns the same ACCESS_DENIED response. Use the checked record in res.locals.resource. Apply the same constraints to the database write itself and ensure membership is still valid at mutation time.
5. Add negative tests for another owner, another organization, stale membership, suspended accounts, forged fields and outages before exposing the API.

Farm ownership is enforced by the Step 7.1 repository and transaction predicates. Retailer inventory, assigned expert cases, buyer procurement, authorized FPO membership and administrative review operations remain future policies with no enabled business permission or endpoint. A future assigned-case policy must check the actual assignment.

## Frontend and errors

The localized account routes use RequireAccess with account:read:self. The all-device action uses sessions:revoke:self. hasAnyRole checks regular eligibility for future role-specific navigation. These controls only guide presentation. The Next.js proxy handles locale preference and never widens or decodes API cookies. Protected views render only after /me succeeds. Login redirects stay on fixed localized paths.

| HTTP | Codes and behaviour |
| --- | --- |
| 401 | AUTHENTICATION_REQUIRED, INVALID_SESSION, SESSION_EXPIRED. Existing coordinated recovery or localized login |
| 403 | ACCESS_DENIED, INSUFFICIENT_PERMISSIONS, ACCOUNT_NOT_ACTIVE, PHONE_VERIFICATION_REQUIRED, ONBOARDING_REQUIRED, ACCOUNT_SUSPENDED, SMS_AUTH_NOT_ALLOWED. Localized denial, no automatic refresh |
| 503 | DATABASE_UNAVAILABLE. Offer retry without declaring logout |

The audit service records SUSPENDED, SMS_ROLE_DENIED, ROLE_DENIED and RESOURCE_DENIED. A keyed, expiring counter limits each category to one event per account per five-minute window. Events contain only a category and timestamps. Ordinary missing credentials do not generate these events. Existing audit retention applies.

## Role assignment

POST /api/v1/onboarding/select-role checks the live grant and onboarding scope. The conditional write permits one FARMER or RETAILER choice. Activation and business checks are separate. Privileged assignment requires stronger authentication, explicit permission, review and an audit trail. Mixed roles remain denied.

## Verification

Step 5.5 retained exactly the two self permissions. The [security audit](SECURITY_AUDIT.md) distinguishes tests against disposable users and sessions from synthetic ownership and membership fixtures. Keep test handlers outside the production build.

Run `npm test --prefix backend` with mongod on PATH. backend/test/authorization.test.ts mounts synthetic resource routes only on its own loopback Express instance. MongoDB supplies the users and sessions. Owner records and memberships are test fixtures. Run `npm run build --prefix frontend` and `npm run test:auth --prefix frontend` for browser coverage using an injected SMS adapter. Check for skipped database tests. No test routes are part of the production app.

## Saathi foundation - Step 11.1

`saathi:use:self` is registered only for ACTIVE, verified-phone, onboarded sole FARMER accounts. The Saathi router independently requires a regular session; an onboarding session is not upgraded by completing a profile. Owner IDs always come from live authentication. Conversations/usage cannot be selected by a client-supplied owner. All message/storage consent is explicit. Existing cookie/origin/CSRF and persistent rate-limit controls apply. Before persisting an answer, session state is read again and account eligibility is transactionally rechecked. No expert, retailer, administrator, commerce or high-risk recommendation grant is implied. See SAATHI_API.md for contracts and limitations.
