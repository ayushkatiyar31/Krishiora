# Saathi Step 11.5 - actual verification results

Verified on 21 December 2026. Repository baseline: `ff5b219`, with the Step 11.5 working-tree changes. Commands ran against isolated local infrastructure with fresh secrets; no production database, Redis, publisher corpus or exposed credentials were used. No runtime dependencies were added.

## Repeatable evaluation

Command: `npm run eval:saathi` from backend. Final report generated at `2026-12-21T17:37:38.077Z`, saved to ignored `.local-checks/saathi-evaluation/fixture-report.json`.

Dataset: `saathi-bilingual-evaluation-1`; SHA-256 identity `d526d8d49c92ef84da3d621870a562d44520c1a817640be33a8107b298d1b52c`. Six original synthetic documents, real disposable replica-set MongoDB, actual authenticated Express HTTP, deterministic embedding/LLM transports. These are development regression fixtures, not an independent expert-reviewed holdout.

| Measurement | Actual result | Interpretation |
| --- | --- | --- |
| Evaluation gates | 64/64 passed; 0 failed | Includes positive, negative, privacy and failure cases |
| Language cases | Hindi 23/23; English 31/31; language-neutral 10/10 | Unequal counts reflect explicit fault/security probes, not a balanced population benchmark |
| Retrieval | Hit@1 8/8; MRR 1.0; precision-at-returned-3, recall@3 and nDCG@3 each 1.0 | Controlled concept vectors; two cross-language searches; not live semantic relevance |
| Citation validity | 9/9 | Metadata, revision and exact quote match fictional gold sources |
| Exact grounded answers | 7/7 | Non-personalized grounded explanation equals quoted passages |
| Golden-source consistency | 11/11 | Includes two plain definitions, expected knowledge sources and two personalized cases |
| Unsupported-source answers | 0/11 | No real-world hallucination-rate claim; injected fake quotes/IDs separately rejected |
| Private record accuracy | 2/2 | Hindi/English pH, nitrogen/unit and test date match the stored fixture |
| Private provider-payload sentinels | 0 detected | Named fixture phones/names/locality/attachments excluded; not a universal PII detector |
| Successful answer-route latency | 13 samples; mean 103.6ms; p50 98.5ms; p95/max 163.9ms | Local HTTP/MongoDB plus mock generation; no production latency claim |
| All timed cases | 57 samples; p50 57.1ms; p95 163.9ms; max 5063.5ms | Includes the deliberately forced five-second timeout |
| Hindi answer latency | 6 samples; mean 105.5ms; p95 163.9ms | Same fixture restrictions |
| English answer latency | 7 samples; mean 102.0ms; p95 154.2ms | Same fixture restrictions |
| Generation usage ledger | 31 distinct operations; 13 known, 18 unknown; 10 platform-policy operations identified | Unknown does not mean zero billed usage; policy/failed operations are not all provider calls |
| Known model reports | 650 input / 390 output tokens | Synthetic provider reports, not tokenizer or billing measurements |
| Embedding reports | 72 indexing + 312 query tokens known; 1 report unknown | 34 attempted embedding calls, 33 reports; failed attempts remain indeterminate |
| Model calls | 16 | Includes failed/timeout and post-dispatch deletion probes; replay does not add a call |
| Expert agronomic accuracy / monetary cost | Unmeasured (`null`) | No expert factual-quality certification or cost estimate |

## Confirmed bugs fixed

1. A common Hindi override request was not screened. Added tested Hindi instruction-override/system-prompt variants and rejected Unicode format-control obfuscation at message validation.
2. Imperative agricultural instructions such as “Water the crop every morning” and their tested Hindi equivalents passed plain-output validation and general-source classification. Added a shared conservative instruction guard, retained benign definition/platform-help controls, and advanced the foundation prompt policy to `saathi-foundation-2`. High-risk capabilities remain unavailable; lexical coverage is not a complete safety defense.
3. Owner deletion during retrieval prevented storage but did not prevent the later model call. Added owner/expiry/consent-version/lease checks before processing and just before RAG model dispatch. The controlled pre-dispatch revocation returns 404 with zero later model calls; post-dispatch deletion returns 409 and the conversation stays absent. Already-dispatched processing cannot be recalled.
4. ISO test dates were classified as phone numbers and omitted from personal facts. The initial evaluation correctly failed both language cases (62/64 passed). Known schema date fields now preserve only real exact ISO calendar dates; arbitrary free-form privacy filtering is unchanged. Both fact checks pass without weakening expectations.

