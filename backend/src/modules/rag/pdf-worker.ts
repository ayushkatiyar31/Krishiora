import { parentPort, workerData } from "node:worker_threads";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
// Parser runs without a network fetch and without executing embedded PDF JavaScript.
try {
  const task = getDocument({ data: new Uint8Array(workerData as Uint8Array), useSystemFonts: false, disableFontFace: true, enableXfa: false, useWorkerFetch: false, verbosity: 0 });
  const pdf = await task.promise;
  if (pdf.numPages > 100) throw Error();
  const pages: { page: number; text: string }[] = []; let length = 0;
  try {
    for (let page = 1; page <= pdf.numPages; page++) {
      const data = await (await pdf.getPage(page)).getTextContent();
      const text = data.items.map((item) => "str" in item ? item.str : "").join(" ");
      length += text.length; if (length > 128000) throw Error();
      pages.push({ page, text });
    }
  } finally { await task.destroy(); }
  parentPort?.postMessage({ pages });
} catch { parentPort?.postMessage({ error: "RAG_EXTRACTION_FAILED" }); }
