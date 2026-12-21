# Farm-aware Saathi — Step 11.3

## Scope and boundaries

Step 11.5 evaluation: [protocol](SAATHI_EVALUATION.md), [actual results](SAATHI_EVALUATION_RESULTS.md). Known valid ISO calendar dates in schema date fields now remain visible alongside the dated snapshots; the phone-number redactor previously removed these values. Free-form privacy screening is unchanged. Conversation consent and generation lease are rechecked immediately before processing and before RAG model dispatch, in addition to the existing private-record/session checks and transaction completion guard. Deletion during retrieval blocks the later model call; already-dispatched provider processing cannot be recalled.

Personalization is a read-only, question-scoped extension of the existing authenticated Saathi service. It combines dated, server-rendered farm facts with the existing permission-reviewed RAG excerpts. It does not diagnose, recommend treatments, predict yields/prices, schedule irrigation or modify farm records. RAG remains optional and disabled by default; real provider credentials, content licences and expert safety evaluation are still deployment gates.

`modules/saathi/context` contains strict consent validation, bilingual intent/category selection, bounded database projections, snapshot checks and localized fact rendering. It reuses the existing models and weather/cache/circuit-breaker integration. No new dependency, database collection or business permission is introduced. Existing `saathi:use:self`, sole ACTIVE/onboarded/phone-verified FARMER and regular-session requirements apply.

## Consent and API contract

`GET /api/v1/saathi/capabilities` advertises `FARM_CONTEXT`, `personalization.available`, category names, the token budget and consent version. Existing `available` still describes model availability; local record snapshots can operate with a storage key even when no LLM is configured.

`POST /api/v1/saathi/context/preview` accepts:

```json
{
  "message": "Show my soil records",
  "language": "en",
  "personalization": {
    "consent": true,
    "consentVersion": "saathi-farm-context-1",
    "categories": ["SOIL"],
    "farmId": "<owned-farm-id>",
    "parcelId": "<optional-owned-parcel-id>",
    "weatherConsent": false
  }
}
```

Omit optional ID fields instead of using placeholders or null. The response is the selected context, not an LLM answer. It is not persisted. Requests require existing cookies, trusted Origin and `X-Krishiora-CSRF: 1`; the router uses `Cache-Control: no-store`, the existing 8kb JSON body limit and persistent 120/hour Saathi access quota. Preview additionally permits 30/hour/owner. It has an overall configured Saathi timeout and bounded individual database reads.

For generation, use existing `POST /api/v1/saathi/conversations/:id/messages` with a UUID requestId, message, language, `topic: "FARM_CONTEXT"`, `providerConsent:true` and the same `personalization` object. Conversations still require separate `storageConsent:true` at creation. Optional RAG `filters` retain strict language/crop/state/topic/publication-date validation. Existing generation quotas, lease/idempotency, retention, encrypted storage and provider usage accounting remain. RAG retrieval uses its shared 30/hour/owner quota.

Categories are `PROFILE`, `FARMS`, `CROPS`, `SOIL`, `IRRIGATION`, `ACTIVITIES`, `WEATHER`, `MANDI`, `ALERTS`. A category consent is an upper bound, not an instruction to dump every record: deterministic English/Hindi keyword selection chooses relevant domains; explicit summary/overview questions can use the consented set. Unknown intents return a clarification-style knowledge gap. This is a conservative lexical selector, not a claim of general language understanding.

Consent authorizes reading the selected domains, sending the minimized fact text to the configured LLM to select relevant public excerpts, and storing the returned dated snapshot in encrypted conversation history. Only the redacted question goes to the embedding provider. No private farm records are indexed, embedded or added to the shared knowledge corpus. `weatherConsent:true` separately authorizes the existing weather provider to process the selected farm's saved coordinates or registered locality for the requested weather data. It is needed even if a weather value might already be cached. Consent is per request, never inherited from previous messages. Clients must explain these purposes before obtaining consent; a boolean must not replace informed consent. The accepted version/categories/weather consent and selection time are included in the encrypted snapshot. Existing conversation deletion removes the stored conversation; operator/provider retention and backup policies still apply.

