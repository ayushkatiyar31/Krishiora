import { AppError } from "../../utils/errors.ts";
export async function bounded<T>(work: (signal: AbortSignal) => Promise<T>, milliseconds: number, parent?: AbortSignal): Promise<T> {
  const controller = new AbortController(); let timer: NodeJS.Timeout | undefined;
  let onAbort: (() => void) | undefined;
  try {
    return await Promise.race([
      new Promise<never>((_resolve, reject) => {
        onAbort = () => { controller.abort(); reject(new AppError("RAG_PROVIDER_TIMEOUT")); };
        if (parent?.aborted) return onAbort();
        parent?.addEventListener("abort", onAbort, { once: true });
        timer = setTimeout(onAbort, milliseconds);
      }),
      Promise.resolve().then(() => { if (controller.signal.aborted) throw new AppError("RAG_PROVIDER_TIMEOUT"); return work(controller.signal); }),
    ]);
  } finally { clearTimeout(timer); if (onAbort) parent?.removeEventListener("abort", onAbort); }
}
