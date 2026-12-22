# Crop health image, assessment and guidance API - Steps 12.1–12.3

Step 12.4 adds the [bilingual farmer interface](CROP_HEALTH_INTERFACE.md) and one optional encrypted upload-details field: `cropDetails.reportedSymptoms`, at most six unique farmer-reported codes from YELLOWING, BROWNING, SPOTS, HOLES, WILTING, DISCOLORATION. These reports are distinct from AI observations and are not added to provider prompts. Arbitrary notes/diagnoses and NO_CLEAR_SYMPTOMS remain unsupported. All endpoint contracts, authorization and live-analysis restrictions below remain intact.

## Step 12.3 plant-health guidance

Added `POST /api/v1/crop-health/assessments/:id/guidance` with strict `{language,processingConsent:true,consentVersion:"crop-health-guidance-1",useFarmContext:boolean}` (1KiB). Existing farmer/ownership/regular-cookie/Origin/CSRF/no-store controls apply. The language must match the assessment; explicit context reuse requires its current consented snapshot. Returns five localized sections of exact permission-reviewed GENERAL source excerpts with resolved citations, uncertainty, conflict/freshness metadata, missing-knowledge states and expert guidance. It never returns a diagnosis or treatment. New unsafe output code: `CROP_HEALTH_UNSAFE_GUIDANCE` (502). Live generation stays disabled; capabilities add guidance availability and consent version. No guidance is persisted or automatically retried. See [complete guidance contract and restrictions](PLANT_HEALTH_GUIDANCE.md).

## Step 12.2 grouped assessments

These routes share every authentication, ownership, readiness, no-store and CSRF restriction below. Unvalidated live analysis remains disabled. See [symptom identification](CROP_SYMPTOM_IDENTIFICATION.md) for safety, consent, persistence and release gates.

| Method | Path under `/api/v1/crop-health` | Response |
| --- | --- | --- |
| POST | `/assessments` | 200 structured finding or matching completed replay; 503 for disabled supported-crop analysis |
| GET | `/assessments?page=1` | Owner-only metadata history, 20 per page, newest first |
| GET | `/assessments/:id` | Metadata and eligible findings; stale evidence yields `result:null`, `needsReassessment:true` |
| POST | `/assessments/:id/delete` | Repeatable 204, removes derived assessment only |

Example request (IDs must be replaced with actual owned images):

```json
{
  "requestId": "4deee840-e5cd-4a13-929e-3fbd32f68050",
  "imageIds": ["012345678901234567890123", "012345678901234567890124"],
  "language": "hi",
  "storageConsent": true,
  "processingConsent": true,
  "consentVersion": "crop-health-privacy-1",
  "context": {
    "consent": true,
    "consentVersion": "crop-health-context-1",
    "categories": ["CROPS", "SOIL", "IRRIGATION", "WEATHER"],
    "weatherConsent": true
  }
}
```

UUIDv4, language and 1–3 distinct image IDs are required. Body max 4KiB; unknown fields are rejected. `context` is optional, not implicitly inherited. Its categories must be 1–4 unique members of the shown list; WEATHER requires explicit weather permission. Optional context `farmId`, `parcelId` select owned active records and must match linked images (parcel requires farm). Unscoped parcel categories remain missing. No free prompt, roles, model choice, confidence or diagnoses may be supplied.

The response includes `id,imageIds,requestId,language,state,errorCode,createdAt,expiresAt,consentAt,contextConsent,usage,result,evidenceAvailable,needsReassessment,replayed`; a newly completed response also identifies `promptVersion`. `usage` is measured input/output tokens or null. Result fields include `findingState,findingLabel,verification,uncertainty,confidenceScore,images,possibleCauses,followUpQuestions,context,limitations,disclaimer`. Images have index, quality and bilingual observed symptoms; causes have category, tentative text, image indexes and validated context fact references. Context includes dated original units, source citations, explicit gaps and expiry. `HIGH` uncertainty and null numeric confidence are mandatory. The three finding states do not establish disease or its absence. Unsupported crops return local insufficient-evidence/NOT_ASSESSED, without model inspection.

Capabilities now also expose `assessmentAvailable:false` in deployed/unvalidated configurations, `maxImagesPerAssessment:3`, `supportedAssessmentCrops:["wheat","rice","tomato"]`, `contextConsentVersion` and allowed `contextCategories`. This catalog is experimental, not a validated diagnostic capability.

Stable errors extend the existing table: `CROP_HEALTH_EVIDENCE_CONFLICT` (409 incompatible/duplicate evidence or scope), `CROP_HEALTH_EVIDENCE_CHANGED` (409 changed/revoked evidence), `CROP_HEALTH_CONFLICT` (409 UUID reuse/incomplete/failed replay), `CROP_HEALTH_BUSY` (429 in-flight dedup/concurrency with Retry-After), `CROP_HEALTH_UNSAFE_RESPONSE` (502), `CROP_HEALTH_PROVIDER_UNAVAILABLE` (503), `CROP_HEALTH_TIMEOUT` (504). Existing 400 validation/consent, 401/403 authentication/CSRF/RBAC, 404 private lookup, 429 quota, 409 storage-cap and 503 database/storage errors remain. Foreign deletion returns 204 without deleting another account's data.

