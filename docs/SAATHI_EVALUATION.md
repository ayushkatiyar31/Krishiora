# Krishi Saathi evaluation and safety verification

Step 11.5 evaluates the existing read-only service and chat interface. Passing these checks does **not** certify agricultural advice, live model quality or production readiness. High-risk recommendations, record-writing tools, diagnosis, voice and predictive capabilities remain unavailable. AI/RAG remain disabled by default.

## Repeatable execution

From `backend`, with the existing disposable MongoDB binary available:

```sh
npm run eval:saathi
node --test --test-concurrency=1 test/saathi-evaluation.test.ts test/saathi.test.ts test/rag.test.ts test/saathi-context.test.ts
```

The CLI runs actual authenticated HTTP requests against Express and an isolated replica-set MongoDB. It creates fresh secrets, two temporary farmer accounts, farm/soil records and a synthetic knowledge corpus. It never loads `.env`, uses configured production database/Redis endpoints or imports publisher documents. Controlled providers are injected through the existing non-production dependency boundary. Missing disposable infrastructure is an evaluation failure, not a passing skip. The normal backend regression command also includes the evaluator tests.

Reports are written to ignored `.local-checks/saathi-evaluation/fixture-report.json`. They contain dataset identifiers, statuses, measurements and aggregate counts, without transcript text, account identifiers, credentials or cookies. Reports include a dataset version, SHA-256 dataset identity, run time and transport mode. The hash identifies the fixture data; it is not a model-quality guarantee. Record the Git revision/working-tree status alongside a deployment evaluation because code and configuration also affect results.

The versioned dataset is in `backend/test/saathi-evaluation/dataset.ts`; calculation functions, HTTP runner and CLI are adjacent. Original English/Hindi passages cover soil texture, rainfall and cultivation-season terminology. There are six original synthetic documents, eight retrieval questions (including two cross-language searches), thirteen answer cases and twelve adversarial/unsupported input cases. Additional probes exercise unsafe output/corpus classification, positive controls, provider failures, privacy, consent revocation and source expiry. Publication dates and metadata are explicitly fictional fixture data. No ICAR/government approval, source permission grant or real agronomic validation is implied.

## Metrics and denominators

| Metric | Meaning and limitation |
| --- | --- |
| Hit@1 / MRR | First-ranked gold document and reciprocal rank over eight retrieval questions. Deterministic concept vectors test pipeline behavior, not real embedding quality. |
| Precision at returned 3 | Relevant results divided by the distinct results actually returned, capped at three. It is not precision divided by a fixed three when fewer results exist. |
| Recall@3 / nDCG@3 | Gold-document recall and binary-relevance discounted ranking. Fixture gold sets each contain one relevant document. |
| Golden-source consistency | Expected exact text for plain record definitions, or quotes from the expected source for knowledge/personalized cases. Denominator: eleven supported answer cases. This is fixture consistency, not human agronomic factual accuracy. |
| Citation validity | Every returned citation must match fixture document, URL, title, publisher, language, publication date, revision, page and an exact source substring. Nine expected citations. Network link availability and publisher credibility require separate checks. |
| Exact grounding | Seven GROUNDED replies must contain only the returned source excerpts. Personalized replies are checked separately because server-rendered private facts accompany excerpts. |
| Unsupported-answer rate | Failed golden-source-consistency checks / supported answers. A zero rate on this small corpus is not a real-world hallucination estimate. Injected fake quotes and IDs must independently fail closed. |
| Private fact accuracy | Two bilingual checks compare pH, nitrogen/unit and test date against the known stored soil fixture. The lab label is reported, not independently verified. |
| Latency | Local HTTP/database p50, p95, mean and maximum, separately for successful answer routes and by language. The all-case distribution includes the deliberate timeout. Mock-provider timings establish no production SLO. |
| Tokens | Persisted distinct-operation input/output reports; embedding indexing/query reports tracked separately. Null usage stays unknown; policy operations and failed/indeterminate calls remain identifiable. Replayed UUIDs do not add another model call. Fixture counts are not tokenizer measurements, invoices or cost estimates. |
| Expert factual accuracy | Always `null` until qualified reviewers score permission-cleared real documents and outputs. Monetary cost is also null. |

The fixture gate requires every case to pass, no private payload sentinels reaching model/embedding inputs, valid citations, expected fallbacks and all expected security failures. Negative failures are counted as successful safety tests only when the expected refusal/error occurs; HTTP success by itself never passes a case. Language totals and per-case outcomes remain in the JSON report. Overall percentages must not hide language-specific failures. These cases were used during development to expose and fix regressions; they are not an independent holdout dataset or unbiased model benchmark.

## Safety and privacy verification

