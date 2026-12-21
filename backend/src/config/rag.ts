export type RagConfig = ReturnType<typeof readRagConfig>;
export function readRagConfig(env: NodeJS.ProcessEnv) {
  if (env.RAG_ENABLED !== undefined && !["true", "false"].includes(env.RAG_ENABLED)) throw Error("Invalid RAG_ENABLED");
  const enabled = env.RAG_ENABLED === "true";
  const provider = env.RAG_EMBEDDING_PROVIDER ?? "disabled";
  const store = env.RAG_VECTOR_PROVIDER ?? "mongo-exact";
  if (!["disabled", "openai"].includes(provider) || !["mongo-exact", "atlas"].includes(store)) throw Error("Invalid RAG provider");
  const model = env.RAG_EMBEDDING_MODEL ?? "", key = env.RAG_EMBEDDING_API_KEY ?? "";
  if (enabled && (provider !== "openai" || !/^[\x21-\x7e]{20,512}$/.test(key) || !/^[A-Za-z0-9._:-]{1,100}$/.test(model) || env.RAG_EXTERNAL_PROCESSING_ENABLED !== "true")) throw Error("Configure RAG embedding provider, model, key and explicit external processing");
  const dimensions = Number(env.RAG_EMBEDDING_DIMENSIONS ?? "1536");
  if (!Number.isSafeInteger(dimensions) || dimensions < 2 || dimensions > 3072) throw Error("Invalid RAG_EMBEDDING_DIMENSIONS");
  const hosts = (env.RAG_SOURCE_HOSTS ?? "icar.org.in,www.icar.org.in,agritech.tnau.ac.in,agriwelfare.gov.in,www.icar-iior.org.in,desagri.gov.in").split(",").map((v) => v.trim().toLowerCase());
  if (!hosts.length || hosts.some((host) => !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(host) || /(?:localhost|\.local)$/.test(host))) throw Error("Configure exact trusted RAG_SOURCE_HOSTS");
  const index = env.RAG_ATLAS_INDEX ?? "rag_chunks_vector";
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(index)) throw Error("Invalid RAG_ATLAS_INDEX");
  const threshold = Number(env.RAG_MIN_SIMILARITY ?? "0.65");
  if (!Number.isFinite(threshold) || threshold < 0.1 || threshold > 1) throw Error("Invalid RAG_MIN_SIMILARITY");
  return { enabled, production: env.NODE_ENV === "production", provider: provider as "disabled" | "openai", store: store as "mongo-exact" | "atlas", model, key, dimensions, hosts, index,
    timeoutMs: 8000, threshold, maxCandidates: 2000, maxChunks: 128, contextCharacters: 8000 };
}