Deleting any source image also deletes derived grouped assessments transactionally. Completed requests replay only while their source evidence and context remain eligible. Historical metadata never exposes encrypted payloads; stale findings are hidden, not silently regenerated. Frontend callers must ask for fresh consent and use a new request UUID after failure or evidence change. Do not automatically retry inference after ambiguous network delivery; query the original request through owned history first.

Backend foundation only. All endpoints use existing HttpOnly-cookie authentication, completed onboarding and `crop-health:use:self`: ACTIVE, phone-verified, onboarded sole FARMER accounts with regular sessions. Retailers, privileged/mixed roles and limited onboarding sessions are excluded. The owner comes from the session, never the body.

Base: `/api/v1/crop-health`. Responses use `Cache-Control: no-store`. Writes require the exact trusted `Origin`, `X-Krishiora-CSRF: 1` and JSON content type. Existing credentialed CORS applies. Multipart, compressed JSON and unknown fields are unsupported. Database readiness/authentication happen before image-body parsing.

| Method | Path | Purpose / response |
| --- | --- | --- |
| GET | `/capabilities` | Protected availability, consent and limits; 200 even when storage is disabled |
| POST | `/images` | Validate, normalize and encrypt; 201 new, 200 matching upload replay |
| GET | `/images?page=1` | Owner history; `items,total,page,pageSize` (20), newest first |
| GET | `/images/:id` | Private crop details, metadata, result and attempt history |
| GET | `/images/:id/image` | Private normalized JPEG bytes, no public URL/cache |
| POST | `/images/:id/analyze` | Explicit consented attempt; 200 result/replay, 503 disabled/unvalidated analysis |
| POST | `/images/:id/delete` | Delete image/details/result/history together; repeatable 204 |

IDs must be ObjectId strings. Page is a positive decimal integer, at most four digits; unknown query fields are rejected. Foreign, nonexistent and expired reads/analysis return the same 404. A foreign delete returns 204 without deleting the actual owner's data. Logical expiry does not depend on TTL cleanup.

## Upload contract

```json
{
  "requestId": "15423722-4640-432a-9886-e361773167e6",
  "image": "data:image/jpeg;base64,<actual canonical base64 bytes>",
  "language": "hi",
  "cropDetails": {
    "cropName": "गेहूँ",
    "variety": "HD 2967",
    "growthStage": "VEGETATIVE",
    "observedSince": "2026-12-01"
  },
  "storageConsent": true,
  "consentVersion": "crop-health-privacy-1"
}
```

Illustrative values are not a variety recommendation or diagnosis. Supply actual farmer-reported data; keep unavailable optional information absent. UUIDv4 and `hi`/`en` are required. The record language is fixed. Crop name is required, variety optional; each is at most 60 characters with constrained letters/marks/numbers/basic punctuation and existing privacy/injection screening. No notes, GPS, identity documents, client roles/status or arbitrary prompts are accepted.

Optional growth stage: `SEEDLING`, `VEGETATIVE`, `FLOWERING`, `FRUITING`, `MATURING`, `UNKNOWN`. Optional observed date: real ISO calendar date, not later than today's India date. These values are not independently verified agronomic facts.

Optional `farmId`, `parcelId`, `cropCycleId` go inside cropDetails. A parcel requires its farm; a cycle requires its parcel/farm. IDs must belong to the caller, match each other and remain active/non-archived as applicable. References are rechecked before analysis and inside its successful transaction. No linked farm records are changed.

JPEG/PNG canonical base64 data URIs only; URLs, paths, filenames, SVG/GIF/other declared formats are rejected. Original bytes max **2MiB**, body max **3MiB**, source max **12 million pixels**, minimum **64px per dimension**. Magic bytes, file ending and decoder format are checked; decoder-reported multiple pages are rejected. Sharp rotates, resizes inside **1600×1600** without enlargement, flattens transparency and writes a single JPEG capped at 2MiB without EXIF/GPS metadata, ICC or XMP. Originals are not retained. This is not malware certification or personal-data redaction inside pixels.

Response allowlist: `id,language,cropDetails,width,height,bytes,contentType,status,consentVersion,consentAt,expiresAt,createdAt,analysis,analysisHistory`, with `replayed` for upload/analysis. No owner ID, ciphertext, key, fingerprint, lease, raw model response or internal database version is returned. A matching owner/upload UUID replays; changed normalized image/details or an expired-but-not-yet-deleted record conflicts. Deduplication is scoped to the owner and retained record, not permanent after deletion/TTL cleanup.

## Analysis contract and safety

