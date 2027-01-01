import { encodeQRCode, type QRMatrix } from "../qr/encoder";
import type { ErrorCorrection } from "../qr/types";
import { isReadable } from "../scan/check";

export interface HalftoneOptions {
  data: string;
  imageSrc: string;
  strength: number;
  contrast: number;
  invert: boolean;
  errorCorrection?: ErrorCorrection;
}

export interface HalftoneResult {
  subcells: boolean[][];
  moduleCount: number;
  totalModules: number;
  text: string;
  strength: number;
}

const MARGIN_MODULES = 4;
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

function alignmentCenters(version: number): number[] {
  if (version === 1) {
    return [];
  }
  const count = Math.floor(version / 7) + 2;
  const size = 17 + 4 * version;
  const step = version === 32 ? 26 : Math.ceil((size - 13) / (count * 2 - 2)) * 2;
  const centers = [6];
  for (let position = size - 7; centers.length < count; position -= step) {
    centers.splice(1, 0, position);
  }
  return centers;
}

function reservedModule(row: number, column: number, n: number, version: number): boolean {
  if (
    (row < 8 && column < 8) ||
    (row < 8 && column >= n - 8) ||
    (row >= n - 8 && column < 8) ||
    row === 6 ||
    column === 6 ||
    row === 8 ||
    column === 8
  ) {
    return true;
  }
  const centers = alignmentCenters(version);
  for (const cy of centers) {
    for (const cx of centers) {
      const overlapsFinder =
        (cx === 6 && cy === 6) || (cx === 6 && cy === n - 7) || (cx === n - 7 && cy === 6);
      if (overlapsFinder) {
        continue;
      }
      if (Math.abs(row - cy) <= 2 && Math.abs(column - cx) <= 2) {
        return true;
      }
    }
  }
  if (version >= 7) {
    const inTopRight = row < 6 && column >= n - 11 && column < n - 8;
    const inBottomLeft = column < 6 && row >= n - 11 && row < n - 8;
    if (inTopRight || inBottomLeft) {
      return true;
    }
  }
  return false;
}

async function loadImageLuminance(imageSrc: string, side: number): Promise<Float32Array> {
  const image = new Image();
  image.src = imageSrc;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, side, side);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, side, side);
  const { data } = ctx.getImageData(0, 0, side, side);
  const luminance = new Float32Array(side * side);
  for (let index = 0; index < side * side; index += 1) {
    const offset = index * 4;
    luminance[index] = (0.2126 * data[offset] + 0.7152 * data[offset + 1] + 0.0722 * data[offset + 2]) / 255;
  }
  return luminance;
}

function buildSubcells(
  matrix: QRMatrix,
  luminance: Float32Array,
  strength: number,
  contrast: number,
  invert: boolean,
): boolean[][] {
  const n = matrix.length;
  const version = (n - 17) / 4;
  const totalModules = n + MARGIN_MODULES * 2;
  const side = totalModules * 3;
  const margin = MARGIN_MODULES * 3;
  const subcells: boolean[][] = Array.from({ length: side }, () => new Array<boolean>(side).fill(false));
  const factor = 0.6 + Math.max(0, Math.min(100, contrast)) / 100 * 1.4;
  const s = Math.max(0, Math.min(1, strength));
  for (let row = 0; row < n; row += 1) {
    for (let column = 0; column < n; column += 1) {
      const darkModule = matrix[row][column];
      const reserved = reservedModule(row, column, n, version);
      for (let sy = 0; sy < 3; sy += 1) {
        for (let sx = 0; sx < 3; sx += 1) {
          let dark: boolean;
          if (reserved) {
            dark = darkModule;
          } else if (sx === 1 && sy === 1) {
            dark = darkModule;
          } else {
            const pixelIndex = (row * 3 + sy) * (n * 3) + (column * 3 + sx);
            const raw = luminance[pixelIndex] ?? 1;
            const adjusted = Math.max(0, Math.min(1, (raw - 0.5) * factor + 0.5));
            const imageDark = invert ? adjusted > 0.5 : adjusted < 0.5;
            const base = darkModule ? 1 : 0;
            const density = (1 - s) * base + s * (imageDark ? 1 : 0);
            const threshold = (BAYER4[(row * 3 + sy) % 4][(column * 3 + sx) % 4] + 0.5) / 16;
            dark = density > threshold;
          }
          subcells[margin + row * 3 + sy][margin + column * 3 + sx] = dark;
        }
      }
    }
  }
  return subcells;
}

export function renderHalftoneSvg(
  subcells: boolean[][],
  foreground: string,
  background: string,
  size: number,
): string {
  const side = subcells.length;
  const runs: string[] = [];
  for (let row = 0; row < side; row += 1) {
    let start = -1;
    for (let column = 0; column <= side; column += 1) {
      const dark = column < side && subcells[row][column];
      if (dark && start < 0) {
        start = column;
      } else if (!dark && start >= 0) {
        runs.push(`<rect x="${start}" y="${row}" width="${column - start}" height="1"/>`);
        start = -1;
      }
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${side} ${side}" role="img" aria-label="Photo halftone QR code" shape-rendering="crispEdges">` +
    `<title>Photo halftone QR code</title>` +
    `<rect x="0" y="0" width="${side}" height="${side}" fill="${escapeXml(background)}"/>` +
    `<g fill="${escapeXml(foreground)}">${runs.join("")}</g>` +
    `</svg>`
  );
}

export async function generateHalftone(options: HalftoneOptions): Promise<HalftoneResult> {
  const text = options.data;
  if (!text.trim()) {
    throw new Error("Paste content and I'll draw it.");
  }
  if (!options.imageSrc) {
    throw new Error("Upload an image for Photo Halftone.");
  }
  const matrix = encodeQRCode(text, options.errorCorrection ?? "H");
  const n = matrix.length;
  const totalModules = n + MARGIN_MODULES * 2;
  const luminance = await loadImageLuminance(options.imageSrc, n * 3);
  const requested = Math.max(0, Math.min(1, options.strength / 100));
  const candidates = [requested, requested * 0.75, requested * 0.5, requested * 0.25, 0].filter(
    (value, index, values) => values.findIndex((other) => Math.abs(other - value) < 0.001) === index,
  );
  let lastSubcells: boolean[][] | null = null;
  for (const strength of candidates) {
    const subcells = buildSubcells(matrix, luminance, strength, options.contrast, options.invert);
    lastSubcells = subcells;
    const svg = renderHalftoneSvg(subcells, "#000000", "#ffffff", totalModules * 10);
    if (await isReadable(svg, totalModules, text)) {
      return {
        subcells,
        moduleCount: n,
        totalModules,
        text,
        strength,
      };
    }
  }
  if (lastSubcells) {
    throw new Error(
      "Couldn't make a scannable Photo Halftone from this image. Try another image or switch to another variant.",
    );
  }
  throw new Error("Unable to build Photo Halftone.");
}
