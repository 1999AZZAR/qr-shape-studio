import { QUIET, fits, search, toSVG, versionFor, writable } from "./engine/index.js";
import type { Art, Look, SearchJob } from "./engine/index.js";
import { isReadable } from "../scan/check";

export const ART_INKS = [
  { name: "Black", value: "#000000" },
  { name: "Blue", value: "#1c3aa9" },
  { name: "Red", value: "#a81c14" },
  { name: "Green", value: "#0d5a36" },
  { name: "Purple", value: "#5a2391" },
] as const;

const BUDGET: Record<Look, { first: number; rush: number }> = {
  doodle: { first: 4500, rush: 4000 },
  icons: { first: 2200, rush: 1500 },
};

export const ART_ROUNDS = 3;
// Only a guard against a hung worker: the search bounds its own running time, and a slow device needs the room.
const WORKER_HANG_FACTOR = 3;
const WORKER_HANG_BUFFER_MS = 15_000;

export interface ArtProgress {
  round: number;
  rounds: number;
}

export interface GeneratedArt {
  art: Art;
  text: string;
  message: string;
  look: Look;
  modules: number;
}

export interface LetteringWords {
  top: string;
  mid: string;
  bot: string;
}

export interface LetteringOptions extends LetteringWords {
  underline?: boolean;
  doodles?: boolean;
}

export interface GenerateArtOptions {
  text: string;
  message?: string;
  look: Look;
  mechanism?: "marker" | "lettering";
  lettering?: LetteringOptions;
  signal?: AbortSignal;
  onProgress?: (progress: ArtProgress) => void;
}

/** "example.com/x" is meant as a link, so give it a scheme phones will open. */
export function normalizeQRText(raw: string): string {
  const trimmed = raw.trim();
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#].*)?$/i.test(trimmed) ? `https://${trimmed}` : trimmed;
}

export function hostOf(text: string): string {
  try {
    return new URL(text).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Phrases suggested for the hand-lettered mechanism, written from the link. */
export function defaultLetteringWords(text: string): LetteringWords {
  const normalized = normalizeQRText(text);
  const host = hostOf(normalized);
  const big = host.length > 13 || normalized.length > 25;
  const top = big ? "HI THERE\nSCAN ME" : "Hi!\nSCAN\nME";
  let mid: string;
  if (host) {
    mid = `come visit\n${host}`;
  } else {
    const words = normalized.split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      if (line && `${line} ${word}`.length > 14) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) lines.push(line);
    mid = lines.slice(0, 3).join("\n") || "scan me";
  }
  const bot = big ? "have fun\nsee you" : "have\nfun";
  return { top, mid, bot };
}

export function defaultMessage(text: string, look: Look): string {
  if (look === "icons") {
    return "Hi!";
  }
  const host = hostOf(text);
  return host && writable(host) === host && host.length <= 30 ? `hi! visit ${host}` : "hi! scan me";
}

export function canDraw(text: string, look: Look): boolean {
  return look === "icons" ? versionFor(text) !== null : fits(text, 5);
}

export function modulesOf(art: Art): number {
  return art.size + (art.style === "icons" ? art.quiet : QUIET) * 2;
}

export function renderArtSvg(art: Art, ink: string, size: number, fill?: string): string {
  return toSVG(art, ink, fill).replace("<svg ", `<svg width="${size}" height="${size}" `);
}

let workers: Worker[] | null = null;
let jobCounter = 1;

function getWorkers(): Worker[] {
  if (workers) {
    return workers;
  }
  if (typeof Worker === "undefined" || typeof navigator === "undefined") {
    workers = [];
    return workers;
  }
  try {
    const count = Math.min(6, Math.max(2, navigator.hardwareConcurrency || 4));
    workers = Array.from(
      { length: count },
      () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
    );
  } catch {
    workers = [];
  }
  return workers;
}

async function searchInline(job: SearchJob, signal?: AbortSignal): Promise<Art[]> {
  if (signal?.aborted) {
    return [];
  }
  return search(
    job,
    () => !signal?.aborted,
    () => Boolean(signal?.aborted),
  );
}

function searchPages(job: SearchJob, signal?: AbortSignal): Promise<Art[]> {
  if (signal?.aborted) {
    return Promise.resolve([]);
  }
  const pool = getWorkers();
  if (!pool.length) {
    return searchInline(job, signal);
  }
  const id = jobCounter++;
  return new Promise<Art[]>((resolve) => {
    const pages: Art[] = [];
    let remaining = pool.length;
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cleanup: Array<() => void> = [];

    const finish = () => {
      if (done) {
        return;
      }
      done = true;
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      signal?.removeEventListener("abort", onAbort);
      cleanup.forEach((remove) => remove());
      resolve(pages);
    };

    function onAbort() {
      const cancelId = jobCounter++;
      for (const worker of workers ?? []) {
        worker.postMessage({ id: cancelId, cancel: true });
      }
      pages.length = 0;
      finish();
    }

    signal?.addEventListener("abort", onAbort, { once: true });

    for (const worker of pool) {
      let settled = false;
      const settle = (found: Art[]) => {
        if (settled) {
          return;
        }
        settled = true;
        pages.push(...found);
        remaining -= 1;
        if (remaining === 0) {
          finish();
        }
      };
      const onMessage = (event: MessageEvent<{ id: number; pages?: Art[] }>) => {
        if (event.data?.id === id) {
          settle(event.data.pages ?? []);
        }
      };
      const onError = () => {
        if (workers) {
          workers = workers.filter((candidate) => candidate !== worker);
        }
        worker.terminate();
        settle([]);
      };
      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", onError, { once: true });
      cleanup.push(() => {
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onError);
      });
      worker.postMessage({ id, job });
    }

    timer = setTimeout(finish, job.ms * WORKER_HANG_FACTOR + WORKER_HANG_BUFFER_MS);
  });
}

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

