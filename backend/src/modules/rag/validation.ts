import type { RagConfig } from "../../config/rag.ts";
import { AppError } from "../../utils/errors.ts";
import { fields, id, language } from "../saathi/validation.ts";
import type { RagFilters } from "./types.ts";
export function text(value: unknown, max = 160) {
  if (typeof value !== "string" || !value.trim() || value.length > max || /[\p{Cc}\p{Cf}<>]/u.test(value)) throw new AppError("VALIDATION_FAILED");
  return value.trim().normalize("NFKC");
}
export function trustedUrl(value: unknown, hosts: string[]) {
  if (typeof value !== "string" || value.length > 1000) throw new AppError("VALIDATION_FAILED");
  let url: URL; try { url = new URL(value); } catch { throw new AppError("VALIDATION_FAILED"); }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash || [...url.searchParams.keys()].some((key) => /key|token|secret|password|auth/i.test(key)) || !hosts.includes(url.hostname.toLowerCase())) throw new AppError("RAG_UNTRUSTED_SOURCE");
  return url.toString();
}
export function reviewDate(value: unknown) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) throw new AppError("VALIDATION_FAILED");
  const date = new Date(value);
  if (date.getTime() <= Date.now() || date.getTime() > Date.now() + 366 * 86400000) throw new AppError("VALIDATION_FAILED");
  return date;
}
export function publication(value: unknown) {
  if (value === null) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value || value > new Date().toISOString().slice(0, 10)) throw new AppError("VALIDATION_FAILED");
  return value;
}
export function parseSource(value: unknown, config: RagConfig) {
  const p = fields(value, ["host", "publisher", "authority", "permissionBasis", "permissionEvidenceUrl", "permissionReference", "rightsConfirmed", "aiProcessingApproved", "reviewExpiresAt"]);
  const host = text(p.host).toLowerCase();
  if (!config.hosts.includes(host) || !["ICAR", "UNIVERSITY", "GOVERNMENT"].includes(String(p.authority))) throw new AppError("RAG_UNTRUSTED_SOURCE");
  if (!["OPEN_LICENSE", "EXPLICIT_PERMISSION"].includes(String(p.permissionBasis)) || p.rightsConfirmed !== true || p.aiProcessingApproved !== true) throw new AppError("RAG_PERMISSION_REQUIRED");
  const reference = text(p.permissionReference, 500);
  if (p.permissionBasis === "OPEN_LICENSE" && !["CC-BY-4.0", "CC0-1.0", "GODL-India"].includes(reference)) throw new AppError("RAG_PERMISSION_REQUIRED");
  return { host, publisher: text(p.publisher), authority: p.authority as "ICAR" | "UNIVERSITY" | "GOVERNMENT", permissionBasis: p.permissionBasis as "OPEN_LICENSE" | "EXPLICIT_PERMISSION",
    permissionEvidenceUrl: trustedUrl(p.permissionEvidenceUrl, [host]), permissionReference: reference, rightsConfirmed: true, aiProcessingApproved: true, reviewExpiresAt: reviewDate(p.reviewExpiresAt) };
}
function labels(value: unknown) {
  if (!Array.isArray(value) || value.length > 10) throw new AppError("VALIDATION_FAILED");
  return [...new Set(value.map((v) => text(v, 80).toLocaleLowerCase("en-IN")))].sort();
}
export function parseDocument(value: unknown, hosts: string[]) {
  const p = fields(value, ["sourceId", "url", "title", "language", "publishedAt", "reviewExpiresAt", "crops", "states", "topic", "safety", "mimeType", "contentBase64", "rightsConfirmed", "permissionReference"]);
  if (p.rightsConfirmed !== true) throw new AppError("RAG_PERMISSION_REQUIRED");
  if (!["GENERAL", "EXPERT_ONLY"].includes(String(p.safety)) || !["text/plain", "application/pdf"].includes(String(p.mimeType)) || typeof p.contentBase64 !== "string" || p.contentBase64.length > 1398104 || !/^[A-Za-z0-9+/]+={0,2}$/.test(p.contentBase64)) throw new AppError("VALIDATION_FAILED");
  const bytes = Buffer.from(p.contentBase64, "base64");
  if (!bytes.length || bytes.length > 1048576 || bytes.toString("base64") !== p.contentBase64) throw new AppError("VALIDATION_FAILED");
  return { sourceId: id(p.sourceId), url: trustedUrl(p.url, hosts), title: text(p.title), language: language(p.language), publishedAt: publication(p.publishedAt),
    reviewExpiresAt: reviewDate(p.reviewExpiresAt), permissionReference: text(p.permissionReference, 500), crops: labels(p.crops), states: labels(p.states), topic: text(p.topic, 80).toLowerCase(), safety: p.safety as "GENERAL" | "EXPERT_ONLY", mimeType: p.mimeType as "text/plain" | "application/pdf", bytes };
}
export function parseFilters(value: unknown): RagFilters {
  const data = fields(value ?? {}, ["language", "crop", "state", "topic", "publishedAfter"]);
  return { ...(data.language === undefined ? {} : { language: language(data.language) }), ...(data.crop === undefined ? {} : { crop: text(data.crop, 80).toLowerCase() }),
    ...(data.state === undefined ? {} : { state: text(data.state, 80).toLowerCase() }), ...(data.topic === undefined ? {} : { topic: text(data.topic, 80).toLowerCase() }),
    ...(data.publishedAfter === undefined ? {} : { publishedAfter: publication(data.publishedAfter) ?? undefined }) };
}
