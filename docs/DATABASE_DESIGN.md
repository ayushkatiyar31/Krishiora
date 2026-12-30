# MongoDB and user data · Step 5.1

Step 16.3 adds CropBudget, immutable-result BudgetScenario and append-only API BudgetEvent history. Unique owner/request and budget/request identities protect idempotency; unique budget/version events protect atomic audit revisions. Plans soft archive, histories have no silent TTL, and scenario capacity is bounded at 50 per budget. Canonical scaled assumptions and exact hypothetical results remain separate from FinancialRecord transactions. See BUDGET_PLANNING.md.

Step 16.2 adds read-only snapshot financial analytics without new collections/indexes or persisted derived balances. Bounded owner/active-parent FinancialRecord/CropCycle reads supply BigInt paise sums and exact rational area/yield metrics; receipt and audit contents are excluded. Existing source revisions/archival change subsequent analytics reads. See PROFIT_ANALYTICS.md for allocation, denominator and rounding limits.

## Financial records — Step 16.1

FinancialRecord stores owner/farm with optional parcel/crop/cycle relationships, immutable kind/links/request UUID, exact bounded integer paise and quantity thousandths, coded category/date/notes, optional private encrypted receipt, version and soft archival. FinancialAudit stores unique record/version owner-only safe before/after revisions; no receipt bytes or TTL. Unique owner/request UUID and record/version audit indexes plus owner/date/farm indexes are created additively at startup. Existing replica-set transactions fence farmer eligibility, resource ownership, parent archival, versions and audit atomicity. No existing indexes/collections are dropped. See PROFIT_API.md for precision, retention, private receipt/key and deployment limits.

Step 15.1 retains canonical MandiPrice history, adds nullable arrivalsTonnes and an additive reportingDate/state/commodity index. Deterministic source/region/market/commodity/variety/grade/date/unit IDs deduplicate observations; no TTL removes price history. See MARKET_HISTORY.md for ingestion, aggregation and source coverage limitations.

## Digital farm twins — Step 14.1

Step 14.3 adds TwinScenario: immutable owner/farm, snapshot ID/version, Twin consent timestamp, UUID request ID, per-scenario consent version/time, canonical hypothesis input/result and absolute expiresAt. Unique owner+request, owner+farm+createdAt+ID and TTL indexes are provisioned additively before readiness. Creation/deletion and minimal TwinEvent SIMULATION_CREATED/SIMULATION_DELETED entries commit in the existing farmer transaction. Default scenario retention is seven days, capped by source snapshot expiry; logical expiry is enforced independently of TTL. The history cap is default 50 live rows per farm. Source expiry hides a scenario, and Twin consent configuration/revocation deletes scenarios transactionally. No private data is cached in Redis or sent to an external model. These private projected records require deployment encryption at rest. See TWIN_SIMULATIONS.md.

Step 14.2 adds TwinGrowthObservation (immutable owner/farm/parcel/cycle, UUID request, stage, observation date, farmer source, timestamps) with unique owner+request and ordered owner+farm+cycle history indexes. Stage data is removed by Twin consent revocation. TwinSyncIntent stores owner/farm/head-version, PENDING/DISPATCHED/DONE state, dueAt, lease/token expiry, delivery generation, safe queue failure code and optional DONE expiry. Unique owner+farm+version, due-state/lease and TTL indexes support atomic source commits and distributed recovery. Unconsumed work has no TTL; completed intents expire after 30 days. FarmTwin has an additional state+ID index for bounded legacy backfill. All indexes are additive at startup.

Snapshots now include growth history, partial dated weather samples, capture-time condition rules and source change summaries. Snapshot/head/audit and next synchronization intent commit in the same existing replica-set transaction. Acknowledged queue jobs do not retire the durable intent until the snapshot commits. Current consent and owner/farm/version checks fence duplicate/redelivered jobs. Explicit twin-data-2 permits transient code-only health observations; legacy grants remain reference-only. Decrypted visual observations are not copied into these collections. See TWIN_CONDITIONS.md for timing, retention, consent downgrade and recovery limits.

FarmTwin uniquely references owner+farm and stores monotonic version, ACTIVE/REVOKED state, versioned consent/time, separate weather consent, selected assessment IDs and lastSyncedAt. TwinSnapshot is a projected recorded-data document with unique owner+farm+version, schemaVersion, source IDs/versions/dates, missing-data markers and absolute 30-day expiresAt TTL. TwinEvent stores minimal transactional consent/sync/revoke provenance with owner+farm+createdAt and AUTH_AUDIT_DAYS TTL. Startup creates indexes additively before readiness. Reads enforce logical expiry and current account/farm/consent eligibility independently of TTL.

