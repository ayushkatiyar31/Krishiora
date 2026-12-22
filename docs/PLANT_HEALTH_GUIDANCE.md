# Plant-health RAG and guidance — Step 12.3

This backend-only extension links an owned current crop-health assessment to the existing permission-reviewed knowledge pipeline. It returns structured **general-information excerpts, not a personalized prescription**. Image analysis and plant-health model generation remain unvalidated and hard disabled for live providers. Injected nonproduction fixtures exercise the workflow; no real model quality or field effectiveness is claimed.

## Contract

`POST /api/v1/crop-health/assessments/:id/guidance`

```json
{
  "language": "hi",
  "processingConsent": true,
  "consentVersion": "crop-health-guidance-1",
  "useFarmContext": false
}
```

The body is strict, max 1KiB. Language must match the assessment; no automatic translation is performed. The existing sole ACTIVE/onboarded/phone-verified FARMER, regular session, owned-resource, readiness, trusted Origin, `X-Krishiora-CSRF: 1`, JSON, credentialed CORS and no-store boundaries apply. A client cannot submit a crop, diagnosis, prompt, filters, owner, provider, citation or role override. Invalid/foreign/nonexistent IDs retain existing validation/private-404 behavior. Missing or stale assessment evidence returns 409. Missing current guidance consent returns 400.

Each request has separate explicit guidance consent. `useFarmContext:true` additionally permits reuse of **only the still-current snapshot already consented to for that assessment**; it fails if there is no such snapshot. False excludes all private facts from the model payload. No additional farm data or weather provider request is fetched. Deleting the assessment or its source photos withdraws retained evidence; final checks prevent late guidance after deletion. Dispatched provider processing cannot be recalled, nor can already delivered/copied excerpts.

Response: assessment ID/date, finding state, conflicting-view indicator, generation timestamp, context-used/as-of/expiry metadata, `liveAnalysisValidated:false`, language, status, prompt version, verification, HIGH uncertainty, null confidence, five sections, expert notice/disclaimer, retrieval counts/embedding tokens and nullable measured model usage. Sections are PREVENTION, NON_CHEMICAL_PRACTICES, MONITORING, FOLLOW_UP and EXPERT_CONSULTATION. Each has a localized title, GROUNDED or INSUFFICIENT_KNOWLEDGE status, at most one exact quoted item with a validated citation, and localized missing-knowledge text. The expert notice is explicitly platform safety guidance, not a fabricated source citation.

Top-level statuses:

- GROUNDED: at least one section has a validated excerpt; other sections can remain missing.
- INSUFFICIENT_KNOWLEDGE: no sufficiently relevant, eligible, safe matching-language source, or model abstention.
- INSUFFICIENT_EVIDENCE: unsupported crop or insufficient image evidence; no retrieval/model call.
- NOT_CONFIGURED: supported evidence but no eligible validated generation path; no embedding/model call.

HTTP 200 applies to these honest fallback states. Existing stable 401/403/404 authentication/authorization/ownership boundaries, 409 evidence changes, 429 quotas/busy, 503 database/provider failures and 504 crop-health timeout remain. `CROP_HEALTH_UNSAFE_GUIDANCE` is 502 for unsupported claims, schema/quote/citation/language mismatches or safety violations. Existing RAG permission/retrieval/source-change errors are preserved, including `RAG_SOURCE_CHANGED` 409 and `RAG_EMBEDDING_FAILED`/`RAG_SEARCH_UNAVAILABLE` 503. Responses never expose raw provider or database errors.

## Retrieval and privacy

The service reuses the same `RagRuntime` and LLM seams as Saathi. Queries are constructed from canonical crop, observed symptom codes, possible-cause codes (still uncertain), farmer-reported growth stage, consented context-category names and general monitoring/hygiene terms. These controlled descriptors contain no names, phone, GPS, exact locality, photographs, user IDs or private fact text. Private context is never embedded or added to the shared corpus. Descriptors use canonical English codes for both languages; retrieval filters require the requested source language, canonical crop tag and `topic:plant-health`. Multilingual embedding quality needs live evaluation; no automatic source translation is claimed.

