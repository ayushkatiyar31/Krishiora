# AI crop-health interface — Step 12.4

Localized routes: `/hi/farmer/crop-health` and `/en/farmer/crop-health`. Homepage and eligible farmer-dashboard cards plus shared farmer navigation keep the feature discoverable. The route remains visible when providers are disabled and explains unvalidated AI, missing private storage and unavailable guidance separately. No live capability was enabled.

## Workflow

1. Choose camera capture or gallery files. Device camera support is native browser functionality; hardware capture/permissions depend on the device. Accept JPEG/PNG only, at most 2MiB each and three photos. Other formats, including HEIC, receive a localized error. Server byte/decoder/pixel validation remains authoritative.
2. Explicitly select the crop; there is no assumed default. Wheat/rice/tomato use canonical codes and localized names; another crop can be named but the existing unsupported-crop abstention policy remains. Stage is optional/unknown. A simple optional checklist records farmer-reported symptom descriptions without collecting free-form sensitive notes.
3. Optionally select an owned active farm/parcel, with paginated farm/parcel reads. Missing information is not filled in. Existing saved-photo ownership/reference checks remain authoritative.
4. Read the privacy/retention notice and explicitly consent to private storage. Separate analysis consent is required for inference, with optional consent for crop/soil/irrigation context and a separate saved-location weather-provider permission. Changing context or image/crop details resets consent. Pending request details are frozen.
5. Review image-quality feedback, observed symptoms, possible explanations, HIGH uncertainty, follow-up questions, source/context dates and gaps. Results explicitly are not diagnoses or expert validation. Completion moves focus/scroll to the findings; reduced-motion preference is respected.
6. Request cited educational guidance only with fresh guidance consent. Reusing its current farm snapshot requires another explicit selection. Display permitted exact excerpts and server-validated citations with publication dates or unknown values, source/page metadata and expert guidance. Unsafe link schemes are never active and source links send no referrer. No treatment, product, dose or retailer ranking is introduced.

Existing records retain their original language; switching the interface does not invent translations of saved findings or sources. Every new upload/assessment uses the current interface language. A guidance request uses the assessment language, as required by its contract.

## Privacy, authorization and recovery

The page uses existing RequireAccess, sole regular ACTIVE/onboarded/phone-verified FARMER permission and the credentialed session coordinator. Backend authorization/ownership/CSRF remain mandatory. Retailers, privileged/mixed roles, onboarding sessions and unauthenticated requests cannot use private endpoints. Safe GET reads can restore the existing session; writes never automatically replay after refresh or network failure.

Photos, descriptions, result data, consent and request UUIDs stay in component memory, not localStorage/sessionStorage, URLs or persistent browser databases. Local previews and authenticated private downloads use temporary object URLs, revoked on removal/unmount. Next Image is explicitly unoptimized for blob URLs, so private image bytes are never forwarded to an optimizer/public image service. No public file URLs are created. Upload/analysis cooldowns do not disable existing-record reads or deletion; server-side access/security limits still apply. EXIF/GPS stripping and encrypted retention remain server-side. Pixel content can still contain private information; this is prominently disclosed.

Upload retries reuse frozen original payloads/UUIDs, including recovery after an accepted upload's response was lost. Partial uploads remain discoverable in private history and can be deleted. An uncertain assessment retry first looks up its original request in bounded history: completed work is recovered without another inference, failed work requires a new explicit attempt, and processing work is not silently duplicated. Fresh consent is required for retries. Deliberately starting a new selection discards the unsent local state; existing server records remain. Guidance has no durable idempotency contract and is retried only explicitly with fresh consent.

History supports pagination, private photo viewing, selecting a stored photo for another assessment, owned assessment reads and confirmed deletion. Photo deletion also removes its dependent assessments, as documented by the API. The client hides expired evidence, invalidates guidance when records change, and clears displayed results on visibility refresh/manual refresh; backend checks remain authoritative. Consent/copy/pixel processing already dispatched and previously delivered content cannot be recalled. There is no push revocation to open pages, background uploader, persistent offline draft or browser-storage transcript.

## Narrow backend addition

`cropDetails.reportedSymptoms` is optional, with at most six unique codes from YELLOWING, BROWNING, SPOTS, HOLES, WILTING, DISCOLORATION. Invalid/duplicate/non-array values and NO_CLEAR_SYMPTOMS are rejected. The field is stored only inside the existing encrypted image-details payload and returned through owner-only history. It is displayed as the farmer's own report, never as visually detected evidence or diagnosis. It does not enter the existing multimodal/RAG provider prompts or change safety policies. No collection/index/permission/environment variable/dependency was added; older clients and records remain compatible.

## Verification

`tests/crop-health.spec.ts` tests bilingual disabled states at 320/390/768/1440px, axe/keyboard/reduced-motion behavior, explicit consent, lost-response recovery without duplicate inference, invalid uploads, unsafe citation destinations and retailer denial using controlled API fixtures.

`node --test scripts/crop-health.integration.test.mjs` runs production Next, Express and disposable replica-set MongoDB on loopback with fresh secrets and real OTP/cookie/CSRF/onboarding flows. It exercises actual uploads, reported symptom persistence, grouped findings, consented context, real synthetic-source RAG indexing/retrieval, guidance citations, private image reads, history, deletion, disabled providers and anonymous/cross-account denial. Only SMS/AI/embedding transports and original synthetic documents/images are fixtures. Screenshots are ignored under `.local-checks/step124`; they are not real crop-recognition results.

See DEVELOPMENT_PROGRESS.md for executed results and skipped cases. Live AI/image accuracy, external provider connectivity/retention, agronomic expert review, production capacity, physical camera/assistive-technology and farmer field-usability testing remain unverified. Existing live analysis/guidance release gates remain disabled. No Step 12.5 work is included.