Existing sources remain authoritative: active farm/parcels, non-archived crops/activities/soil/irrigation, consented weather and explicitly selected assessment references. Soil cards, photographs, private activity notes, assessment result text and account PII are excluded. Historical values intentionally retain as-recorded source state; expired/deleted health references are dynamically suppressed. Revocation/configuration changes delete previous snapshots transactionally and block old jobs. Boundary polygons do not exist and are not inferred from points/areas. No raw measurements, bigha conversion factors or predictions are invented. Private twin snapshots require deployment encryption at rest; they are not stored in shared Redis or passed to AI. See TWINS_API.md for schemas/contracts, consistency, freshness policies and queue recovery limits.

## Private Saathi audio cache — Step 13.2

TtsAudio stores owner/conversation/request references, language/speed, PROCESSING/READY state, duration, absolute expiresAt, hidden HMAC cache identity and hidden encrypted WAV. Audio uses independent TTS_STORAGE_KEY and owner+audio-ID encryption binding. The keyed cache identity includes source, exact canonical policy text, language, speed, voice/provider version and policy version; no plaintext transcript/audio or public URL is stored. Additive unique(owner,cacheKey), owner+conversationId and TTL(expiresAt, expireAfterSeconds=0) indexes support shared private deduplication and cleanup. Cache deadlines are at most ten minutes and never exceed parent expiry or extend on hit. Logical expiry/current source authorization is mandatory for every playback. Transactions fence parent deletion against generation completion. Conversation deletion cascades cache cleanup; TTL handles failed cleanup/crash leftovers. No user model/permission changes. See TEXT_TO_SPEECH.md and TTS_API.md.

## Speech review drafts — Step 13.1

SpeechDraft is separate from users/conversations: owner reference, PROCESSING/REVIEW/CONFIRMED status, hi/en/hi-en language, quality, encrypted transcript, timestamps and absolute expiresAt. Raw audio is never stored. The independent SPEECH_STORAGE_KEY uses the established encryption helper with owner+draft-ID binding; ciphertext is excluded from default projections. Additive TTL(expiresAt, expireAfterSeconds=0) and owner+expiresAt indexes are created at managed startup. Default retention is five minutes (maximum ten), never extended by confirmation. All operations enforce logical expiry independently of TTL deletion. Atomic REVIEW→CONFIRMED prevents conflicting edits; ownership scopes and fresh session checks fence unauthorized results. Processing failures delete their draft; crash leftovers expire. No history/public file endpoint, user model changes or new business grants. See SPEECH.md and SPEECH_API.md.

## Crop health private images - Step 12.1

`CropHealthImage` links to its immutable owner and owner-scoped upload UUID. It stores language, storage consent version/time, fixed expiry, normalized width/height/byte count, UPLOADED/PROCESSING/COMPLETED/FAILED state, a private request fingerprint, separately encrypted image/crop-details/result fields and at most three processing-consent/attempt/usage/error records. Optional farm/parcel/cycle associations live in private crop details; ownership/relationships are resolved through existing models. Image/result fields and leases are excluded from ordinary projection/serialization. APIs use explicit owner-safe views and a separate authenticated JPEG byte route.

Additive indexes: unique owner+uploadRequestId; owner+createdAt descending+ID descending for history; expiresAt TTL with zero expiry delay. Logical expiry is enforced on every data read/analysis independently of TTL scheduling. Existing replica-set farmer-eligibility transactions serialize upload/cap checks and generation lease/result writes; network calls occur outside transactions. Late writes require the current unexpired owner record/lease and live eligibility. Failed/expired leases require explicit new consent/request IDs; accepted result history cannot be overwritten.

The independently keyed encrypted MongoDB document is private storage, not a public file server or shared knowledge corpus. Re-encoding strips image metadata before retention. Default retention 14 days and cap 20 live images per farmer are configurable; ciphertext/base64 overhead adds storage cost. Owner deletion removes blobs/details/results/attempts atomically. Original files, filenames and free-form notes/GPS are not stored. Backups, TTL cleanup, key migration and future production sizing still need operational governance. No production collection/index is dropped or synchronized. See CROP_HEALTH.md and CROP_HEALTH_API.md.

