export type Language = "hi" | "en";
export type Topic = "PLATFORM_HELP" | "RECORD_TERMS";
export type ModelAnswer = { language: Language; kind: "EDUCATIONAL" | "CLARIFICATION" | "ABSTAIN"; explanation: string };
export type Usage = { inputTokens: number; outputTokens: number } | null;
export type Answer = {
  language: Language; status: ModelAnswer["kind"] | "EXPERT_REQUIRED" | "REFUSED";
  explanation: string; verification: "UNVERIFIED" | "PLATFORM_POLICY";
  disclaimer: string; promptVersion: string;
};
export type ModelRequest = {
  system: string; messages: { role: "user" | "assistant"; content: string }[];
  language: Language; maxOutputTokens: number; signal: AbortSignal;
};
export interface LlmProvider {
  readonly kind: "external" | "test";
  readonly name: string;
  readonly model: string;
  generate(request: ModelRequest): Promise<{ output: unknown; usage: Usage }>;
}
