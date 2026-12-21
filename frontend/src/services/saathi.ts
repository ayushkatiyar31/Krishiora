import { AuthError } from "./auth";
import type { Answer, Capabilities, Conversation, FarmContext, Metadata, Turn } from "@/features/saathi/types";
type Transport = <T>(path: string, body?: object) => Promise<T>;
const object = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const lang = (v: unknown) => v === "hi" || v === "en";
const date = (v: unknown) => typeof v === "string" && Number.isFinite(Date.parse(v));
function valid(ok: unknown): asserts ok { if (!ok) throw new AuthError("INVALID_RESPONSE"); }
function metadata(v: unknown): asserts v is Metadata {
  valid(object(v) && typeof v.id === "string" && /^[a-f\d]{24}$/i.test(v.id) && lang(v.language) && date(v.createdAt) && date(v.expiresAt) && Number.isSafeInteger(v.version) && Number.isSafeInteger(v.turnCount));
}
function context(v: unknown): asserts v is FarmContext {
  valid(object(v) && lang(v.language) && date(v.selectedAt) && date(v.expiresAt) && object(v.scope) && Array.isArray(v.facts) && v.facts.length <= 24 && v.facts.every((f) => object(f) && typeof f.id === "string" && typeof f.category === "string" && typeof f.text === "string" && f.text.length <= 4000 && typeof f.source === "string" && date(f.asOf) && date(f.validUntil) && Array.isArray(f.uncertainty)) && Array.isArray(v.gaps) && v.gaps.every((g) => object(g) && typeof g.category === "string" && typeof g.reason === "string") && Array.isArray(v.uncertainty));
}
function answer(v: unknown): asserts v is Answer {
  valid(object(v) && lang(v.language) && typeof v.explanation === "string" && v.explanation.length <= 30000 && typeof v.status === "string" && typeof v.verification === "string" && typeof v.disclaimer === "string");
  if (v.citations !== undefined) valid(Array.isArray(v.citations) && v.citations.length <= 3 && v.citations.every((c) => object(c) && typeof c.title === "string" && typeof c.publisher === "string" && typeof c.url === "string" && typeof c.quote === "string" && (c.publishedAt === null || date(c.publishedAt)) && Number.isSafeInteger(c.page)));
  if (v.context !== undefined) context(v.context);
}
function turn(v: unknown): asserts v is Turn { valid(object(v) && typeof v.requestId === "string" && date(v.createdAt)); answer(v.response); }
export function saathiApi(transport: Transport) {
  return {
    async capabilities() { const v = await transport<Capabilities>("/capabilities"); valid(object(v) && typeof v.available === "boolean" && (v.provider === null || typeof v.provider === "string") && typeof v.externalProcessing === "boolean" && Array.isArray(v.topics) && typeof v.ragAvailable === "boolean" && v.consentVersion === "saathi-privacy-1" && (v.retentionDays === null || (Number.isSafeInteger(v.retentionDays) && Number(v.retentionDays) > 0)) && object(v.personalization) && typeof v.personalization.available === "boolean" && v.personalization.consentVersion === "saathi-farm-context-1" && Array.isArray(v.personalization.categories)); return v; },
    async list(page = 1) { const v = await transport<{ items: Metadata[]; total: number; page: number; pageSize: number }>(`/conversations?page=${page}`); valid(object(v) && Array.isArray(v.items) && v.items.length <= 20 && Number.isSafeInteger(v.total)); v.items.forEach(metadata); return v; },
    async read(id: string) { const v = await transport<Conversation>(`/conversations/${id}`); metadata(v); valid(Array.isArray(v.turns) && v.turns.length <= 20); v.turns.forEach((t) => { turn(t); valid(typeof t.message === "string" && t.message.length <= 1500); }); return v; },
    async create(language: "hi" | "en") { const v = await transport<Metadata>("/conversations", { language, storageConsent: true }); metadata(v); return v; },
    async send(id: string, body: object) { const v = await transport<Turn>(`/conversations/${id}/messages`, body); turn(v); valid(v.requestId === (body as { requestId?: unknown }).requestId); return v; },
    async remove(id: string) { await transport(`/conversations/${id}/delete`, {}); },
    async preview(body: object) { const v = await transport<FarmContext>("/context/preview", body); context(v); return v; },
  };
}