## Crop master and cycles · Step 7.3

Startup upserts 16 bilingual CropMaster entries by stable string _id. Each entry holds English and Hindi names. Language changes never create a second crop. CropCycle stores that code and immutable owner, farmId and parcelId references, an owner-scoped request UUID, variety, season, area and unit, date strings, optional yield with unit, lifecycle status, version, archive flag and timestamps. See [contracts](FARMS_API.md).

Indexes cover unique (owner, requestId), owner/archive/sowing date/ID listing, parcel/status and farm/status. The existing account transaction serializes writes by owner, including farm and parcel changes. Concurrent attempts are checked against committed land allocations when the transaction retries. A version mismatch rejects a stale update. Each registration is a separate historical cycle. In-place corrections are not an audit log.

The capacity check sorts all parcel start/end events with starts first on equal dates. It sums concurrent area in the parcel unit, including archived cultivation and excluding cancelled plans. A date correction, parcel resize or unit change must also fit recorded usage. Farm or parcel archival is blocked while a cycle is planned, sown or growing. No soil or irrigation measurements are copied into these records.

## Parcel records · Step 7.2

`parcelrecords` references a LandParcel by immutable parcelId. The immutable kind separates soil entries from irrigation. The index (parcelId, kind, archived, _id descending) serves history. A partial unique index on parcelId for active irrigation documents enforces one current profile. Startup adds both indexes. Each test stores its source and only supplied observations, date and unit-bearing readings. Irrigation fields describe reported practice. Timestamps track entry time separately from test date.

LandParcel.recordsVersion starts at 1, including for previously stored documents read through Mongoose. Writes recheck the user in the existing transaction, validate the owner and active parents, compare the shared recordsVersion and increment it with the change. Concurrent edits to different entries can conflict by design. This revision is separate from area and farm edit versions. Reads use snapshot transactions. Archives retain the observations, remove them from current results and clear card bytes on individual record archival. Parent archival only freezes child data.

Card bytes are private MongoDB binary data excluded by default. Sharp decodes bounded JPEG/PNG uploads, applies orientation, downsizes to at most 2400 pixels per side and encodes a metadata-free JPEG. Original files and filenames are not retained. Treat database copies and backups as sensitive. See [parcel API](FARMS_API.md).

## Farm and land parcel collections · Step 7.1

`farms`: immutable userId reference, immutable creation requestId (UUID v4), name, state, district, village, ownershipType (OWNED/LEASED/SHARED), optional paired latitude/longitude, ACTIVE/ARCHIVED status, positive version, createdAt/updatedAt. Indexes: `(userId, requestId)` unique for retry deduplication; `(userId, status, _id descending)` for owner listings. Multiple farms belong to one user; names need not be unique.

`landparcels`: immutable farmId reference, name, area, ACRE/HECTARE/BIGHA unit, optional description, ACTIVE/ARCHIVED status, version and timestamps. Index `(farmId, status, _id descending)` supports owner-validated parent retrieval and parcel listings. All writes require a transaction, recheck the ACTIVE/onboarded FARMER account, and compare parent/record versions. MongoDB references alone do not enforce ownership; repository predicates and transactions do. No collection or index is dropped.

Totals are computed from ACTIVE parcel records, not stored independently or copied from the onboarding land estimate. Acre/hectare conversions use standard units; bigha remains separate until a reviewed, region-specific factor exists. Archival retains data and is irreversible through the current API. A farm archive freezes its children without a destructive cascade. Read snapshot and write transactions require a replica set (the existing disposable test harness supplies one). Details, schemas, errors and exact area conversion source: [Farm API](FARMS_API.md).

The API has one process-wide Mongoose connection and a private users module. Step 5.2 adds [authentication](AUTHENTICATION.md) using this same connection. Configure the required signing and HMAC secrets before starting the API.

## Configuration

Use Node 24.11+ on the project's Node 24 line. Supply PORT, FRONTEND_ORIGIN and MONGODB_URI in the backend environment. Local runs may use backend/.env. Keep connection strings out of Git, command history, logs and all frontend variables.

Specify an application database in the URI path. Its name must contain 1–63 ASCII letters, digits, underscores or hyphens. The application rejects admin, local and config. No separate MONGODB_DB_NAME setting is needed. The driver validates host, options and credentials.