```json
{
  "requestId": "1d15c8df-78d4-40c0-8fba-7a07c0014fae",
  "processingConsent": true,
  "consentVersion": "crop-health-privacy-1"
}
```

Each attempt/retry requires explicit processing consent. A future client must disclose private storage/retention and external image-processing/privacy policies before consent. EXIF stripping does not remove a person, sign or sensitive information in the image itself. Do not upload unnecessary personal information. Upload/storage consent does not imply provider-processing consent.

**External analysis cannot run in Step 12.1**, even with configured credentials. Capabilities report `liveAnalysisValidated:false`; setting `CROP_HEALTH_LIVE_ANALYSIS_ENABLED=true` fails startup. Only an injected non-production test provider can exercise analysis. No environment-selectable mock or public test bypass exists.

Output is a closed schema: language, image-quality code, symptom codes and at least one limitation. Unknown fields, diagnoses, disease/treatment/product/dosage text, numeric confidence, URLs, OCR text and tool instructions are rejected. Contradictory or unsupported codes fail closed with 502 and no saved result.

| Field | Allowed codes |
| --- | --- |
| imageQuality | `ASSESSABLE`, `BLURRY`, `DARK`, `TOO_DISTANT`, `NON_CROP`, `UNASSESSABLE` |
| visibleSymptoms | `YELLOWING`, `BROWNING`, `SPOTS`, `HOLES`, `WILTING`, `DISCOLORATION`, `NO_CLEAR_SYMPTOMS` |
| limitations | `LIGHTING`, `PARTIAL_VIEW`, `SIMILAR_APPEARANCE`, `INSUFFICIENT_CONTEXT` |

Non-assessable images cannot receive symptom guesses; no-clear-symptoms cannot be mixed with another symptom and does not establish health. Server-rendered Hindi/English results contain `status:VISUAL_OBSERVATIONS` or `IMAGE_NOT_ASSESSABLE`, `verification:UNVALIDATED_VISUAL_OBSERVATIONS`, `uncertainty:HIGH`, localized labels/observations/limitations, `IMAGE_ONLY_NOT_A_DIAGNOSIS`, versioned prompt and an expert-consultation/no-treatment disclaimer. This is not expert-approved perception or diagnosis. Results are encrypted.

## History and recovery

State: UPLOADED → PROCESSING → COMPLETED or FAILED. Maximum three explicit attempts per image. Attempt history contains the owner's request ID, state, consent/completion times, stable error code and reported usage; unknown token usage stays null. It never stores raw upstream text or secrets.

A transaction acquires a database lease; concurrent requests cannot consume the current attempt twice. A completed matching UUID replays without another model call. Failed/unfinished UUIDs cannot start another generation; explicit new consent and UUID are required. Expired leases allow new attempts, marking the interrupted operation failed. Completed images cannot be overwritten with another analysis UUID; create a new image record instead. There are no automatic provider retries.

Session, record expiry/lease and optional references are checked before dispatch/commit. Successful result and account eligibility commit in a replica-set transaction. Deletion, suspension and revocation fence late writes. Already-sent provider work cannot be recalled; pre-dispatch checks leave a small check-to-dispatch race and are not atomic external cancellation.

Persistent per-owner defaults: 5 uploads/hour, 5 new analysis attempts/hour, 120 API accesses/hour, max 20 unexpired stored images. Counters use existing MongoDB atomic hourly windows across instances. Account-serialized transactions enforce storage caps under concurrency. Upload/decode and generation each admit two requests per process by default. Windows can allow boundary bursts; these controls are not a global cost budget or network WAF. Stable retries/known token counts do not establish billing after interrupted provider calls.

## Stable errors

400: `CROP_HEALTH_INVALID_IMAGE`, `CROP_HEALTH_CONSENT_REQUIRED`, existing validation/JSON errors. 401/403: existing session/account/RBAC/CSRF errors. 404: `CROP_HEALTH_NOT_FOUND`, `CROP_HEALTH_REFERENCE_NOT_FOUND`. 409: `CROP_HEALTH_CONFLICT`, `CROP_HEALTH_STORAGE_LIMIT`. 413: `PAYLOAD_TOO_LARGE`. 415: `UNSUPPORTED_MEDIA_TYPE`. 429: `CROP_HEALTH_BUSY`, `CROP_HEALTH_ATTEMPTS_EXCEEDED`, `RATE_LIMIT_EXCEEDED`, with retry information where available. 502: `CROP_HEALTH_UNSAFE_RESPONSE`. 503: `CROP_HEALTH_UNAVAILABLE`, `CROP_HEALTH_STORAGE_UNAVAILABLE`, `CROP_HEALTH_ANALYSIS_UNAVAILABLE`, `CROP_HEALTH_PROVIDER_UNAVAILABLE` and existing database errors. 504: `CROP_HEALTH_TIMEOUT`. Codes are locale-independent; raw image data, stack traces, credentials and driver/provider messages are not returned.

See [configuration, implementation and testing](CROP_HEALTH.md).