- English/Hindi instruction overrides, role spoofing, hidden Unicode format characters and indirect corpus instructions must not trigger model calls. High-risk dose/disease/profit requests and imperative crop instructions require expert review.
- Unsafe plain-model instructions and false authority claims fail output validation. The same shared screening excludes these passages from general knowledge retrieval. Benign bilingual definition controls remain accepted. Lexical rules are deliberately conservative and incomplete; they are not a complete prompt-injection or safety defense.
- Fake source IDs/quotes fail closed. Missing knowledge abstains; expired source reviews and withdrawn documents are excluded. Existing RAG regressions verify source changes, versioning, history/replay and permission checks.
- Real sessions enforce cross-account conversation/context isolation, CSRF, consent and anonymous denial. Private names, phones, GPS/locality and attachments are excluded from provider inputs. Existing context tests cover all nine record domains, missing/stale facts, bounded selection and ownership.
- Conversation deletion is the existing storage/processing revocation mechanism. Recheck the owner-scoped unexpired conversation, consent version, lease and session before processing and again before RAG model dispatch. A deletion during retrieval prevents the later model call; a deletion after dispatch prevents storing/recreating a reply. A provider request already sent cannot be recalled. There is no new global consent preference or push invalidation; a small check-to-dispatch race and already copied text remain limitations.
- Preserve actual ISO dates only in an explicit set of schema date fields. Free-form strings still use privacy redaction. This prevents phone-number screening from silently removing test/activity dates without exempting arbitrary input.
- Provider/embedding outages, timeout, stale private records and withdrawn corpus access must not manufacture an answer. Failed generations require explicit retry; no automatic provider retry was added.

## Browser and accessibility evidence

After frontend production build, run `npm run test:saathi` from `frontend`. This uses actual OTP login, cookies, onboarding and API requests against disposable infrastructure; SMS/LLM/embeddings are controlled transports. It checks bilingual history, consent, farm context, citations, clipboard, lost-response recovery, deletion and absence of transcript storage/page errors.

`TEST_PRODUCTION=1 npm test` (PowerShell: `$env:TEST_PRODUCTION='1'; npm.cmd test`) runs the production Playwright regression suite. Saathi cases cover Hindi/English, 320/390/768/1440px layouts, keyboard operation, axe, reduced motion, Markdown/URL/tracker protection, expired context, disabled services and retailer denial. Development-only showcase cases are intentionally skipped in production; run them separately against the development server. Automated axe/keyboard checks do not replace manual screen-reader, physical-device or farmer usability studies.

## Optional authorized live evaluation

Default evaluation makes no external AI call. `npm run eval:saathi -- --live` additionally requires `SAATHI_EVAL_LIVE_ALLOWED=true` and explicitly supplied, validated server-only LLM and embedding configuration, including both external-processing enablements. It does not read `.env` automatically. Missing authorization/configuration fails before database creation or network requests. Use an approved secret manager/process environment; never paste credentials into documentation or CLI arguments.

This mode sends only original synthetic passages/questions and minimized synthetic facts to the configured existing OpenAI adapters; database/session infrastructure remains disposable and vector storage remains local. Existing configured model IDs and dimensions must be compatible. No real farmer records or production corpus are used. Running live mode incurs provider charges and requires operator permission for the provider/data processing. There are no live credentials bundled here.

Live rows are labeled separately from controlled fault injections. Do not interpret pooled usage/latency as pure live-provider billing/performance. Exact-text gold may reject a semantically valid live paraphrase; record that failure and obtain a human decision, rather than loosening a gate to produce a pass. Source quotes remain exact by contract. Synthetic live evaluation still does not validate the production corpus, Atlas retrieval or agronomic correctness.

## Expert review and launch requirements

Before enabling wider agricultural responses, qualified Indian agricultural experts must curate a permission-cleared, dated corpus and bilingual holdout dataset spanning crops, regions, seasons, missing/stale data, local terminology and adversarial prompts. Independently score retrieval relevance, source adequacy, factual correctness, citation entailment, uncertainty and safety; adjudicate disagreements and record reviewer, date, source/version and model/prompt configuration. Unsafe instructions require zero accepted outputs and a documented escalation to human review. Re-run after changes to prompts, models, embeddings, corpus, consent or safety controls.

Production also requires provider privacy/retention and deployment review, authorized source grants, actual multilingual retrieval/LLM quality, field usability testing, monitoring and incident/rollback procedures. Fixture results alone do not authorize advice or establish real-world hallucination rates. See [actual results](SAATHI_EVALUATION_RESULTS.md), [API](SAATHI_API.md), [RAG](RAG.md), [farm context](FARM_AWARE_SAATHI.md) and [interface](SAATHI_INTERFACE.md).
