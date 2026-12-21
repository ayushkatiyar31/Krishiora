import { createHmac, randomUUID } from "node:crypto";
import type { SaathiConfig } from "../../config/saathi.ts";
import type { AuthConfig } from "../../config/auth.ts";
import { AppError, databaseError } from "../../utils/errors.ts";
import { limit } from "../auth/security.ts";
import * as repository from "./repository.ts";
import { refusal, validateOutput } from "./safety.ts";
import { redact } from "./privacy.ts";
import { promptVersion, systemPrompt } from "./prompts.ts";
import type { LlmProvider, Usage, ModelRequest } from "./types.ts";
import type { parseMessage } from "./validation.ts";
import type { RagRuntime } from "../rag/runtime.ts";
import { ragPromptVersion } from "../rag/runtime.ts";
import { parseFilters } from "../rag/validation.ts";
import { createContextService, confirmContext, personalize, recordsOnly, type ContextDependencies } from "./context/service.ts";
export type SaathiDependencies = { config: SaathiConfig; provider?: LlmProvider; rag?: RagRuntime; context?: ContextDependencies };
export function createSaathiService(auth: AuthConfig, dependencies?: SaathiDependencies) {
  if (auth.production && dependencies?.provider?.kind === "test") throw Error("Test LLM providers are forbidden in production");
  let active = 0;
  const contextService = createContextService(dependencies?.context);
  function configuration() {
    if (!dependencies?.config.storageKey) throw new AppError("SAATHI_UNAVAILABLE");
    return dependencies.config;
  }
  return {
    config: configuration,
    async send(owner: string, id: string, input: ReturnType<typeof parseMessage>, confirmAccess: () => Promise<void>) {
      const c = configuration();
      const conversation = await repository.readConversation(owner, id, c.storageKey);
      if (conversation.language !== input.language) throw new AppError("VALIDATION_FAILED");
      const fingerprint = createHmac("sha256", c.storageKey).update(JSON.stringify({ id, ...input })).digest("hex");
      const existing = await repository.findOperation(owner, input.requestId);
      if (existing) {
        if (existing.fingerprint !== fingerprint || String(existing.conversationId) !== id) throw new AppError("SAATHI_REQUEST_CONFLICT");
        if (existing.status !== "SUCCEEDED") throw new AppError(existing.status === "PROCESSING" ? "SAATHI_REQUEST_IN_PROGRESS" : "SAATHI_REQUEST_FAILED");
        const previous = conversation.turns.find((turn) => turn.requestId === input.requestId);
        if (!previous) throw new AppError("SAATHI_REQUEST_CONFLICT");
        if (previous.response.context) await confirmContext(owner, previous.response.context);
        if (previous.response.citations?.length) {
          if (!dependencies?.rag) throw new AppError("RAG_UNAVAILABLE");
          await dependencies.rag.confirm(previous.response.citations);
        }
        const { message: _message, ...result } = previous;
        void _message;
        return { ...result, replayed: true };
      }
      await limit(auth, "saathi-generation", owner, c.requestsPerHour);
      if (conversation.turns.length >= c.maxTurns) throw new AppError("SAATHI_CONVERSATION_FULL");
      if (active >= c.maxConcurrent) throw new AppError("SAATHI_BUSY", 5);
      active++;
      const lease = randomUUID(); let acquired = false; let reserved = false; let usage: Usage = null;
      try {
        const locked = await repository.acquire(owner, id, lease, c); acquired = true;
        if (locked.version !== conversation.version) throw new AppError("SAATHI_REQUEST_CONFLICT");
        const blocked = refusal(input.message, input.language);
        const provider = blocked ? undefined : dependencies?.provider;
        const useContext = input.topic === "FARM_CONTEXT";
        const useRag = input.topic === "AGRICULTURAL_KNOWLEDGE" || (useContext && Boolean(dependencies?.rag));
        if (!blocked && useRag && !dependencies?.rag) throw new AppError("RAG_UNAVAILABLE");
        if (!blocked && !useRag && !useContext && !provider) throw new AppError("SAATHI_UNAVAILABLE");
        const name = provider?.name ?? "platform-policy", model = provider?.model ?? "none";
        const policy = blocked?.promptVersion ?? (useContext ? "saathi-farm-context-1" : useRag ? ragPromptVersion : promptVersion);
        await repository.reserveOperation({ owner, conversationId: id, requestId: input.requestId, fingerprint, provider: name, model, promptVersion: policy }, c); reserved = true;
        let answer = blocked;
        if (!answer && (provider || useRag || useContext)) {
          const messages: ModelRequest["messages"] = conversation.turns.filter((turn) => !turn.response.citations?.length && !turn.response.context).slice(-3).flatMap((turn) => [
            { role: "user" as const, content: turn.message }, { role: "assistant" as const, content: JSON.stringify(turn.response) },
          ]);
          messages.push({ role: "user", content: redact(input.message) });
          const system = systemPrompt(input.language, input.topic);
          if (Buffer.byteLength(system + JSON.stringify(messages)) > 24000) throw new AppError("SAATHI_CONTEXT_LIMIT");
          const controller = new AbortController(); let timer: NodeJS.Timeout | undefined;
          try {
            const call = async () => {
              await confirmAccess();
              await repository.confirmProcessingConsent(owner, id, lease);
              if (useContext) {
                const filters = parseFilters(input.filters);
                if (filters.language && filters.language !== input.language) throw new AppError("VALIDATION_FAILED");
                const context = await contextService.select(owner, input.message, input.language, input.personalization!, c.contextTokens, controller.signal);
                let result: Awaited<ReturnType<RagRuntime["generate"]>>;
                if (useRag && context.facts.length) {
                  await limit(auth, "rag-retrieval", owner, 30);
                  result = await dependencies!.rag!.generate(input.message, input.language, filters, provider, c.maxOutputTokens, controller.signal, context.facts.map((f) => ({ id: f.id, category: f.category, text: f.text })), async () => { await confirmAccess(); await repository.confirmProcessingConsent(owner, id, lease); await confirmContext(owner, context); });
                } else result = { answer: recordsOnly(input.language, useRag ? "NOT_QUERIED" : "NOT_CONFIGURED"), usage: null };
                return { ...result, answer: result.answer ? personalize(result.answer, context) : undefined };
              }
              if (useRag) {
                await limit(auth, "rag-retrieval", owner, 30);
                return dependencies!.rag!.generate(input.message, input.language, input.filters, provider, c.maxOutputTokens, controller.signal, undefined, async () => { await confirmAccess(); await repository.confirmProcessingConsent(owner, id, lease); });
              }
              const generated = await provider!.generate({ system, messages, language: input.language, maxOutputTokens: c.maxOutputTokens, signal: controller.signal });
              return { ...generated, answer: undefined, error: undefined };
            };
            const result = await Promise.race([
              call(),
              new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { controller.abort(); reject(new AppError("SAATHI_TIMEOUT")); }, c.timeoutMs); }),
            ]);
            const reported = result.usage == null ? null : { inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens };
            if (reported && ![reported.inputTokens, reported.outputTokens].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 5000000)) throw new AppError("SAATHI_INVALID_RESPONSE");
            usage = reported;
            if (usage && usage.outputTokens > c.maxOutputTokens) throw new AppError("SAATHI_INVALID_RESPONSE");
            if (result.error) throw result.error;
            answer = useRag || useContext ? result.answer ?? null : validateOutput("output" in result ? result.output : null, input.language);
          } catch (error) { throw error instanceof AppError ? error : new AppError("SAATHI_PROVIDER_UNAVAILABLE"); }
          finally { clearTimeout(timer); }
        }
        if (!answer) throw new AppError("SAATHI_INVALID_RESPONSE");
        await confirmAccess();
        if (answer.context) await confirmContext(owner, answer.context);
        if (answer.citations?.length) await dependencies!.rag!.confirm(answer.citations);
        const citations = answer.citations;
        const completed = await repository.complete(owner, id, lease, input.requestId, blocked ? "[blocked input]" : redact(input.message), answer, usage, name, model, c,
          citations?.length || answer.context ? async (session) => { if (answer.context) await confirmContext(owner, answer.context); if (citations?.length) await dependencies!.rag!.commitGuard(citations, session); } : undefined);
        if (answer.context) await confirmContext(owner, answer.context);
        return { ...completed, replayed: false };
      } catch (error) {
        const safe = databaseError(error);
        if (reserved) await repository.failOperation(owner, input.requestId, safe.code, usage).catch(() => console.error("SAATHI_USAGE_WRITE_FAILED"));
        throw safe;
      } finally {
        if (acquired) await repository.release(owner, id, lease).catch(() => console.error("SAATHI_LEASE_RELEASE_FAILED"));
        active--;
      }
    },
  };
}
