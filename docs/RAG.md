# Agricultural knowledge base and RAG — Step 11.2

## Scope

Step 12.5 [crop-health evaluation](CROP_HEALTH_EVALUATION.md) found and restricted additional hazardous-source vocabulary. Citation confirmation and transactional commit now re-run current safety on full stored passages and selected quotes, so older GENERAL tags cannot bypass an updated policy. This supplements existing rights/version/review checks; it is not expert validation or comprehensive lexical/visual safety certification.

Step 12.3 adds [plant-health guidance](PLANT_HEALTH_GUIDANCE.md) through owned crop-health assessments. It reuses the same rights-reviewed GENERAL-only retrieval, source validation and transaction guards, with strict crop/language/plant-health topic filters and a narrower safety policy. Structured excerpts cover observation, hygiene/prevention and expert consultation without relaxing EXPERT_ONLY exclusions. Private facts are optional and never embedded. Live plant-health generation remains disabled; no production corpus rights or expert approval is implied.

Step 11.5 adds the repeatable [bilingual evaluation protocol](SAATHI_EVALUATION.md) and [results](SAATHI_EVALUATION_RESULTS.md). General-source screening now rejects the tested imperative agricultural instructions through the shared safety policy, including at query-time revalidation of existing chunks. The existing before-model callback also checks conversation consent/lease eligibility. Gold fixture relevance/citation scores are distinct from live embedding quality, expert factual accuracy and real-world hallucination rates; those remain unverified.

The backend supports ingestion, text extraction, versioned chunk/vector storage, multilingual semantic retrieval, metadata filters, ranking, bounded context and citation-based Saathi replies. Indexing is available only to separately MFA-authenticated administrators. Queries require an ACTIVE, verified, onboarded sole FARMER with a regular session and `saathi:use:self`. No RAG UI, crawler, RAG framework, voice, OCR, image diagnosis or high-risk recommendation workflow is introduced.

The corpus starts empty. Tests use original synthetic fixtures, not copied ICAR publications. No licensed production corpus, external embedding/LLM credentials or production Atlas connection was supplied or used.

## Source rights and provenance

Authoritative origin is necessary but does not grant reuse permission. Official policies were reviewed on 21 December 2026:

| Source | Observation and ingestion consequence |
| --- | --- |
| [ICAR copyright policy](https://icar.org.in/copyright-policy) | Requires permission and excludes third-party works from its grant. Central-site content is not automatically imported. |
| [ICAR open access policy](https://icar.org.in/node/8799) | Academic/research access is distinct from commercial reuse, which needs written permission. Open access is not treated as a blanket RAG licence. |
| [TNAU compilation disclaimer](https://agritech.tnau.ac.in/ta/Agriculture/pdf/final%20e-book%20with%20cover%20page.pdf) and [contact](https://www.agritech.tnau.ac.in/pdf/contact.html) | A university publication can incorporate material owned by others. No general commercial AI-use permission was established for the portal. Review each work and obtain the necessary rights. |
| [Government ES&E website policies](https://desagri.gov.in/website-policies/) | Permission, attribution and third-party exceptions apply. Government origin alone is insufficient. |
| [PIB copyright policy](https://www.pib.gov.in/content/102_2_Copyright-Policy.aspx?lang=1&reg=48) | Has different reuse terms, with attribution and third-party exclusions. It illustrates why policies must be checked individually; PIB is not automatically enabled. |

No permission email was sent and no publisher approval was invented. An administrator must record publisher, authority (`ICAR`, `UNIVERSITY`, `GOVERNMENT`), exact trusted host, permission basis/evidence/reference, AI-processing approval and a future rights-review deadline. Accepted named open licences are `CC-BY-4.0`, `CC0-1.0`, `GODL-India`; other grants require a recorded explicit-permission reference. Every uploaded document additionally requires its own rights attestation and permission reference. These records are human-reviewed attestations, not automated legal proof or verification that uploaded bytes match a remote URL.

Default hosts prioritize ICAR, TNAU and Indian agricultural government sites. No wildcard suffix or arbitrary URL fetching is permitted. Evidence and document links must use HTTPS on the configured/source host, with no credentials, private-key/token parameters, explicit ports or fragments. The server never downloads a URL supplied in document metadata. Other universities require an exact-host configuration change and rights review before approval. Source records expire; renewal increments the source version and requires reindexing all affected documents. Third-party rights, derivative/AI-processing permissions, external-provider terms and retained-version storage rights must be checked before production publication.

## Indexing phase

1. A privileged administrator approves a source through the existing separate administrator authentication boundary.
2. Upload UTF-8 text or PDF bytes as base64 with source ID, canonical URL, title, language, explicit publication date (or `null` if unknown), crops, states, topic, review deadline, safety and rights fields.
3. Validate the source/rights/version and format. Limit: 1MiB decoded, 100 PDF pages, 128,000 extracted characters, 128 chunks. Scanned/image-only PDFs fail without invented text. No remote fetch or embedded PDF JavaScript is executed. PDF.js runs in a terminable worker with a 10-second deadline and Node heap limits; this is not an antivirus or a complete native-memory security sandbox.
4. Normalize Unicode/whitespace, preserve page numbers, compute original-file and normalized-text SHA-256 hashes plus metadata fingerprints and split into at most 1,000-code-point chunks with 150-point overlap and whitespace boundaries. Code-point offsets refer to normalized extracted page text. Raw uploads are not retained.
5. Reject obvious document injection. Automatically mark operational/high-risk text `EXPERT_ONLY`; an administrator cannot lower that classification by claiming `GENERAL`. Restricted documents can be stored for future reviewed workflows but are not retrieved or sent to the LLM. Whole-document classification is deliberately conservative.
6. A cross-process per-document lease serializes indexing. Content and metadata fingerprints include embedding space and source approval version. A current duplicate returns its existing version without another embedding call. At most 16 chunks are embedded in one bounded batch; the full document has at most eight batches. No identity, permission records or user/farm data is added to embedding requests.
7. Persist an immutable document version and chunks in `INDEXING` state. After confirming administrator access again, a replica-set transaction rechecks source approval, publishes the complete version, switches the active head, and supersedes its predecessor. Failed/crashed partial versions are not retrievable. Revisions are monotonic but can have gaps after failed attempts. Previous versions are retained for provenance.

The document lease lasts two minutes and uses a unique fence. Concurrent indexers cannot publish through the same live lease. No external request runs inside the publication transaction. Failed/staged versions and orphaned chunks can remain internally stored for operator cleanup; no automatic garbage collector is claimed. Source revocation/expiry, withdrawal and supersession prevent serving them regardless of cleanup timing.

## Querying and response phase

- Normalize Hindi/English Unicode, apply existing redaction, screen injection/high-risk queries, and embed the actual query. There is no speculative LLM query rewrite, invented translation or automatic farm/location context.
- Query only the matching provider/model/dimension namespace. Metadata filters are explicit language, crop tag, state tag, topic and inclusive `publishedAfter`. Dates remain original `YYYY-MM-DD` or unknown/null; ingestion time never substitutes for publication. Tags are normalized labels, not automatically translated geo/crop IDs; source curators can include Hindi and English aliases.
- Apply cosine relevance threshold (default 0.65), a small lexical-overlap boost and a small declared-authority boost prioritizing ICAR. No payments or retailer rankings are involved. At most two passages per document and six total are used, within an 8,000-character/22kb context budget. Expired rights/review, restricted text, stale source approvals, unpublished/withdrawn/superseded versions and inactive heads are excluded.
- Multilingual retrieval can return an English document for a Hindi query if the configured embedding model supports it. Saathi answers additionally require passages in the requested language. If no matching-language evidence exists, return localized `INSUFFICIENT_KNOWLEDGE` without calling the LLM. Automatic translation is intentionally absent because it would need separate translation/grounding validation.
- The LLM receives only the query and bounded untrusted passage objects. A strict schema permits `GROUNDED`/`ABSTAIN` and chunk-ID/exact-quote selections, not free factual claims or model-invented metadata. Each quote must be a contiguous substring of a retrieved passage, have the requested script and pass agricultural safety checks. Invented quotes/IDs, unsafe excerpts, schema/language mismatches and extra citation fields fail closed.
- The server resolves document title, publisher, URL, original publication date, version, language and page from storage. The answer consists of source excerpts with those citations, `verification:SOURCE_EXCERPT`, an explicit non-advice disclaimer and `saathi-rag-excerpts-2`. This means traceable excerpts, not expert validation, factual certification or approval of treatment. The model is not allowed to paraphrase claims.
- Revalidate citations after generation and again with source/head locks in the conversation commit transaction. Withdrawal or replacement during generation prevents storing the reply. Replaying a stale grounded answer fails; conversation reads replace unavailable grounded history with the insufficient-knowledge response. Ordinary Saathi prompts exclude previous RAG turns so stale excerpts cannot be forwarded as normal chat context. Internal encrypted history persists until its existing TTL/deletion; rights requiring full data erasure need a coordinated corpus/history/backup purge.

Exact quotes establish text provenance, not truth, completeness, suitability, or full semantic entailment. Partial quotations can still omit important context. Lexical safety checks can miss obfuscated or multilingual hazards and can reject harmless text. Human review, adversarial testing and model/corpus-specific relevance calibration are required before production use. Numeric operational guidance, chemicals, seed rates, irrigation and other high-risk documents remain excluded until a separate expert-validation workflow exists.

## Providers and deployment

| Variable | Default / use |
| --- | --- |
| `RAG_ENABLED` | `false`; explicit `true` enables runtime selection |
| `RAG_EMBEDDING_PROVIDER` | `disabled` or `openai` |
| `RAG_EMBEDDING_API_KEY` | Server-only, required when enabled |
| `RAG_EMBEDDING_MODEL` | Required operator-selected multilingual embedding model, no guessed model default |
| `RAG_EMBEDDING_DIMENSIONS` | 1536; range 2–3072; must match model and index |
| `RAG_EXTERNAL_PROCESSING_ENABLED` | Must be `true` when enabled; source review must separately approve external AI processing |
| `RAG_VECTOR_PROVIDER` | `mongo-exact` or `atlas` |
| `RAG_SOURCE_HOSTS` | Exact comma-separated trusted hosts; review before adding a host |
| `RAG_ATLAS_INDEX` | `rag_chunks_vector` |
| `RAG_MIN_SIMILARITY` | 0.65, range 0.1–1; calibrate using the actual embedding model/corpus |

`EmbeddingProvider` and `VectorStore` are injectable contracts. Production rejects test embeddings. The OpenAI embedding adapter uses a fixed HTTPS endpoint, bounded/cancellable requests, strict dimensions, ordered vector validation and provider-reported token counts. [Official embedding documentation](https://developers.openai.com/api/docs/guides/embeddings) was reviewed. Model privacy/retention and licensing requirements are operator responsibilities; RAG consent is not training permission. Live model calls were not made.

`mongo-exact` stores vectors in the existing managed MongoDB and computes cosine similarity over at most 2,000 eligible candidates. Exceeding that bound returns `RAG_CAPACITY_LIMIT` instead of silently truncating the corpus. It is a small-corpus implementation, not a large-scale latency claim. `atlas` uses native `$vectorSearch`, cosine scoring, the configured vector index and metadata filter fields, followed by the same live rights/version checks. No silent lexical or ungrounded fallback is used on vector failures. [MongoDB documentation](https://www.mongodb.com/docs/vector-search/query/aggregation-stages/vector-search-stage/) was reviewed; actual Atlas search was not available in the isolated local environment.

For Atlas only, run `npm run rag:setup-index --prefix backend` against the explicitly configured deployment after reviewing environment settings. The command creates the index additively, never drops/replaces an existing index, and rejects mismatched definitions. Wait for Atlas to report READY before enabling traffic. Fields: `embedding` (cosine, configured dimensions); filter fields `space`, `safety`, `language`, `crops`, `states`, `topic`. Bump the server indexing-policy stamp when extraction/chunking semantics change. Reindex documents after changing model/dimensions, source review version or that indexing-policy stamp; vectors from different spaces are never mixed. The global app readiness probe does not certify optional Atlas index readiness. Atlas candidates are bounded before live eligibility checks: retained superseded/withdrawn vectors can reduce recall, so production requires corpus-specific candidate/recall testing and governed index cleanup.

## API contracts

All routes retain cookie authentication, `Cache-Control:no-store`, origin and `X-Krishiora-CSRF: 1` controls. No public or farmer ingestion is available.

| Endpoint | Authorization / input |
| --- | --- |
| POST `/api/v1/admin/knowledge/sources` | Privileged admin; host, publisher, authority, permissionBasis, permissionEvidenceUrl, permissionReference, rightsConfirmed:true, aiProcessingApproved:true, reviewExpiresAt |
| POST `/api/v1/admin/knowledge/sources/:id/review` | Same complete review plus current source `version`; renewal requires reindexing |
| POST `/api/v1/admin/knowledge/sources/:id/revoke` | Admin, empty JSON; disables future retrieval and publication |
| GET `/api/v1/admin/knowledge/sources` | Admin; up to 100 review records |
| POST `/api/v1/admin/knowledge/documents` | Admin; sourceId, url, title, language, publishedAt (date/null), reviewExpiresAt, crops[], states[], topic, safety, mimeType, contentBase64, rightsConfirmed:true, permissionReference |
| GET `/api/v1/admin/knowledge/documents?page=1` | Admin; version metadata, fixed 20 per page |
| POST `/api/v1/admin/knowledge/documents/:id/withdraw` | Admin, empty JSON; disables that active head, retains version history |
| POST `/api/v1/saathi/knowledge/search` | Eligible farmer; query, language, filters?, providerConsent:true; returns allowlisted passages/citations/relevance, not embeddings or permission documents |
| POST `/api/v1/saathi/conversations/:id/messages` | Existing owner/consent contract plus `topic:AGRICULTURAL_KNOWLEDGE`, optional filters; returns grounded excerpts or safe fallback |

Filters: `{ language?, crop?, state?, topic?, publishedAfter? }`. Unknown keys/objects/arrays are rejected. Saathi generation's filter language must match the conversation; standalone retrieval can search across languages. Regular-platform topics reject filter fields. `/saathi/capabilities` reports `ragAvailable` and advertises the new topic only when injected/configured.

Admin uploads have a 1450kb JSON limit, parsed after privileged authentication. Persistent limits: 60 admin requests/hour, 10 indexing requests/hour/admin; 30 embedding retrievals/hour/farmer, including RAG chat retrieval; existing Saathi access/generation limits also apply. One indexing operation and four retrievals per process are admitted concurrently, with additional per-document distributed indexing leases. Query and embedding timeouts, database execution bounds, body/chunk limits and the existing outer Saathi timeout remain active. RAG does not add automatic provider retries or a financial budget.

Stable errors: `RAG_UNAVAILABLE`, `RAG_EMBEDDING_FAILED`, `RAG_SEARCH_UNAVAILABLE`, `RAG_CAPACITY_LIMIT` (503); `RAG_PROVIDER_TIMEOUT` (504); `RAG_PERMISSION_REQUIRED` (403); `RAG_UNTRUSTED_SOURCE`, `RAG_UNSAFE_DOCUMENT` (400); `RAG_EXTRACTION_FAILED` (422); `RAG_DOCUMENT_TOO_LARGE` (413); `RAG_INDEX_BUSY` (429 with retry information); `RAG_DOCUMENT_CONFLICT`, `RAG_SOURCE_CHANGED` (409); `RAG_DOCUMENT_NOT_FOUND` (404); `RAG_UNGROUNDED_RESPONSE` (502). Existing validation, session, CSRF, database and Saathi errors remain applicable. Genuine provider/search outages are errors, not mislabeled knowledge gaps.

## Verification and remaining limits

From backend: `node --test test/rag.test.ts`, `npm run test:rag:smoke` after building, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:smoke`. The fixtures are test-owned synthetic texts/PDFs with explicitly fictional metadata and deterministic concept vectors. Six English/Hindi query cases achieved fixture top-1 6/6. This does not measure real embedding accuracy, agronomic answer quality, recall on a production corpus, or real-world multilingual translation.

Tests exercise actual text/PDF extraction, real disposable-MongoDB vectors/metadata/version transactions, rights/expiry/filter enforcement, duplicate prevention without repeat embeddings, cross-instance document leases, failed indexing isolation, exact citations, unsupported claims/IDs, high-risk exclusion, insufficient matching-language knowledge, stale replay/history removal and withdrawal during generation. HTTP tests use real farmer sessions and administrator password/TOTP authorization. Provider transports are controlled mocks; local MongoDB tests verify Atlas unavailability fails safely, not that Atlas ANN works. Source permissions were researched, but no production publisher grants or real documents were imported. See DEVELOPMENT_PROGRESS.md for final regression/build results.

## Farm context integration - Step 11.3

The optional FARM_CONTEXT Saathi topic supplies minimized consented farm facts to excerpt selection within the existing prompt envelope. These facts are not indexed or embedded. The server renders them separately with their own source timestamps, revision checks and uncertainty; public citation validation remains unchanged. See [FARM_AWARE_SAATHI.md](FARM_AWARE_SAATHI.md) for the purpose-scoped consent and privacy contract.