### Local development

1. Install MongoDB Community Server and start its local service. Alternatively start a private development instance in a dedicated data directory. For example, on Windows with mongod on PATH, run the commands below in a separate terminal. Use a vacant port. Keep this unauthenticated example on loopback only.
2. From the repository root copy backend/.env.example to backend/.env on first use. Preserve any existing settings. Set MONGODB_URI to `mongodb://127.0.0.1:27017/krishiora`, adjusting the port if needed.
3. Run `npm run dev --prefix backend` and check both endpoints below.

```powershell
New-Item -ItemType Directory -Force -Path "$env:LOCALAPPDATA\Krishiora\mongo"
mongod --dbpath "$env:LOCALAPPDATA\Krishiora\mongo" --bind_ip 127.0.0.1 --port 27017
```

### MongoDB Atlas

1. Use an Atlas cluster for the correct environment. Allow the backend's egress address or a private connection. Create an application database user scoped to the target database. It needs read/write access and permission to list collections, list indexes and create the required index when missing.
2. Choose **Connect → Drivers** and copy the Node.js URI into the deployment secret store. Substitute the actual credentials, percent-encoding reserved characters in the username and password. Keep the supplied options and TLS enabled. Insert the database name before the query string.
3. Example shape only — `mongodb+srv://<user>:<encoded-password>@<cluster-host>/krishiora?retryWrites=true&w=majority`. Never use this placeholder literally. Verify readiness from the deployment environment.

See MongoDB's [Atlas cluster connection guide](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/) and [connection string formats](https://www.mongodb.com/docs/manual/reference/connection-string/).

## Connection and probes

Only the startup entry point initiates a connection. Importing the application or a model opens no sockets. config/database.ts shares one connection promise and driver pool, capped at ten connections. Connection and server selection timeouts are five seconds, socket timeout is fifteen seconds and heartbeat frequency is two seconds. Commands are not buffered by the user schema.

Startup connects, checks or creates the required index, and tests readiness before accepting HTTP requests. Invalid configuration, connection or index failure aborts startup with a nonzero exit code. A supervisor can restart the process after correction. During an outage after startup the process stays alive while the driver monitors recovery.

| GET path | Behaviour |
| --- | --- |
| /api/v1/health | 200 and `{"status":"ok"}` while the HTTP service runs |
| /api/v1/ready | 200 and `{"status":"ready"}` after connection, ping and index checks. Otherwise 503 and `{"status":"unavailable"}` |

Concurrent probes share work. Each caller waits at most two seconds for a probe. User repository operations require this same check before using the driver. Neither endpoint returns account or topology details. SIGINT/SIGTERM stop new HTTP traffic, give active requests up to ten seconds to drain, and close the database connection.

## Users collection

| Field | Type and rule |
| --- | --- |
| _id | MongoDB ObjectId |
| fullName | Optional trimmed string, up to 120 characters |
| phoneNumber | Required unique E.164 string |
| roles | Array of distinct supported roles, initially empty |
| preferredLanguage | hi (default) or en |
| phoneVerifiedAt | Date or null, initially null |
| accountStatus | PENDING (default), ACTIVE or SUSPENDED |
| onboardingCompleted | Boolean, initially false |
| lastLoginAt | Date or null, initially null |
| createdAt, updatedAt | Mongoose timestamps |

The schema supports multiple roles. [Initial selection](ONBOARDING.md) conditionally replaces an empty roles array with exactly one FARMER or RETAILER role using the existing _id index. ADMIN, EXPERT, BUYER and FPO require explicit authorized workflows. No role can be supplied to the pending-account service. Creation never verifies the phone or activates access. Later flows must check verification and onboarding requirements before activation and require authorized review for suspension or reinstatement.

Farmer and retailer profiles reference users._id through userId. Keep land records, shop information and business data separate from User. No Aadhaar, banking information, identity documents, passwords, OTPs, sessions or tokens belong in this schema.

## Privileged administrator authentication · Step 9.1

Administrator accounts remain in `users` with exactly the `ADMIN` role, `ACTIVE` status and no SMS verification. They cannot sign in through the ordinary OTP path. A unique `admincredentials.userId` points to a provisioned user. The credential stores a scrypt salt/hash, AES-256-GCM encrypted TOTP seed (ciphertext, IV and tag), last accepted TOTP step and optional disabled timestamp. TOTP seeds and passwords are never stored in plaintext. `admincredentials.userId` is unique.