## Scope, selection and freshness

Soil test dates are India calendar dates: nominal day-start is interpreted at +05:30 and normalized to UTC for freshness comparisons. This avoids classifying today's test as a future observation during the UTC/India date boundary. It is not an exact laboratory sampling time. Invalid dates and genuinely future/stale records remain excluded under the existing age rules; see the fixed boundary regression added in Step 12.1.

An explicit farm must be owned and ACTIVE; an explicit parcel must belong to it and be ACTIVE. Absent a farm ID, a unique active farm can be selected; multiple active farms require a selection, never an arbitrary first farm. Caller-supplied owner IDs and unrecognized fields are rejected. Profile reads use the authenticated owner; parcel records traverse authorized farm/parcel relationships. Crop and activity reads additionally filter owner and farm. Related crop cycles must belong to the activity's parcel. Archived and cancelled records are omitted.

| Domain | Included facts and conservative eligibility |
| --- | --- |
| Profile | Preferred language, enumerated agricultural activities and optional approximate area/unit; updated within 90 days. No identity or locality text enters model context. |
| Farms/parcels | Ownership type and up to three recorded parcel areas with original units; records updated within 90 days. No inferred regional conversion or combined incompatible units. |
| Crops | Up to three current/recent planned, sown, growing or harvested records; bilingual master name, season, status, recorded area/unit and dates; actual yield only with its unit on a harvested record. Updated within 180 days. No predicted harvest/yield is added. |
| Soil | Up to three dated soil tests within 180 days, pH and available nutrient measurements with their original units. Farmer/LAB source remains explicit; uploaded lab claims are not independently verified. Undated/older tests are suppressed; historical tests are not asserted as current soil condition. |
| Irrigation | Up to three profiles updated within 90 days. Recognized method/source/availability/frequency labels only; arbitrary prose, instructions and notes are omitted. Frequency is a recorded fact, not a suggested schedule. |
| Activities | Up to three planned/completed tasks scheduled from 30 days ago through the next 14 days; updated within 90 days. Overdue is derived using India dates. No notes/photos. |
| Weather | Existing provider/cache/circuit-breaker path; fetched within 10 minutes and still fresh, no stale fallback. Current observation must be within an hour. At most two near-term daily forecast rows accompany the current observation; no locally invented forecast. Source, observation/fetch time, expiry, location accuracy and forecast uncertainty are supplied. GPS/locality labels never enter LLM context. |
| Mandi | Existing ingested public prices matching registered crops and the selected farm's state/district; reported today/yesterday and ingested within 24 hours. Commodity/variety/mandi/unit/date are preserved, without predictions, implied offers or comparisons between incompatible records. No live ingestion is triggered by Saathi. |
| Alerts | Up to three owned farm notices, unexpired and observed within 24 hours; category/severity/rule only. Arbitrary alert payloads are excluded. These are platform notices, not official warnings; underlying source conditions may change. No alert regeneration is triggered. |

Profile major-crop free text is not used as an automatic commodity mapping. Mandi relevance uses existing bilingual CropMaster names from authorized crop cycles; unrecognized commodity aliases result in missing information rather than guessed matching. Crop dependencies used only for mandi relevance are also revision-checked.

Queries have explicit projections, indexed owner/parent filters, 2-second database execution bounds and row limits. Selection considers at most 20 active parcels and 12 crop records, with up to 24 facts. Limits can produce incomplete summaries; `truncated` and `SELECTION_MAY_BE_INCOMPLETE` remain explicit. No total-farm completeness claim is made.

Context responses contain scope, selectedAt/expiresAt, accepted consent, references, facts, gaps, truncation, tokenLimit/tokenUpperBound and uncertainty codes. Every fact has a local F-number, structured values, localized text, source, owner-accessible record citation, observation/asOf time, expiry and uncertainty. Missing/null values are omitted, never zero-filled. Gaps distinguish missing, stale, unavailable, missing weather consent, ambiguous farm selection and irrelevant intent. Unknown values cannot become assertions.