export async function generateArt({
  text: rawText,
  message: rawMessage = "",
  look,
  mechanism = "marker",
  lettering: rawLettering,
  signal,
  onProgress,
}: GenerateArtOptions): Promise<GeneratedArt> {
  const text = normalizeQRText(rawText);
  if (!text) {
    throw new Error("Enter a link or some text to generate a QR code.");
  }
  if (!canDraw(text, look)) {
    throw new Error(
      look === "icons"
        ? "That content is too long for Icons. Try shorter content or another variant."
        : versionFor(text) !== null
          ? "That content is too long to doodle. Try Icons or a shorter link."
          : "That content is too long to doodle. Try a shorter link.",
    );
  }

  const lettered = look === "doodle" && mechanism === "lettering";
  const suggested = defaultLetteringWords(text);
  const lettering = lettered
    ? {
        top: rawLettering?.top?.trim() || suggested.top,
        mid: rawLettering?.mid?.trim() || suggested.mid,
        bot: rawLettering?.bot?.trim() || suggested.bot,
        underline: rawLettering?.underline !== false,
        doodles: rawLettering?.doodles !== false,
      }
    : undefined;
  const message = lettered ? "" : writable(rawMessage.trim()) || defaultMessage(text, look);
  const userProvidedMessage = lettered
    ? Boolean(rawLettering?.top.trim() || rawLettering?.mid.trim() || rawLettering?.bot.trim())
    : rawMessage.trim().length > 0;
  let fallbackPage: { art: Art; modules: number } | null = null;

  for (let round = 0; round < ART_ROUNDS; round += 1) {
    if (signal?.aborted) {
      throw abortError();
    }
    onProgress?.({ round: round + 1, rounds: ART_ROUNDS });
    const budget = BUDGET[look];
    const job: SearchJob = {
      text,
      message,
      look,
      mechanism: lettered ? "lettering" : undefined,
      lettering,
      ms: round === 0 ? budget.first : budget.rush,
      rush: budget.rush,
    };
    const pages = await searchPages(job, signal);
    if (signal?.aborted) {
      throw abortError();
    }
    pages.sort((a, b) => a.score - b.score);
    for (const art of pages) {
      if (signal?.aborted) {
        throw abortError();
      }
      const modules = modulesOf(art);
      let scansInEveryInk = true;
      let blackPassed = false;
      for (const ink of ART_INKS) {
        if (signal?.aborted) {
          throw abortError();
        }
        const svg = renderArtSvg(art, ink.value, modules * 10);
        const ok = await isReadable(svg, modules, text, () => Boolean(signal?.aborted));
        if (ink.value === "#000000" && ok) {
          blackPassed = true;
        }
        if (!ok) {
          scansInEveryInk = false;
          break;
        }
      }
      if (scansInEveryInk) {
        return { art, text, message, look, modules };
      }
      if (blackPassed && !fallbackPage) {
        fallbackPage = { art, modules };
      }
    }
  }

  if (signal?.aborted) {
    throw abortError();
  }
  if (fallbackPage) {
    return { art: fallbackPage.art, text, message, look, modules: fallbackPage.modules };
  }

  throw new Error(
    userProvidedMessage
      ? "Couldn't get that one to scan. Shuffle to try again, or use a shorter message."
      : "Couldn't get that one to scan. Shuffle to try again.",
  );
}