`adminsessions` stores opaque session ID, user reference, SHA-256 refresh-token digest, consumed digest history, authenticated/last-activity/absolute-expiry timestamps and revocation reason/time. Unique digest, history, user/revocation/recent and TTL expiry indexes support rotation, replay detection, session listing and cleanup. Admin refresh rotation never extends the absolute 12-hour session lifetime. TTL cleanup is asynchronous; authentication checks expiry and revocation directly.

`adminaudits` stores event category, optional actor administrator ID, keyed IP digest and retention expiry. It excludes passwords, TOTP codes, cookies, access/refresh tokens and raw network addresses. Audit retention defaults to 180 days; TTL deletion is asynchronous. Initial provisioning, operator password/MFA reset and self-service password replacement use MongoDB transactions, so identity or credentials, session revocations and audit records cannot be partially committed. These operations require a replica-set or sharded MongoDB deployment. Startup verifies indexes without dropping collections or indexes.

Admin signing and MFA encryption keys are independent 32-byte random hex secrets and are separate from ordinary JWT/OTP keys. Store them in deployment secret management. Losing or rotating the TOTP encryption key prevents existing MFA seeds from decrypting; use the operator-only reset command with controlled secure delivery to re-enroll an administrator and revoke their sessions.

## Normalization, indexes and privacy

The service and model use one libphonenumber-js/max validator. Accept a ten-digit national mobile number or a +91 prefix with optional spaces or hyphens. Reject numeric values, other country codes, non-mobile ranges and non-scalar inputs. Format and range checks do not establish ownership. The database stores a string with +91 followed by ten digits.

MongoDB's default _id index covers ID lookup. A full, unique ascending phoneNumber index handles mobile lookup and concurrent inserts. There are no speculative role or status indexes. Before a production rollout, review existing records for missing, noncanonical or duplicate numbers. Resolve anomalies through an approved migration. An operator can provision and inspect the index in the intended application database using mongosh.

```js
db.users.createIndex({phoneNumber: 1}, {unique: true})
db.users.getIndexes()
```

Startup accepts an equivalent full unique index, including a custom name. Otherwise it requests index creation and verifies the resulting definition. A conflicting index or existing duplicates must be resolved before service. The application never drops indexes or collections. Confirm a single-field phoneNumber key, unique true, no sparse or partial filter, and HTTP readiness 200 before allowing future authentication traffic.

Only pass normalized scalar inputs to repository filters. The service accepts phoneNumber and optional fullName and preferredLanguage. Other fields are rejected. User JSON and object serialization allow only preferredLanguage and onboardingCompleted. Treat hydrated documents as private. Avoid raw queries in response handlers. Logs omit phone numbers entirely, including paths, query strings, request bodies and database errors.

Stable internal errors include INVALID_PHONE_NUMBER, INVALID_USER_INPUT, VALIDATION_FAILED, DUPLICATE_PHONE, DUPLICATE_KEY, DATABASE_UNAVAILABLE, DATABASE_INDEX_ERROR and DATABASE_OPERATION_FAILED. Keep duplicate-account detection internal to avoid enumeration. Future public authentication responses must not reveal account existence. The frontend can localize suitable public codes.

## Authentication collections · Step 5.2

Startup calls createIndexes for each collection before accepting requests. Check listIndexes during deployment. Resolve existing conflicts explicitly. No collection or index is dropped. The readiness probe continues to check connectivity and the unique user phone index. It does not continually inspect every auth index.

| Collection | Keys and retention |
| --- | --- |
| otpchallenges | Normalized phone as unique _id, current random challenge ID, purpose, language, keyed digest, delivery, expiry, consumption, cooldown, attempt count and bounded rolling timestamps. TTL on cleanupAt one hour after reservation or last wrong guess |
| authsessions | Random family _id, userId, SMS method, scope, authentication and activity times, absolute expiry and revocation metadata. Unique refreshDigest, multikey history, compound userId and revokedAt, TTL on expiresAt |
| authcounters | HMAC of action, IP or session and UTC hour as _id. Atomic count with TTL on expiresAt |
| authaudits | Event category and timestamps, TTL on expiresAt set from AUTH_AUDIT_DAYS |

