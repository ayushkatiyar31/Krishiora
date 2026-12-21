import type { SaathiConfig } from "../../config/saathi.ts";
import { AppError } from "../../utils/errors.ts";
import { responseSchema } from "./prompts.ts";
import type { LlmProvider, ModelRequest, Usage } from "./types.ts";
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new AppError("SAATHI_INVALID_RESPONSE");
  return value as Record<string, unknown>;
}
export function readUsage(value: unknown): Usage {
  if (value === undefined || value === null) return null;
  const data = record(value);
  const input = data.input_tokens, output = data.output_tokens;
  if (typeof input !== "number" || typeof output !== "number" || ![input, output].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 5000000)) throw new AppError("SAATHI_INVALID_RESPONSE");
  return { inputTokens: input, outputTokens: output };
}
export class OpenAiProvider implements LlmProvider {
  readonly kind = "external" as const;
  readonly name = "openai";
  readonly model: string;
  private readonly config: SaathiConfig;
  private readonly transport: typeof fetch;
  constructor(config: SaathiConfig, transport: typeof fetch = fetch) { this.model = config.model; this.config = config; this.transport = transport; }
  async generate(request: ModelRequest) {
    const response = await this.transport("https://api.openai.com/v1/responses", {
      method: "POST", redirect: "error", signal: request.signal,
      headers: { Authorization: `Bearer ${this.config.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: this.model, store: false, instructions: request.system, input: request.messages,
        max_output_tokens: request.maxOutputTokens, text: { format: { type: "json_schema", name: "saathi_answer", strict: true, schema: request.schema ?? responseSchema } } }),
    });
    if (response.status === 429) throw new AppError("SAATHI_PROVIDER_RATE_LIMITED", 60);
    if (!response.ok || !response.body) throw new AppError("SAATHI_PROVIDER_UNAVAILABLE");
    const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.byteLength;
        if (size > 65536) { await reader.cancel(); throw new AppError("SAATHI_INVALID_RESPONSE"); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    let body: Record<string, unknown>;
    try { body = record(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { throw new AppError("SAATHI_INVALID_RESPONSE"); }
    const usage = readUsage(body.usage);
    // Refusals, incomplete responses and non-text outputs are not treated as answers.
    if (body.status !== "completed" || !Array.isArray(body.output)) return { output: null, usage };
    const texts: string[] = [];
    for (const value of body.output) {
      const item = record(value);
      if (item.type !== "message" || item.role !== "assistant" || !Array.isArray(item.content)) continue;
      for (const content of item.content) {
        const part = record(content);
        if (part.type === "refusal") return { output: null, usage };
        if (part.type === "output_text" && typeof part.text === "string") texts.push(part.text);
      }
    }
    if (texts.length !== 1) return { output: null, usage };
    try { return { output: JSON.parse(texts[0]!), usage }; } catch { return { output: null, usage }; }
  }
}
export function selectLlmProvider(config: SaathiConfig): LlmProvider | undefined {
  return config.provider === "openai" ? new OpenAiProvider(config) : undefined;
}
