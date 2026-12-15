# Production authentication readiness

**Launch blocked.** Keep this checklist separate from local development acceptance. Record the owner, review date and a link to redacted evidence for each sign-off. Do not record credentials, phone numbers, codes or cookies here.

## Credentials and persistence

- [ ] Atlas owner revokes or rotates the previously exposed password, updates authorized consumers, reviews access logs and confirms old access is disabled. Treat historical copies as exposed. Do not test the old credential.
- [ ] Review distribution of historical commits and backups. Coordinate any authorized cleanup separately.
- [ ] Confirm production Atlas TLS, network restrictions, least-privilege database permissions, named database, primary reads, write durability, readiness and all required unique, history and TTL indexes.
- [ ] Exercise failover, recovery, backup restoration, restart and shutdown in the target infrastructure.
- [ ] Configure independent random JWT and OTP keys in a secret manager. Test rotation, revocation and synchronized clocks across replicas.

## Delivery and account policy

- [ ] Select and review a commercial Indian SMS provider, handling delivery outcomes, retry limits, timeouts, billing, privacy and log redaction.
- [ ] Confirm current telecom obligations with the provider and counsel. Complete applicable principal entity, sender header, DLT chain, consent and Hindi and English template approvals. See [TRAI guidance for senders](https://trai.gov.in/advice-to-senders).
- [ ] Verify live OTP delivery and failure behaviour on consented test numbers across operators and scripts. Monitor delivery latency and cost.
- [ ] Establish separate strong authentication and authorized provisioning for administrators and privileged roles. Retain denial of mixed-role SMS sign-in pending review.

## Deployment and user experience

- [ ] Set NODE_ENV=production, the exact HTTPS frontend origin and public site origin. Keep AUTH_API_ORIGIN empty for same-origin routing. Route /api/v1 to Express without caching authentication responses or rewriting cookies.
- [ ] Verify HTTPS redirects, certificate renewal, HSTS rollout, CSP, framing restrictions, origin and CSRF header forwarding, trusted proxy addresses and sanitized client IPs at the actual ingress.
- [ ] Inspect Secure, HttpOnly, SameSite, host-only scope, matching paths, expiry and deletion in a production-like browser. Exercise simultaneous tabs, logout, replay detection and lost responses.
- [ ] Review application, CDN, proxy, database and observability retention and redaction. Enable alerts for suspicious delivery volume, repeated failures, replay, audit failures and database outages. Assign incident response owners.
- [ ] Test low-cost physical smartphones, slow networks, virtual keyboards, paste, one-time-code suggestions, assistive technology, keyboard-only interaction and both languages with people who use them.
- [ ] Repeat dependency, secret, build and regression checks on the exact release. Obtain a deployment security review and document remaining risks before launch.