Every TTL index uses expireAfterSeconds zero. Logical expiry is enforced independently. Treat challenge keys and stored hashes as sensitive. Users retain their existing schema. Successful SMS verification updates phoneVerifiedAt and lastLoginAt under a conditional write. It does not activate, onboard or assign roles. Each session rotates within a single document and standalone MongoDB is supported.

## Authorization · Step 5.4

Role grants are static. The API resolves permissions from live account and session data. No schema or index changes were needed. Existing authcounters also holds keyed five-minute denial markers to bound events in authaudits. No user ID is written to an audit event. See [authorization](AUTHORIZATION.md).

## Farmer profiles · Step 6.2

The farmerprofiles collection has a required immutable unique ObjectId userId referencing User. Startup creates its unique index before accepting requests. The profile stores fullName (120 characters), state, district and village (80 each), preferredLanguage (hi or en), activities, majorCrops, landSize, landUnit, version, createdAt and updatedAt. Optional arrays default to empty. Land size and unit are nullable together. The size is self-reported in the selected unit without conversion. No ownership documents, exact coordinates or financial identifiers are collected.

Profile creation and replacement require a transaction-capable MongoDB replica set or sharded deployment with primary reads and majority writes. The transaction conditionally writes the verified sole FARMER account and creates or replaces its profile. Creation switches PENDING to ACTIVE and sets onboardingCompleted. User name and language are synchronized for account display. Version starts at 1 and increments on a matching PUT. A duplicate profile, stale revision or write failure aborts both writes. Existing accounts are never backfilled or activated during startup.

For local development start a fresh empty data directory with `mongod --dbpath <empty-directory> --bind_ip 127.0.0.1 --port 27018 --replSet krLocal`. In a separate terminal run `mongosh --port 27018 --eval "rs.initiate()"`. Once primary, set the ignored backend .env MONGODB_URI to `mongodb://localhost:27018/krishiora?replicaSet=krLocal`. Keep separate fresh signing keys. The onboarding tests start their own ephemeral single-node replica set and require no manual setup. Standalone databases remain usable for authentication and role selection.

## Retailer profiles · Step 6.3

The retailerprofiles collection has a unique immutable userId referencing User. Startup creates the owner index before serving requests. Required fields include ownerName, shopName, businessCategory, contactNumber (Indian E.164 mobile), state, district, villageCity, pinCode (six-character string), address and a nonempty set of productCategories. Optional registrationNumber and licenceNumber are self-reported business references. They are only available through the owner's profile endpoint. No documents are stored. Timestamps track creation and edits.

The shared profile transaction requires the same MongoDB replica-set configuration as farmer onboarding. It rechecks owner, sole role, verified phone and lifecycle, synchronizes User.fullName to ownerName and commits the profile with ACTIVE and onboardingCompleted true. Phone verification, login number and language are preserved. Duplicate insertion aborts activation. Updates match owner and current version, incrementing from 1. A stale update rolls back the user write. The shop contact is independent of the login number and need not be unique.

The server creates businessVerificationStatus as UNVERIFIED. This field is immutable in Step 6.3. Updates are limited to unverified records. Any future verification workflow will require independent authorization and rules for edits. See [retailer onboarding](ONBOARDING.md).

## Tests

Step 5.5 verifies all four TTL definitions, current digest uniqueness, rotation history and the session revocation index in an isolated database. The compiled restart smoke check reuses only a temporary loopback database across two processes and verifies an existing session and persisted request limit. No production schema or migration is required.

Run `npm test --prefix backend`. With mongod on PATH the integration test starts a separate real process bound to 127.0.0.1 on an ephemeral port with a fresh temporary directory. It exercises concurrent creation, lookups, index conflicts, connection loss and readiness. It never uses the configured URI or a running service. It stops its own child and removes its own temporary directory. If mongod is absent the integration test reports a skip. A startup failure of an installed binary is a test failure. Unit tests exercise validation and serialization without a database. Other HTTP tests use injected readiness and simulated driver errors.
# Step 7.4 activity collections

ActivityType holds stable codes and Hindi/English labels for preparation, sowing, irrigation, fertilization, weeding, pest management, inspection and harvesting. FarmActivity stores owner, farm, parcel, optional crop cycle, type code, scheduled and actual completion dates, notes, optional normalized private photo bytes, status, version, archive flag and timestamps. Owner/requestId is unique. Owner/archive/date and parcel/status indexes support listings. Readiness seeds the catalog and creates indexes without dropping existing data. Transactional owner serialization and version comparison prevent concurrent writes from silently overwriting each other. Archived records remain as history; overdue is calculated during reads rather than stored.

