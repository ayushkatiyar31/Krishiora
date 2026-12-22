import { AuthError } from "./auth";
import type { Assessment, Caps, Finding, Guidance, Page, Photo } from "@/features/crop-health/types";
type Transport = <T>(path: string, body?: object) => Promise<T>;
const obj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string" && v.length <= 5000;
const id = (v: unknown) => typeof v === "string" && /^[a-f\d]{24}$/i.test(v);
const date = (v: unknown) => typeof v === "string" && Number.isFinite(Date.parse(v));
function valid(v: unknown): asserts v { if (!v) throw new AuthError("INVALID_RESPONSE"); }
function meta(v: unknown) { valid(obj(v) && id(v.id) && ["hi", "en"].includes(String(v.language)) && date(v.createdAt) && date(v.expiresAt)); }
function finding(v: unknown): asserts v is Finding {
  valid(obj(v) && text(v.findingLabel) && text(v.findingState) && v.uncertainty === "HIGH" && v.confidenceScore === null && text(v.disclaimer) && obj(v.context));
  valid(Array.isArray(v.images) && v.images.length <= 3 && v.images.every((i) => obj(i) && Number.isInteger(i.imageIndex) && text(i.imageQualityLabel) && Array.isArray(i.observations) && i.observations.length <= 6 && i.observations.every((o) => obj(o) && text(o.text) && text(o.code))));
  valid(Array.isArray(v.possibleCauses) && v.possibleCauses.length <= 4 && v.possibleCauses.every((c) => obj(c) && text(c.text) && Array.isArray(c.imageIndexes)) && Array.isArray(v.followUpQuestions) && v.followUpQuestions.length <= 6 && v.followUpQuestions.every((q) => obj(q) && text(q.text)));
  if (v.context.snapshot !== null) valid(obj(v.context.snapshot) && date(v.context.snapshot.expiresAt) && Array.isArray(v.context.snapshot.facts) && v.context.snapshot.facts.every((f) => obj(f) && text(f.text) && text(f.source) && date(f.asOf) && date(f.validUntil)) && Array.isArray(v.context.snapshot.gaps));
}
function assessment(v: unknown): asserts v is Assessment { meta(v); valid(obj(v) && Array.isArray(v.imageIds) && v.imageIds.length <= 3 && v.imageIds.every(id) && text(v.requestId) && ["PROCESSING", "COMPLETED", "FAILED"].includes(String(v.state))); if (v.result) finding(v.result); }
async function listing<T>(transport: Transport, path: string, check: (v: unknown) => void) { const v = await transport<Page<T>>(path); valid(obj(v) && Array.isArray(v.items) && v.items.length <= 20 && Number.isSafeInteger(v.total) && Number.isSafeInteger(v.page)); v.items.forEach(check); return v; }
export function cropHealthApi(transport: Transport) {
  return {
    async caps() { const c = await transport<Caps>("/capabilities"); valid(obj(c) && typeof c.uploadAvailable === "boolean" && typeof c.assessmentAvailable === "boolean" && typeof c.guidanceAvailable === "boolean" && c.liveAnalysisValidated === false && c.consentVersion === "crop-health-privacy-1" && c.contextConsentVersion === "crop-health-context-1" && c.guidanceConsentVersion === "crop-health-guidance-1" && Number.isSafeInteger(c.retentionDays)); return c; },
    photos: (page = 1) => listing<Photo>(transport, `/images?page=${page}`, (v) => { meta(v); valid(obj(v) && obj(v.cropDetails) && text(v.cropDetails.cropName)); }),
    history: (page = 1) => listing<Assessment>(transport, `/assessments?page=${page}`, assessment),
    async upload(body: object) { const p = await transport<Photo>("/images", body); meta(p); return p; },
    async assess(body: object) { const a = await transport<Assessment>("/assessments", body); assessment(a); return a; },
    async read(id: string) { const a = await transport<Assessment>(`/assessments/${id}`); assessment(a); return a; },
    remove: (kind: "images" | "assessments", id: string) => transport(`/${kind}/${id}/delete`, {}),
    async guidance(id: string, body: object) { const g = await transport<Guidance>(`/assessments/${id}/guidance`, body); valid(obj(g) && ["hi", "en"].includes(String(g.language)) && text(g.status) && date(g.generatedAt) && g.uncertainty === "HIGH" && g.confidenceScore === null && text(g.disclaimer) && text(g.expertNotice) && Array.isArray(g.sections) && g.sections.length === 5 && g.sections.every((s) => obj(s) && text(s.title) && Array.isArray(s.items) && s.items.length <= 1 && s.items.every((i) => obj(i) && text(i.text) && obj(i.citation) && text(i.citation.url) && text(i.citation.title) && text(i.citation.publisher) && i.citation.quote === i.text && (i.citation.publishedAt === null || date(i.citation.publishedAt)) && Number.isSafeInteger(i.citation.page)))); return g; },
  };
}
