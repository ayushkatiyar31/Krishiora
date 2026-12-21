import { readConfig } from "../../config/env.ts";
import { readRagConfig } from "../../config/rag.ts";
import { connectDatabase, disconnectDatabase } from "../../config/database.ts";
import { KnowledgeChunk } from "./model.ts";
export function atlasIndexDefinition(dimensions: number) {
  return { fields: [
    { type: "vector", path: "embedding", numDimensions: dimensions, similarity: "cosine" },
    ...["space", "safety", "language", "crops", "states", "topic"].map((path) => ({ type: "filter", path })),
  ] };
}
// Explicit operator command: additive only; never drops or rewrites an existing index.
if (import.meta.main) {
  try {
    const database = readConfig(process.env), config = readRagConfig(process.env);
    await connectDatabase(database.mongoUri);
    const existing = await KnowledgeChunk.collection.listSearchIndexes(config.index).toArray();
    const definition = atlasIndexDefinition(config.dimensions);
    if (existing.length) {
      const current = existing[0] as { latestDefinition?: { fields?: unknown } };
      const fields = current.latestDefinition?.fields;
      if (JSON.stringify(fields) !== JSON.stringify(definition.fields)) throw Error("Existing search index differs; review manually");
      console.info("RAG search index already exists; verify deployment reports READY");
    } else {
      await KnowledgeChunk.collection.createSearchIndex({ name: config.index, type: "vectorSearch", definition });
      console.info("RAG search index creation requested; verify READY before enabling queries");
    }
  } catch { console.error("RAG_INDEX_SETUP_FAILED"); process.exitCode = 1; }
  finally { await disconnectDatabase(); }
}
