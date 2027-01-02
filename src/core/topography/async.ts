import type { TopographyOptions, TopographyResult } from "./index";

interface WorkerReply {
  result?: TopographyResult;
  error?: string;
}

/** Runs the contour solver off the main thread; falls back to inline generation when workers are unavailable. */
export function generateTopographyAsync(
  options: TopographyOptions,
  signal?: AbortSignal,
): Promise<TopographyResult> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  if (typeof Worker === "undefined") {
    return import("./index").then(({ generateTopography }) => generateTopography(options));
  }
  return new Promise<TopographyResult>((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    let settled = false;
    const finish = (action: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      worker.terminate();
      signal?.removeEventListener("abort", onAbort);
      action();
    };
    const onAbort = () => finish(() => reject(new DOMException("Aborted", "AbortError")));
    signal?.addEventListener("abort", onAbort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if (data.error) {
        finish(() => reject(new Error(data.error)));
      } else if (data.result) {
        const result = data.result;
        finish(() => resolve(result));
      } else {
        finish(() => reject(new Error("Unable to build Topography")));
      }
    };
    worker.onerror = () => finish(() => reject(new Error("Unable to build Topography")));
    worker.postMessage({ job: options });
  });
}
