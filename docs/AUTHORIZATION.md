# Authorization · Step 5.4

## Trust boundary

Authentication verifies the signed access cookie and resolves the live session and user. Authorization checks whether that identity may perform a specific action on a specific record. The Express API makes the decision. Neither a JWT role claim nor browser state is a source of privileges. See [authentication](AUTHENTICATION.md) and [OpenAPI](auth.openapi.json).

## Current grants

backend/src/modules/authorization/policy.ts consumes the existing User role array and public role list. The static registry recognizes only account:read:self and sessions:revoke:self. The first reads the current account, the second terminates its sessions across devices. No role implies administrative access. No wildcard is recognized.

| Database roles | SMS eligibility | Effective self permissions |
| --- | --- | --- |
| Empty | Yes, onboarding scope | Both |
| FARMER alone | Yes | Both |
| RETAILER alone | Yes | Both |
| ADMIN, EXPERT, BUYER or FPO | No | None |
| Multiple roles, duplicates or unknown values | No | None |

Both grants require a valid SMS session, verified phone and PENDING or ACTIVE account. A PENDING account has only these self capabilities. An ACTIVE account requires completed onboarding and one eligible role for regular scope. An onboarding session stays limited after activation until a fresh login. Current status or role changes take effect at the next API check. Suspension blocks protected reads, refresh and logout-all. Current-session logout remains usable to end the session. Revocation is checked on every protected request.

## Route policy

| Endpoint under /api/v1/auth | Checks |
| --- | --- |
| POST request-otp | Strict input, trusted browser request, quotas, challenge reservation and provider acceptance. No identity lookup |
| POST verify-otp | Strict input, quotas, one-time proof and live SMS eligibility before login |
| POST refresh | Refresh cookie, rate limits, replay detection, live session and verified eligible account. Rotation cannot extend absolute expiry |
| GET me | requireAuth plus account:read:self. Effective permissions are returned for presentation |
| POST logout | Present cookie credentials only, safe to repeat. No user ID is accepted |
| POST logout-all | requireAuth plus sessions:revoke:self. The user ID comes from the verified identity |

Every POST retains the origin and CSRF checks. No request can assign roles, permissions, status, verification or onboarding fields.

## Adding a protected API

1. Decide which action is actually implemented. Define its exact permission, eligible roles and lifecycle tests. Self permissions must never authorize business resources. Keep any new business grants out of the unselected and onboarding paths.
2. Apply database readiness, no-store and existing browser protections, including CSRF for mutations. Run requireAuth from modules/auth/auth.routes.ts. It resolves the current user and session through the existing services. Mount the centralized error handler last.
3. Compose guards from middleware/authorization.ts. requirePhoneVerification checks a verified identity. requireActiveAccount additionally requires ACTIVE. requireCompletedOnboarding additionally checks regular scope, one role and completion. requireAnyRole includes these lifecycle checks and matches at least one listed role. requirePermission requires a registered identifier and a current grant. Empty allowlists and missing data deny access. No all-role guard is needed while mixed accounts are blocked.
4. For a private record, add requireResourceAccess with a server-side adapter and a validated :id selector. The owner adapter must constrain lookup by record ID and authenticated user ID. The guard compares the returned ID and owner. The organization adapter obtains the organization from the record and checks current membership using a trusted repository. No request field proves membership. A missing record, mismatched identifier or failed relationship returns the same ACCESS_DENIED response. Use the checked record in res.locals.resource. Apply the same constraints to the database write itself and ensure membership is still valid at mutation time.
5. Add negative tests for another owner, another organization, stale membership, suspended accounts, forged fields and outages before exposing the API.

Farm ownership, retailer inventory, assigned expert cases, buyer procurement, authorized FPO membership and administrative review are future policies. No corresponding permission or endpoint is enabled. A future assigned-case policy must check the actual assignment.

## Frontend and errors

The localized account routes use RequireAccess with account:read:self. The all-device action uses sessions:revoke:self. hasAnyRole checks regular eligibility for future role-specific navigation. These controls only guide presentation. The Next.js proxy handles locale preference and never widens or decodes API cookies. Protected views render only after /me succeeds. Login redirects stay on fixed localized paths.

| HTTP | Codes and behaviour |
| --- | --- |
| 401 | AUTHENTICATION_REQUIRED, INVALID_SESSION, SESSION_EXPIRED. Existing coordinated recovery or localized login |
| 403 | ACCESS_DENIED, INSUFFICIENT_PERMISSIONS, ACCOUNT_NOT_ACTIVE, PHONE_VERIFICATION_REQUIRED, ONBOARDING_REQUIRED, ACCOUNT_SUSPENDED, SMS_AUTH_NOT_ALLOWED. Localized denial, no automatic refresh |
| 503 | DATABASE_UNAVAILABLE. Offer retry without declaring logout |

The audit service records SUSPENDED, SMS_ROLE_DENIED, ROLE_DENIED and RESOURCE_DENIED. A keyed, expiring counter limits each category to one event per account per five-minute window. Events contain only a category and timestamps. Ordinary missing credentials do not generate these events. Existing audit retention applies.

## Future role assignment

Only FARMER and RETAILER may enter a future public selection workflow. Verify ownership of the account, validate the requested role against an explicit allowlist, complete the relevant onboarding and independent business checks, then apply the authorized transition and revoke stale sessions. Privileged assignment requires stronger administrative authentication, explicit permission, review and an audit trail. FARMER plus RETAILER remains denied pending separate per-role onboarding, eligibility, verification and role-context rules. No activation, reinstatement or assignment occurs here.

## Verification

Step 5.5 retained exactly the two self permissions. The [security audit](SECURITY_AUDIT.md) distinguishes tests against disposable users and sessions from synthetic ownership and membership fixtures. Keep test handlers outside the production build.

Run `npm test --prefix backend` with mongod on PATH. backend/test/authorization.test.ts mounts synthetic resource routes only on its own loopback Express instance. MongoDB supplies the users and sessions. Owner records and memberships are test fixtures. Run `npm run build --prefix frontend` and `npm run test:auth --prefix frontend` for browser coverage using an injected SMS adapter. Check for skipped database tests. No test routes are part of the production app.
