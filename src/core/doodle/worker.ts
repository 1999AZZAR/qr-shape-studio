import { search } from "./engine/index.js";
import type { Art, Look } from "./engine/index.js";

interface WorkerJob {
  text: string;
  message: string;
  look: Look;
  ms: number;
  rush: number;
}

interface WorkerRequest {
  id: number;
  job?: WorkerJob;
  cancel?: boolean;
}

mountWorker();

function mountWorker(): void {
  const scope = self as unknown as {
    onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
    postMessage: (message: { id: number; pages: Art[] }) => void;
  };

  let latest = 0;

  scope.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
    if (data.cancel) {
      latest = data.id;
      return;
    }
    if (!data.job) {
      return;
    }
    const { id, job } = data;
    latest = id;
    const pages = await search(
      job,
      () => latest === id,
      () => latest !== id,
    );
    scope.postMessage({ id, pages });
  };
}