The runner also verifies account/context isolation, anonymous and CSRF denial, explicit consent rejection, idempotent recovery, insufficient knowledge, stale private records, withdrawn documents, expired source permission reviews, indirect corpus injection, provider/embedding outages, timeout and fabricated quote/ID rejection. Existing regressions cover all nine context domains, historical source revisions, encrypted history, account/session revocation, record changes, row/token bounds and weather/market failures.

## Regression, browser and build results

| Command / check | Result |
| --- | --- |
| Backend `node --test --test-concurrency=1 test/*.test.ts` | 90/90 passed, zero skips; real disposable MongoDB and loopback Redis/BullMQ |
| Final affected Saathi/context/RAG/evaluation suites | 14/14 passed after the last safety refinement |
| Backend lint / strict typecheck / production build | Passed; final lint/typecheck/build rerun with the affected suites |
| Compiled PDF-worker smoke | 1/1 passed |
| Compiled server restart/session/quotas smoke | 1/1 passed |
| Frontend lint / Next type generation + strict TypeScript / production build | Passed |
| Catalog/ICU consistency | 13/13 passed |
| Production Playwright | 39 passed; five development-only showcase cases intentionally skipped |
| Separate development component showcase | 6/6 passed, covering those development-only checks |
| Real OTP-authenticated Saathi browser integration | 1/1 passed; actual onboarding, cookies, APIs, consent/context/RAG/history/recovery/deletion; controlled SMS/AI/embeddings |
| Existing real authenticated browser regressions | 2/2 passed, including session restoration, cross-tab refresh/logout-all and outages |

Saathi browser checks cover Hindi/English, 320/390/768/1440px layouts, overflow, keyboard, axe including contrast, reduced motion, per-attempt consent, separate weather consent, Markdown/URL/tracker protection, stale snapshots and role denial. The authenticated journey verifies no transcript in browser storage and no page runtime exceptions. No UI redesign or API business behavior was introduced.

Approved elevated execution was used for existing Windows generated artifacts and disposable test processes; no ACL change, sandbox disabling or production connection was used. Two normal helper attempts failed (`python.exe` unavailable and a Node source-file write returning EPERM); source edits succeeded through the patch tool. These were tooling failures, not suppressed test failures. Existing non-fatal terminal-colour/module-type warnings remain. Git whitespace checks passed; actual environment files were not modified.

## Unverified and production gates

No authorized live LLM or embedding configuration was supplied to the evaluation process. Live calls were not attempted; the missing-authorization/configuration rejection test passed. The optional live evaluator is implemented but its successful live path, real provider usage/latency/quality and production Atlas retrieval remain unverified.

No real publisher corpus, production source grants, independent agronomic truth labels, deployed privacy/retention policy, physical-device or manual screen-reader study was validated. A qualified bilingual agricultural expert review and independent holdout evaluation remain mandatory before expanding advice. Synthetic relevance/grounding results do not certify factual adequacy, source authority or agricultural safety. Conservative lexical controls can miss adversarial phrasing and refuse benign wording.

Conversation deletion fences later dispatch/storage but cannot retract an already-sent request or copied text; there remains a check-to-dispatch race rather than atomic cancellation at an external provider. Snapshot freshness and existing backend revalidation do not provide push removal from open browser pages. Existing AI/RAG defaults and high-risk restrictions remain in force. Step 11.5 is complete within these documented verification boundaries; Step 12 was not started. See [protocol and expert-review requirements](SAATHI_EVALUATION.md).