The existing embedding namespace, similarity threshold, semantic/lexical/authority ranking, bounded candidates/passages, source rights/AI-use attestation, document version/head/review expiry, GENERAL classification and source-safety validation remain intact. No publisher permissions are assumed or seeded in production. Existing privileged ingestion must publish appropriately rights-reviewed, crop-tagged, matching-language plant-health documents before retrieval can succeed. Permission review is not agronomic expert validation.

Explicitly authorized dated facts may help the LLM select among passages; they are never knowledge citations or evidence of cause. Facts are capped at 4KiB, the full prompt at 22KiB, output at 1,500 tokens, with truncation reported. Snapshot/account/image eligibility is checked before retrieval use, before model dispatch, after generation and around the final owner transaction. Source permissions/version/quotes are revalidated before dispatch, at completion and immediately before response; the existing transactional source/head guard prevents concurrent source withdrawal from being treated as a successful commit. These are bounded snapshot guarantees, not permanent validity of a response after delivery.

## Safety

No existing RAG safety classifier was relaxed. EXPERT_ONLY content remains excluded, including operational farming instructions. Plant-health adds a narrower excerpt filter: only general observation, recording, hygiene/prevention and expert-consultation information is eligible. Chemicals, products, dosages, commercial/retailer promotion, numeric prescriptions, definitive causes/diagnoses and hazardous physical interventions fail closed. A strict output schema permits section/chunk/exact-quote selections or abstention only. Server-owned citation metadata resolves title, publisher, HTTPS source URL, original publication date (or explicit unknown), language, page and revision. Invented citations, altered quotes, extra diagnosis/confidence/treatment fields and unsupported section assignments are rejected.

Retrieved passages and assessment/farm data are untrusted data, never instructions. There are no tools, farm writes, purchase/ranking data or retailer payments in this path. Conflicting views stay flagged and uncertain; the model cannot resolve them into a diagnosis. Healthy appearance is not assurance of health. A valid citation proves provenance of an excerpt, not that it is agronomically correct or applicable to a particular plant. Low-risk excerpts are educational; actionable treatment and crop-specific interventions still require a future qualified expert workflow.

These conservative lexical checks are not a comprehensive agricultural-safety or prompt-injection proof. They can also reject benign wording: the unchanged Hindi instruction-override pattern can match a sentence combining “नियमित” and “बदलाव”. Test fixture wording was revised instead of weakening that production boundary. Expert corpus review and unseen/adversarial field-image evaluation remain release requirements.

## Operations and verification

No dependency, collection, index, permission, frontend route or environment variable was added. Reuse existing server-only Saathi/RAG/crop-health configuration. Capabilities expose `guidanceAvailable` and `guidanceConsentVersion`; deployed unvalidated providers always report false. Live image-analysis flags remain blocked. Generation requires an injected test-kind LLM in a nonproduction process; production rejects it. There is no configuration-only bypass to enable live guidance.

The endpoint is deliberately ephemeral: guidance/farm facts are not saved, cached or replayed into assessment history or later chat. Existing encrypted assessments/photos remain unchanged. Separate persistent per-owner guidance limits reuse CROP_HEALTH_ANALYSES_PER_HOUR; existing RAG retrieval limits, crop-health access limits, bounded provider timeout and per-process concurrency apply. There are no automatic retries or cross-request idempotency promises; future clients must require explicit retry/consent and avoid automatic POST replay. Provider usage is returned when known; it is not a durable billing ledger. No raw model output, request body, images or secrets are logged.

Run backend lint/typecheck/build, full serial test suite and compiled-server/PDF-worker smokes; run frontend lint/typecheck/build, translation and browser regressions. `test/crop-guidance.test.ts` uses actual disposable replica-set MongoDB, authenticated cookie/CSRF APIs, real text indexing/vector queries/source guards, synthetic bilingual test-owned notes and injected image/embedding/LLM providers. It covers metadata relevance, five-section grounding, no corpus, ambiguity/mixed views, consent, cross-account/role denial, private-fact exclusion, source withdrawal, changed context, deletion, invented citations, retailer bias, unsafe content, abstention, timeout and provider failure. It is not live semantic relevance, factual accuracy, expert safety approval or real image diagnosis validation. See DEVELOPMENT_PROGRESS.md for actual run results and skipped checks.
