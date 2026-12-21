import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { pdfFixture } from "./rag.fixture.ts";
test("compiled RAG PDF extraction launches the JavaScript worker", { timeout: 20000 }, async () => {
  const moduleUrl = pathToFileURL(resolve("dist/modules/rag/extraction.js")).href;
  const compiled = await import(moduleUrl) as typeof import("../src/modules/rag/extraction.ts");
  const pages = await compiled.extract(pdfFixture(), "application/pdf");
  assert.match(pages[0]!.text, /Soil texture/);
  assert.equal(pages[0]!.page, 1);
});
