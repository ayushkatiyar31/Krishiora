import type { CropHealthConfig } from "../../config/crop-health.ts";
import { readVisionResponse } from "./provider.ts";
import { assessmentPrompt, assessmentSchema } from "./assessment.policy.ts";
import type { AssessmentProvider, AssessmentRequest } from "./assessment.types.ts";
export class OpenAiAssessmentProvider implements AssessmentProvider {
  readonly kind = "external" as const;
  readonly name = "openai";
  readonly model: string;
  private readonly config: CropHealthConfig;
  private readonly transport: typeof fetch;
  constructor(config: CropHealthConfig, transport: typeof fetch = fetch) { this.config = config; this.model = config.model; this.transport = transport; }
  async assess(input: AssessmentRequest) {
    const response = await this.transport("https://api.openai.com/v1/responses", { method: "POST", redirect: "error", signal: input.signal, headers: { Authorization: `Bearer ${this.config.apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: this.model, store: false, instructions: assessmentPrompt, max_output_tokens: 1500, input: [{ role: "user", content: [{ type: "input_text", text: JSON.stringify({ language: input.language, crop: input.crop, facts: input.facts, imageOrder: "zero-based, in attachment order" }) }, ...input.images.map((image) => ({ type: "input_image", image_url: `data:image/jpeg;base64,${image.toString("base64")}`, detail: "auto" }))] }], text: { format: { type: "json_schema", name: "crop_health_findings", strict: true, schema: assessmentSchema } } }) });
    return readVisionResponse(response);
  }
}
export const selectAssessmentProvider = (c: CropHealthConfig) => c.provider === "openai" ? new OpenAiAssessmentProvider(c) : undefined;
