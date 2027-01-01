import { fits, solve } from "../doodle/engine/index.js";

export type PixelDetail = "low" | "medium" | "high";

export interface QArtOptions {
  data: string;
  imageSrc: string;
  detail: PixelDetail;
  contrast: number;
  invert: boolean;
}

export interface QArtResult {
  matrix: boolean[][];
  text: string;
  version: number;
}

const DETAIL_VERSION: Record<PixelDetail, number> = { low: 5, medium: 9, high: 13 };
const MIN_VERSION = 1;
const MAX_VERSION = 13;

function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

async function imageToTarget(imageSrc: string, n: number, contrast: number, invert: boolean): Promise<boolean[][]> {
  const image = new Image();
  image.src = imageSrc;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, n, n);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, n, n);
  const { data } = ctx.getImageData(0, 0, n, n);
  const factor = 0.6 + Math.max(0, Math.min(100, contrast)) / 100 * 1.4;
  const target: boolean[][] = [];
  for (let y = 0; y < n; y += 1) {
    const row: boolean[] = [];
    for (let x = 0; x < n; x += 1) {
      const offset = (y * n + x) * 4;
      const luminance = (0.2126 * data[offset] + 0.7152 * data[offset + 1] + 0.0722 * data[offset + 2]) / 255;
      const adjusted = (luminance - 0.5) * factor + 0.5;
      const dark = adjusted < 0.5;
      row.push(invert ? !dark : dark);
    }
    target.push(row);
  }
  return target;
}

function versionForText(text: string): number | null {
  for (let version = MIN_VERSION; version <= MAX_VERSION; version += 1) {
    if (fits(text, version)) {
      return version;
    }
  }
  return null;
}

export async function generateQArt({ data, imageSrc, detail, contrast, invert }: QArtOptions): Promise<QArtResult> {
  const text = data;
  if (!text.trim()) {
    throw new Error("Paste content and I'll draw it.");
  }
  if (!imageSrc) {
    throw new Error("Upload an image to build Pixel Art.");
  }
  const minimum = versionForText(text);
  if (minimum === null) {
    throw new Error("Content is too long for Pixel Art (max QR version 13). Try shorter content or another variant.");
  }
  const requested = DETAIL_VERSION[detail] ?? 9;
  const version = Math.max(minimum, requested);
  if (!fits(text, version)) {
    throw new Error("Content is too long for this Pixel Art detail level.");
  }
  const n = 17 + 4 * version;
  const target = await imageToTarget(imageSrc, n, contrast, invert);
  const weight = Array.from({ length: n }, () => new Array<number>(n).fill(1));
  const result = solve({
    text,
    version,
    target: target.map((row) => row.map((cell) => (cell ? 1 : 0))),
    weight,
    spend: 0,
    worth: 0,
    passes: 0,
  });
  return {
    matrix: result.matrix.map((row) => row.map(Boolean)),
    text,
    version,
  };
}

export function renderQArtSvg(
  matrix: boolean[][],
  foreground: string,
  background: string,
  size: number,
): string {
  const n = matrix.length;
  const margin = 4;
  const side = n + margin * 2;
  const runs: string[] = [];
  for (let row = 0; row < n; row += 1) {
    let start = -1;
    for (let column = 0; column <= n; column += 1) {
      const dark = column < n && matrix[row][column];
      if (dark && start < 0) {
        start = column;
      } else if (!dark && start >= 0) {
        runs.push(
          `<rect x="${margin + start}" y="${margin + row}" width="${column - start}" height="1"/>`,
        );
        start = -1;
      }
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${side} ${side}" role="img" aria-label="Pixel art QR code" shape-rendering="crispEdges">` +
    `<title>Pixel art QR code</title>` +
    `<rect x="0" y="0" width="${side}" height="${side}" fill="${escapeXml(background)}"/>` +
    `<g fill="${escapeXml(foreground)}">${runs.join("")}</g>` +
    `</svg>`
  );
}