## Step 8.2 mandi price records

`mandiprices` stores published market observations shared across accounts: commodity, variety, optional grade, state, district, mandi, min/max/modal price, `INR/QUINTAL`, ISO reporting date, source and ingestion time. A deterministic SHA-256 natural key covers source and normalized market/commodity identity, grade, date and unit. Idempotent upserts permit corrections for the same source observation and preserve other history. Compound indexes support location/commodity/date and commodity/variety/mandi/date lookups. Startup adds indexes and does not drop data.

Only the backend `DataGovMandiProvider` ingests a bounded official data.gov.in batch, validating source values before storage. API credentials remain in backend environment configuration. See [market API and current source availability](MARKETS_API.md).

## Step 8.3 farm alerts

`farmeralerts` stores deterministic, owner-scoped platform notices. Each record has a unique stable dedupe key, farmer owner, farm ID, related crop codes and planned activity IDs, `WEATHER` or `MARKET` category, `INFO`/`WARNING`/`URGENT` severity, stable rule code, bounded rule data, source, explicit `PLATFORM_NOTICE` type, observed/created times, expiry and nullable read time. Compound owner/expiry/read indexes support scoped reads; an expiry TTL index is cleanup only. The service always applies `expiresAt > now` itself. Indexes are created at startup without synchronizing or dropping production data.

The alert generator reads active owned farms, current crop/activity records, existing weather forecasts and stored mandi reports. It does not create sensor, forecast or market observations. See [alert API and deterministic threshold definitions](ALERTS_API.md).

## Step 10.1 nearby verified shop discovery

`retailershops.location` is nullable GeoJSON `{ type: "Point", coordinates: [longitude, latitude] }`. Model and request validation constrain finite longitude to [-180, 180] and latitude to [-90, 90]. An additive `location_2dsphere` index supports `$geoNear`; a supporting index covers public visibility and service categories. Shops without saved coordinates are not discoverable. No migration guesses coordinates from postal addresses.

The discovery aggregation requires public visibility, VERIFIED retailer profile and verification records, and an ACTIVE, onboarded, phone-verified sole RETAILER account. It returns an allowlisted public business projection only. Private verification documents and personal contact/owner fields are excluded. The owner API may show a retailer their own exact location. Changing it hides the listing until explicit republication. Public results never contain coordinates. See [nearby shop API and privacy behavior](SHOP_DISCOVERY_API.md).
### Step 10.3 shop detail publication

No new collections or indexes. The farmer-authorized detail aggregation checks the existing shop, profile, verification and account records. Published shop coordinates and opening hours are allowlisted for maps/directions. Public visibility opt-in controls exposure; hidden or ineligible shops cannot be retrieved by ID. Exact farmer origin is neither required nor stored by detail reads.

## Krishi Saathi foundation - Step 11.1

saathiconversations: immutable owner User reference, language, consent version, created/updated timestamps, version, fixed expiry, generation lease/fence and bounded turn array. Each turn contains request UUID, encrypted redacted input/reply, provider/model/prompt version, provider-reported input/output tokens (nullable) and timestamp. AES-256-GCM authenticates owner plus canonical conversation ID. No unencrypted conversation text is stored. Indexes: owner+createdAt; expiresAt TTL. Expiry is also checked on reads/writes. Deletion physically removes the conversation and prevents late reply writes.

saathioperations: owner, conversation reference, immutable request UUID and keyed input fingerprint, PROCESSING/SUCCEEDED/FAILED, provider/model/prompt version, nullable token counts, stable error code, timestamps and retention expiry. Unique owner+requestId prevents duplicate generation across processes. The fingerprint does not store raw input; API responses do not expose it. expiresAt has a TTL index. Operation metadata contains no prompt or response text and expires separately after content deletion. An interrupted PROCESSING operation remains indeterminate and is not automatically retried.

Startup creates these indexes additively. No existing indexes are dropped. Successful turn append and usage completion share a replica-set transaction with a live User eligibility write. External model calls occur outside transactions. Conversation leases, version checks and fencing prevent concurrent or stale appends, including after timeout/deletion. Persistent hourly request counters reuse the existing auth counter store. Records share the existing managed Mongoose connection. See SAATHI_API.md for privacy, unknown-usage accounting and key migration limitations.

