import type { CropHealthConfig } from "../../config/crop-health.ts";
import { AppError } from "../../utils/errors.ts";
import { readUsage } from "../saathi/provider.ts";
import { visionPrompt, visionSchema } from "./prompts.ts";
import type { VisionProvider } from "./types.ts";
function object(value: unknown): Record<string, unknown> { if (!value || typeof value !== "object" || Array.isArray(value)) throw new AppError("CROP_HEALTH_UNSAFE_RESPONSE"); return value as Record<string, unknown>; }
// Transport foundation only. Runtime rejects external analysis until a validated release.
export class OpenAiVisionProvider implements VisionProvider {
  readonly kind = "external" as const;
  readonly name = "openai";
  readonly model: string;
  private readonly config: CropHealthConfig;
  private readonly transport: typeof fetch;
  constructor(config: CropHealthConfig, transport: typeof fetch = fetch) { this.config = config; this.model = config.model; this.transport = transport; }
  async analyze(input: Parameters<VisionProvider["analyze"]>[0]) {
    const response = await this.transport("https://api.openai.com/v1/responses", { method: "POST", redirect: "error", signal: input.signal, headers: { Authorization: `Bearer ${this.config.apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: this.model, store: false, instructions: visionPrompt, max_output_tokens: 768, input: [{ role: "user", content: [{ type: "input_text", text: JSON.stringify({ language: input.language, farmerReportedCrop: input.cropName }) }, { type: "input_image", image_url: `data:image/jpeg;base64,${input.image.toString("base64")}`, detail: "auto" }] }], text: { format: { type: "json_schema", name: "crop_visual_observations", strict: true, schema: visionSchema } } }) });
    return readVisionResponse(response);
  }
}
export async function readVisionResponse(response: Response) {
    if (response.status === 429) throw new AppError("RATE_LIMIT_EXCEEDED", 60);
    if (!response.ok || !response.body) throw new AppError("CROP_HEALTH_PROVIDER_UNAVAILABLE");
    const reader = response.body.getReader(), chunks: Uint8Array[] = []; let size = 0;
    try { while (true) { const next = await reader.read(); if (next.done) break; size += next.value.byteLength; if (size > 32768) { await reader.cancel(); throw new AppError("CROP_HEALTH_UNSAFE_RESPONSE"); } chunks.push(next.value); } } finally { reader.releaseLock(); }
    try {
      const body = object(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      const usage = readUsage(body.usage);
      if (body.status !== "completed" || !Array.isArray(body.output)) return { output: null, usage };
      const texts: string[] = [];
      for (const value of body.output) { const m = object(value); if (m.type !== "message" || m.role !== "assistant" || !Array.isArray(m.content)) continue; for (const part of m.content) { const p = object(part); if (p.type === "refusal") return { output: null, usage }; if (p.type === "output_text" && typeof p.text === "string") texts.push(p.text); } }
      return { output: texts.length === 1 ? JSON.parse(texts[0]!) as unknown : null, usage };
    } catch { throw new AppError("CROP_HEALTH_UNSAFE_RESPONSE"); }
}
export const selectVisionProvider = (config: CropHealthConfig) => config.provider === "openai" ? new OpenAiVisionProvider(config) : undefined;
