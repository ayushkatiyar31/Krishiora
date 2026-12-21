export type Language = "hi" | "en";
export type Topic = "PLATFORM_HELP" | "RECORD_TERMS" | "AGRICULTURAL_KNOWLEDGE" | "FARM_CONTEXT";
export type ModelAnswer = { language: Language; kind: "EDUCATIONAL" | "CLARIFICATION" | "ABSTAIN"; explanation: string };
export type Usage = { inputTokens: number; outputTokens: number } | null;
export type Answer = {
  language: Language; status: ModelAnswer["kind"] | "EXPERT_REQUIRED" | "REFUSED" | "GROUNDED" | "INSUFFICIENT_KNOWLEDGE" | "PERSONALIZED_RECORDS";
  explanation: string; verification: "UNVERIFIED" | "PLATFORM_POLICY" | "SOURCE_EXCERPT" | "RECORD_SNAPSHOT";
  disclaimer: string; promptVersion: string;
  citations?: import("../rag/types.ts").Citation[];
  retrieval?: { embeddingTokens: number | null; passages: number };
  context?: import("./context/types.ts").FarmContext;
  knowledge?: { status: "GROUNDED" | "INSUFFICIENT_KNOWLEDGE" | "NOT_CONFIGURED" | "NOT_QUERIED"; promptVersion?: string };
};
export type ModelRequest = {
  system: string; messages: { role: "user" | "assistant"; content: string }[];
  language: Language; maxOutputTokens: number; signal: AbortSignal;
  schema?: Record<string, unknown>;
};
export interface LlmProvider {
  readonly kind: "external" | "test";
  readonly name: string;
  readonly model: string;
  generate(request: ModelRequest): Promise<{ output: unknown; usage: Usage }>;
}
