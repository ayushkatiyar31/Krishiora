# Shared cache and background jobs — Step 8.4

## Runtime

The Express process requires `REDIS_URL` in addition to MongoDB. Local development can use a private Redis 6.2+ instance at `redis://127.0.0.1:6379`; production configuration rejects plaintext `redis://` and requires `rediss://`. Do not put credentials in source control or logs. Redis and BullMQ clients are created only during server startup, never by importing the application factory.

The shared Redis cache is used for weather forecasts (10 minutes, with a one-hour stale fallback), location geocoding (24 hours), market provider refresh metadata (10 minutes) and alert-generation timestamps (5 minutes). Sensitive farm labels and IDs are not included in cached weather responses; geocode keys are hashed. Cache misses use short-lived Redis locks with owner-checked Lua release, so replicas coalesce the same provider load. Existing HTTP response fields and authorization remain unchanged.

BullMQ uses the `krishiora-background` queue for market refresh recovery and alert refresh jobs. Stable job IDs deduplicate work across replicas. Jobs have four total attempts with exponential backoff from one second, bounded completed/failed retention, a four-worker concurrency limit, a 20-job-per-second limiter and a bounded stalled-job recovery policy. A failed job is recorded for up to one day; the worker logs only job type and attempt count. Provider requests retain their existing timeouts. No payload, account data, API key or provider response is logged.

Weather and market provider circuit breakers coordinate state in Redis. They open after five consecutive failures for five seconds, permit one half-open probe, reset on success and expire state automatically. Provider-specific stale-data behavior remains in the existing services. Readiness returns only `ready` or `unavailable`; it checks MongoDB, Redis version/connectivity and queue operations without exposing topology or queue contents. Queue counts are emitted to server logs once per minute. No public metrics endpoint is provided.

## Shutdown and failure recovery

SIGINT/SIGTERM stop HTTP acceptance, close the worker and queue, quit Redis and disconnect MongoDB. Redis or queue loss makes readiness return 503. Liveness remains independent. Existing MongoDB-backed auth rate limits continue to work and do not depend on Redis. Market reads may return persisted records marked stale when a provider or refresh job is unavailable. Weather returns its bounded stale forecast when present, otherwise the existing stable unavailable response. Alert generation remains deterministic and MongoDB unique-key protected.

Configure Redis persistence and high availability in the hosting environment. Use TLS, a private network, authentication/ACLs, restricted keyspace access and capacity/eviction monitoring. Set an eviction policy that does not evict BullMQ queue keys; isolate queue storage from disposable cache data if the provider cannot enforce suitable policies. Back up and monitor queue failures operationally. Redis is not a source of truth for users, farms, observations or alerts.

## Verification

`backend/test/reliability.test.ts` verifies Redis configuration, cross-client cache coalescing and TTL expiry, breaker open/half-open recovery, and BullMQ retry/deduplication, delayed scheduling, worker concurrency and shutdown. The compiled-server smoke test starts its own loopback Redis and disposable MongoDB and checks session restoration across a process restart. These tests require Redis 6.2+. They use `redis-memory-server` as a test-only dependency and never use `REDIS_URL` from a developer `.env` or connect to a production service.

### Verification on 20 December 2026

Docker was installed but its daemon was not running, and WSL had no installed Linux distribution. The system `redis-server` was version 3.0.504, below the supported test minimum. For isolated tests on Windows, `redis-memory-server` launched a temporary Memurai 8.2.3 process (Redis protocol version 8.2.13) from the ignored `.local-checks/redis-memory-server` cache. The process bound to loopback, was stopped after each test, and did not modify production configuration. No production Redis was configured or contacted.

Results: backend regression suite 66/66 passed with zero skips; BullMQ retry/deduplication and Redis integration checks passed; compiled-server smoke test passed 1/1 with zero skips; backend lint, strict TypeScript check and production build passed. The alert integration fixture was made date-relative after the test correctly suppressed its hard-coded past forecast. A 1.5-second timeout on the shared ioredis client had also interfered with BullMQ blocking connections; the timeout was removed from the shared connection and the readiness probe now has its own bounded timeout. Redis failure and missing/stale provider data continue to fail closed or use only documented stale-cache behavior. These are isolated integration results, not a claim of production Redis availability or deployment readiness.