## Agricultural knowledge - Step 11.2

knowledgesources stores exact approved host, publisher/authority, permission basis/evidence/reference, explicit rights and AI-use attestations, privileged reviewer/time, review expiry, active state and review version. Host is unique. Knowledge content is intended only for permission-reviewed public material; personal farm/user records are not indexed. Rights metadata is admin-only and is never included in farmer citations or external embedding payloads.

knowledgeheads uses a canonical source+URL hash as its string primary key, with active-version reference, sequence and indexing lease/fence. knowledgedocuments retains immutable publication/version metadata, original file hash, normalized content hash, extraction/index policy version, MIME, metadata fingerprint, source review version, language/crop/state/topic tags, original publication date or null, safety, review deadline, status, chunk count and known embedding tokens. Unique canonicalKey+revision protects versions; a partial unique sourceId+fingerprint index applies to PUBLISHED documents. Successful publication atomically switches the head and supersedes the previous version. Source review renewal invalidates old sourceVersion snapshots until reindexing.

knowledgechunks stores document/source references, ordinal, normalized page/text offsets, text, vector and embedding-space identifier plus metadata filters. documentId+ordinal is unique; space+safety+language supports exact retrieval. Atlas search requires the separately configured additive vector index on embedding with cosine similarity and filter paths documented in RAG.md. Models/providers/dimensions never share a vector namespace. Old versions and incomplete/failed chunks remain internal until governed cleanup; active-head/source/expiry checks exclude them from all retrieval. Corpus history has no automatic TTL: publisher permissions must cover retained storage, or operators must coordinate physical corpus/history/backup erasure.

Saathi responses can additionally contain server-resolved citations and retrieval embedding-token metadata inside encrypted conversation output. Raw user queries are not stored by standalone retrieval. Citation validity is checked before replay, history disclosure and response commit; a transaction guards source/head state against concurrent withdrawal. No vector, private permission reference or administrator identity is exposed to farmers. See RAG.md.

## Farm-aware Saathi snapshots - Step 11.3

No new collection or index is required. The existing encrypted Saathi turn output may now contain versioned context consent, minimized recorded values, owner-scoped record references, selected/observation/expiry timestamps, knowledge status and uncertainty. Raw notes, images, identity fields and GPS are excluded. Private facts are never added to KnowledgeDocument/KnowledgeChunk or embedded into the shared corpus. Context preview is unpersisted; conversation retention/deletion and governed backups remain authoritative for stored snapshots. Business records are read only. History/replay revalidation hides changed or expired output without claiming physical erasure of the retained ciphertext; see FARM_AWARE_SAATHI.md.
# Grouped crop-health assessments — Step 12.2

Step 12.4 adds optional `reportedSymptoms` to the existing encrypted CropHealthImage crop-details object. It accepts at most six unique coded farmer reports, excluding NO_CLEAR_SYMPTOMS and arbitrary free text. These reports are owned private metadata, distinct from image-model findings, and are not sent to provider prompts. No collection/index, plaintext report field or public projection is added; image expiry/deletion applies to the encrypted reports as well. See CROP_HEALTH_INTERFACE.md.

`CropHealthAssessment` is separate from private `CropHealthImage`. It references 1–3 source image IDs and their session-derived owner; it does not duplicate image bytes. Fields: immutable owner/request UUID/evidence HMAC/image IDs/language/consent versions/category scope/weather consent/time, PROCESSING/COMPLETED/FAILED state, private owner-bound authenticated result ciphertext (including context snapshot), lease/lease deadline, stable error code, nullable measured input/output tokens, timestamps and expiry bounded by the earliest image retention deadline.

Indexes: unique `{owner,requestId}`; partial unique `{owner,fingerprint}` for PROCESSING state only; `{owner,createdAt:-1,_id:-1}` for bounded history; TTL `{expiresAt:1}`. Startup creates these additively, never dropping collections/indexes. Logical expiry and source eligibility are enforced independently of TTL timing. Replica-set owner transactions serialize requests, account eligibility and deletes. Source photo deletion cascades grouped assessments, fences in-flight completion and retains no derived findings. Assessment-only deletion leaves original photos. History metadata omits results and internal database/security fields; detail decrypts only owned records and hides changed/expired snapshots. Retention/backup governance and provider erasure remain operator responsibilities. See CROP_SYMPTOM_IDENTIFICATION.md and CROP_HEALTH_API.md.
