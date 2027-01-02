import { generateTopography, type TopographyOptions } from "./index";

interface TopographyRequest {
  job: TopographyOptions;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<TopographyRequest>) => void) | null;
  postMessage: (message: { result?: ReturnType<typeof generateTopography>; error?: string }) => void;
};

scope.onmessage = ({ data }: MessageEvent<TopographyRequest>) => {
  try {
    scope.postMessage({ result: generateTopography(data.job) });
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : "Unable to build Topography" });
  }
};