`SAATHI_CONTEXT_MAX_TOKENS` defaults to 2000 (256–4000). Fact text is admitted using UTF-8 byte length as a deliberately conservative token estimate for the configured byte-based model family; it is not a model-specific tokenizer or billing count. Facts and public RAG passages share the existing 22kb prompt envelope. Actual input/output tokens remain provider-reported. The overall snapshot expires within five minutes, sooner when a selected source expires.

## Generation, grounding and privacy

The LLM receives only localized F-numbered fact text, category labels, the redacted question and bounded permitted RAG passages. Farmer/full/farm/parcel names, phone numbers, account IDs, GPS, exact locality, notes, descriptions, attachments and permission documents are not attached. Unstructured irrigation text is excluded; public labels pass restrictive validation and safety screening. User-entered questions retain the existing best-effort redaction; this does not guarantee removal of every name or sensitive phrase a user types.

Farm facts help the model select relevant exact quotations. The model cannot generate farm values, invent citations, translate unsupported text, assert a causal connection between records and sources, invoke tools or write records. Source excerpt validation remains unchanged. The server renders the recorded facts independently and labels replies `PERSONALIZED_RECORDS` / `RECORD_SNAPSHOT`; this is not expert validation. Public citations remain in `citations`; private source/freshness citations are in `context.facts`. If matching knowledge is absent, the safe knowledge-gap message accompanies any available records. Provider failures are genuine errors, not fabricated partial model successes. With no RAG configured, local snapshots work and state the lack of supported knowledge.

Record owner/parent eligibility, revisions and snapshot expiry are rechecked before completion, inside the completion callback, after storage, on replay and on history reads. Changed/expired snapshots fail replay with `SAATHI_CONTEXT_CHANGED`; history hides the entire affected personalized reply. No fact from a prior personalized turn is forwarded to ordinary prompts, and each new personalized turn selects fresh context. Reads do not lock or mutate farm records: snapshots are as-of selections, not globally serializable current-state guarantees. A concurrent change may cause a safe error after a reply was encrypted; a subsequent read/replay also rechecks it. The encrypted retained original and backups still need existing governed retention/deletion. Context is never cached across owners.

Stable added errors: `SAATHI_CONTEXT_CONSENT_REQUIRED` (400), `SAATHI_CONTEXT_NOT_FOUND` (404; same for foreign/missing/archived selected resources), `SAATHI_CONTEXT_CHANGED` (409). Existing validation, auth, CSRF, rate, context size, timeout, provider and RAG errors remain. Gaps and uncertainty codes are independent of interface translations.

## Verification and remaining deployment work

`node --test test/saathi-context.test.ts` uses original synthetic fixtures, actual disposable replica-set MongoDB and real cookie sessions; weather, embeddings and LLM calls are controlled mocks. It tests bilingual relevance/consent, owner isolation, limits, source/unit preservation, stale/unknown data, weather consent/failure, combined Hindi/English RAG citations, unsupported output, provider failures, changed records, replay/history, ordinary-prompt privacy and suspension. Existing auth, farm, RAG and provider suites are regression gates. Final counts and initial failures are recorded in DEVELOPMENT_PROGRESS.md.

No live personalized LLM/weather/embedding quality, deployed provider privacy/retention, production retrieval recall, agricultural expert review or adversarial multilingual safety certification is claimed. Lexical relevance and safety screening can miss intent or malicious text; conservative projections, exact quotations and deterministic rendering reduce their consequences but do not establish agricultural correctness. Future Saathi UI, expert recommendations and automatic actions are outside Step 11.3.

The existing broad high-risk query screen is intentionally preserved: some harmless read-only wording containing risk terms (for example, "forecast") can still require an expert response. Safe weather/summary requests can display existing provider forecasts with uncertainty; the model does not produce new forecasts. Empty or unsupported values, limited row windows and unrecognized local terms can reduce context coverage.

Personalized replies additionally expose `knowledge.status` as GROUNDED, INSUFFICIENT_KNOWLEDGE, NOT_CONFIGURED or NOT_QUERIED, so a missing service or unattempted retrieval is never reported as an executed search with no matches. Current session and source-record snapshots are revalidated immediately before private facts are sent to the LLM, in addition to completion/replay/history checks.
