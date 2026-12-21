import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
// Bind ciphertext to owner and conversation; swapping another record cannot decrypt it.
export function encrypt(value: string, key: string, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(".");
}
export function decrypt(value: string, key: string, context: string) {
  const [iv, tag, data] = value.split(".").map((part) => Buffer.from(part, "base64url"));
  if (!iv || !tag || !data) throw Error("SAATHI_STORAGE_UNAVAILABLE");
  const cipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  cipher.setAAD(Buffer.from(context)); cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8");
}
export function redact(value: string) {
  return value.normalize("NFKC")
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "[private link removed]")
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email removed]")
    .replace(/(?:\+?\d[\d ()-]*){7,}/g, "[number removed]")
    .replace(/\b(?:sk-|Bearer\s+)[a-z0-9_.-]+/gi, "[secret removed]")
    .replace(/-?\d{1,3}\.\d+\s*[,;]\s*-?\d{1,3}\.\d+/g, "[coordinates removed]");
}
