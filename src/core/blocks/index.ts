import QRCode from "qrcode";
import { alignmentCentres } from "../qr/svg";
import type { ErrorCorrection } from "../qr/types";
import { contrastRatio, parseHex } from "../scan/contrast";

export type BlockPalette = "signal" | "blueprint" | "earth" | "mono";
export type BlockLook = "weave" | "tiles";

export interface BlocksOptions {
  data: string;
  errorCorrection: ErrorCorrection;
  ink?: string;
  paper?: string;
  palette?: BlockPalette;
  look?: BlockLook;
  size?: number;
  margin?: number;
}

export interface BlocksResult {
  svg: string;
  text: string;
  modules: number;
  version: number;
  errorCorrection: ErrorCorrection;
  blocks: number;
  /** Error-correction codewords in the whole symbol, across all blocks. */
  errorCodewords: number;
}

/** Data-codeword colours, one per RS block (cycled); error-correction modules use a tint of the same hue. */
export const BLOCK_PALETTES: ReadonlyArray<{ id: BlockPalette; name: string; colors: readonly string[] }> = [
  { id: "signal", name: "Signal", colors: ["#b42318", "#9a3412", "#a21caf", "#7f1d1d"] },
  { id: "blueprint", name: "Blueprint", colors: ["#1e3a8a", "#0e7490", "#3730a3", "#075985"] },
  { id: "earth", name: "Earth", colors: ["#3f6212", "#166534", "#854d0e", "#713f12"] },
  { id: "mono", name: "Mono", colors: ["#111827", "#334155", "#1e293b", "#475569"] },
];

const MAX_VERSION = 10;
const TOO_LONG = `That content is too long for Blocks. Blocks supports QR versions 1-${MAX_VERSION}; shorten it or lower error correction.`;
const DEFAULT_INK = "#111827";
const DEFAULT_PAPER = "#ffffff";
const DEFAULT_SIZE = 1024;
const DEFAULT_MARGIN = 4;
const EC_TINT = 0.28;
const EC_TINT_STEP = 0.03;
const EC_MIN_CONTRAST = 4.5;
const LEVELS: readonly ErrorCorrection[] = ["L", "M", "Q", "H"];
const LOOKS: readonly BlockLook[] = ["weave", "tiles"];

// Indexed by version - 1; columns are L, M, Q, H (ISO/IEC 18004, table 9).
const TOTAL_CODEWORDS = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
const BLOCK_COUNTS = [
  [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 2, 2], [1, 2, 2, 4], [1, 2, 4, 4],
  [2, 4, 4, 4], [2, 4, 6, 5], [2, 4, 6, 6], [2, 5, 8, 8], [4, 5, 8, 8],
];
const EC_TOTALS = [
  [7, 10, 13, 17], [10, 16, 22, 28], [15, 26, 36, 44], [20, 36, 52, 64], [26, 48, 72, 88],
  [36, 64, 96, 112], [40, 72, 108, 130], [48, 88, 132, 156], [60, 110, 160, 192], [72, 130, 192, 224],
];

export type BlockModule =
  | { role: "function" }
  /** Bits left over after the last codeword. */
  | { role: "remainder" }
  | { role: "data" | "ec"; block: number; codeword: number; bit: number };

export interface BlocksLayout {
  size: number;
  blocks: number;
  errorCodewords: number;
  cells: BlockModule[][];
}

interface Codeword {
  role: "data" | "ec";
  block: number;
}

/** Block owning each codeword, in the interleaved order the symbol stores them. */
function interleavedCodewords(total: number, blocks: number, errorCodewords: number): Codeword[] {
  const dataTotal = total - errorCodewords;
  const shortLength = Math.floor(dataTotal / blocks);
  const firstLongBlock = blocks - (dataTotal % blocks);
  const order: Codeword[] = [];

  for (let index = 0; index <= shortLength; index += 1) {
    for (let block = 0; block < blocks; block += 1) {
      if (index < shortLength || block >= firstLongBlock) {
        order.push({ role: "data", block });
      }
    }
  }
  for (let index = 0; index < errorCodewords / blocks; index += 1) {
    for (let block = 0; block < blocks; block += 1) {
      order.push({ role: "ec", block });
    }
  }
  return order;
}

function functionMask(version: number): boolean[][] {
  const size = version * 4 + 17;
  const mask = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const reserve = (top: number, left: number, height: number, width: number) => {
    for (let row = top; row < top + height; row += 1) {
      mask[row].fill(true, left, left + width);
    }
  };

  // Finders with separators, plus the format strips (and dark module) that hug them.
  reserve(0, 0, 9, 9);
  reserve(0, size - 8, 9, 8);
  reserve(size - 8, 0, 8, 9);
  reserve(6, 0, 1, size);
  reserve(0, 6, size, 1);

  const centres = alignmentCentres(size);
  const last = size - 7;
  for (const row of centres) {
    for (const column of centres) {
      const onFinder = (row === 6 && (column === 6 || column === last)) || (row === last && column === 6);
      if (!onFinder) {
        reserve(row - 2, column - 2, 5, 5);
      }
    }
  }

  if (version >= 7) {
    reserve(0, size - 11, 6, 3);
    reserve(size - 11, 0, 3, 6);
  }
  return mask;
}

/** Role of every module in a version 1-10 symbol. */
export function blocksLayout(version: number, errorCorrection: ErrorCorrection): BlocksLayout {
  const level = LEVELS.indexOf(errorCorrection);
  if (!Number.isInteger(version) || version < 1 || version > MAX_VERSION || level < 0) {
    throw new Error(`Blocks supports versions 1-${MAX_VERSION} at error correction L, M, Q or H.`);
  }

  const blocks = BLOCK_COUNTS[version - 1][level];
  const errorCodewords = EC_TOTALS[version - 1][level];
  const order = interleavedCodewords(TOTAL_CODEWORDS[version - 1], blocks, errorCodewords);
  const reserved = functionMask(version);
  const size = reserved.length;
  const cells: BlockModule[][] = reserved.map((row) =>
    row.map((isFunction): BlockModule => ({ role: isFunction ? "function" : "remainder" })),
  );

  // Codeword bits snake up and down two-column strips from the right, skipping the vertical timing column.
  let bitIndex = 0;
  let upward = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) {
      right -= 1;
    }
    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step;
      for (const column of [right, right - 1]) {
        if (reserved[row][column]) {
          continue;
        }
        const codeword = bitIndex >> 3;
        if (codeword < order.length) {
          cells[row][column] = { ...order[codeword], codeword, bit: 7 - (bitIndex % 8) };
        }
        bitIndex += 1;
      }
    }
    upward = !upward;
  }

  return { size, blocks, errorCodewords, cells };
}

function mix(color: string, paper: string, amount: number): string {
  const from = parseHex(color)!;
  const to = parseHex(paper)!;
  const channel = (a: number, b: number) =>
    Math.round(a + (b - a) * amount)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(from.r, to.r)}${channel(from.g, to.g)}${channel(from.b, to.b)}`;
}

/** Lightest tint of a block colour that still stands clear of the paper for scanners. */
function errorCorrectionTint(color: string, paper: string): string {
  for (let amount = EC_TINT; amount > 0; amount -= EC_TINT_STEP) {
    const tint = mix(color, paper, amount);
    if (contrastRatio(tint, paper) >= EC_MIN_CONTRAST) {
      return tint;
    }
  }
  return color;
}

function requireHex(value: string, name: string): string {
  if (!parseHex(value)) {
    throw new Error(`Blocks ${name} must be a #rrggbb colour.`);
  }
  return value.toLowerCase();
}

function encode(data: string, errorCorrection: ErrorCorrection) {
  try {
    return QRCode.create(data, { errorCorrectionLevel: errorCorrection });
  } catch (error) {
    if (error instanceof Error && error.message.includes("too big")) {
      throw new Error(TOO_LONG);
    }
    throw error;
  }
}

interface ByteTrail {
  role: "data" | "ec";
  block: number;
  codeword: number;
  points: Array<[number, number]>;
}

function byteTrails(layout: BlocksLayout, margin: number): ByteTrail[] {
  const groups = new Map<
    string,
    { role: "data" | "ec"; block: number; codeword: number; bits: Array<[number, number, number]> }
  >();
  layout.cells.forEach((cells, row) => {
    cells.forEach((cell, column) => {
      if (cell.role !== "data" && cell.role !== "ec") return;
      const key = `${cell.role}:${cell.block}:${cell.codeword}`;
      let trail = groups.get(key);
      if (!trail) {
        trail = { role: cell.role, block: cell.block, codeword: cell.codeword, bits: [] };
        groups.set(key, trail);
      }
      trail.bits.push([margin + column + 0.5, margin + row + 0.5, cell.bit]);
    });
  });
  return Array.from(groups.values()).map(({ role, block, codeword, bits }) => ({
    role,
    block,
    codeword,
    // Bit 7 was written first, so reversing bit order reconstructs the zigzag trail.
    points: bits
      .slice()
      .sort((a, b) => b[2] - a[2])
      .map(([x, y]) => [x, y] as [number, number]),
  }));
}

function trailPath(points: Array<[number, number]>): string {
  if (!points.length) return "";
  return `M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}`;
}

const f = (value: number) => +value.toFixed(2);

function renderTiles(
  layout: BlocksLayout,
  qr: ReturnType<typeof encode>,
  ink: string,
  paper: string,
  colors: readonly string[],
  tints: string[],
  margin: number,
  total: number,
  size: number,
): string {
  const fillOf = (cell: BlockModule): string => {
    if (cell.role === "data") return colors[cell.block % colors.length];
    if (cell.role === "ec") return tints[cell.block % tints.length];
    return ink;
  };
  // Horizontal runs of one colour become one rect, grouped by fill.
  const groups = new Map<string, string[]>();
  layout.cells.forEach((cells, row) => {
    const fills = cells.map((cell, column) => (qr.modules.get(row, column) ? fillOf(cell) : null));
    let start = 0;
    for (let column = 1; column <= fills.length; column += 1) {
      const fill = fills[start];
      if (column < fills.length && fills[column] === fill) {
        continue;
      }
      if (fill) {
        const rects = groups.get(fill) ?? [];
        rects.push(`<rect x="${start + margin}" y="${row + margin}" width="${column - start}" height="1"/>`);
        groups.set(fill, rects);
      }
      start = column;
    }
  });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" role="img" aria-label="Generated QR code" shape-rendering="crispEdges">`,
    `<rect width="${total}" height="${total}" fill="${paper}"/>`,
    ...Array.from(groups, ([fill, rects]) => `<g fill="${fill}">${rects.join("")}</g>`),
    "</svg>",
  ].join("");
}

function renderWeave(
  layout: BlocksLayout,
  qr: ReturnType<typeof encode>,
  ink: string,
  paper: string,
  colors: readonly string[],
  tints: string[],
  margin: number,
  total: number,
  size: number,
): string {
  const trails = byteTrails(layout, margin);
  const pastel = (color: string) => mix(color, paper, 0.9);
  const ribbonEdge = (color: string) => mix(color, paper, 0.64);
  const ribbonData: string[] = [];
  const ribbonEc: string[] = [];
  for (const trail of trails) {
    const color = colors[trail.block % colors.length];
    const path = trailPath(trail.points);
    if (trail.role === "data") {
      ribbonData.push(
        `<path d="${path}" stroke="${pastel(color)}" stroke-width=".92" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
      );
    } else {
      ribbonEc.push(
        `<path d="${path}" stroke="${ribbonEdge(color)}" stroke-width=".94" stroke-linecap="round" stroke-linejoin="round" fill="none"/>` +
          `<path d="${path}" stroke="${pastel(color)}" stroke-width=".74" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
      );
    }
  }

  const sizeModules = layout.size;
  const finderBoxes: Array<[number, number, number]> = [
    [0, 0, 7],
    [sizeModules - 7, 0, 7],
    [0, sizeModules - 7, 7],
  ];
  const alignBoxes: Array<[number, number, number]> = [];
  const centres = alignmentCentres(sizeModules);
  for (const row of centres) {
    for (const col of centres) {
      const onFinder =
        (row === 6 && (col === 6 || col === sizeModules - 7)) ||
        (row === sizeModules - 7 && col === 6);
      if (!onFinder) alignBoxes.push([col - 2, row - 2, 5]);
    }
  }
  const specialBoxes = [...finderBoxes, ...alignBoxes];
  const inSpecial = (col: number, row: number) =>
    specialBoxes.some(([boxCol, boxRow, side]) => col >= boxCol && col < boxCol + side && row >= boxRow && row < boxRow + side);

  const tilesByFill = new Map<string, string[]>();
  const ecDiamondsByFill = new Map<string, string[]>();
  const inkRects: string[] = [];
  layout.cells.forEach((cells, row) => {
    cells.forEach((cell, column) => {
      if (!qr.modules.get(row, column)) return;
      const x = margin + column;
      const y = margin + row;
      if (inSpecial(column, row)) return;
      if (cell.role === "function" || cell.role === "remainder") {
        inkRects.push(`<rect x="${f(x + 0.03)}" y="${f(y + 0.03)}" width=".94" height=".94" rx=".16" ry=".16"/>`);
        return;
      }
      const color = colors[cell.block % colors.length];
      if (cell.role === "data") {
        const list = tilesByFill.get(color) ?? [];
        list.push(
          `<rect x="${f(x + 0.03)}" y="${f(y + 0.03)}" width=".94" height=".94" rx=".18" ry=".18"/>`,
        );
        tilesByFill.set(color, list);
        return;
      }
      const tint = tints[cell.block % tints.length];
      const list = tilesByFill.get(tint) ?? [];
      list.push(
        `<rect x="${f(x + 0.03)}" y="${f(y + 0.03)}" width=".94" height=".94" rx=".18" ry=".18"/>`,
      );
      tilesByFill.set(tint, list);
      const cx = x + 0.5;
      const cy = y + 0.5;
      const diamonds = ecDiamondsByFill.get(color) ?? [];
      diamonds.push(
        `<path d="M${f(cx)} ${f(cy - 0.3)}L${f(cx + 0.3)} ${f(cy)}L${f(cx)} ${f(cy + 0.3)}L${f(cx - 0.3)} ${f(cy)}Z"/>`,
      );
      ecDiamondsByFill.set(color, diamonds);
    });
  });

  const eyes: string[] = [];
  for (const [boxCol, boxRow, side] of specialBoxes) {
    const x = margin + boxCol;
    const y = margin + boxRow;
    const outer = side === 7 ? 0.9 : 0.65;
    const innerInset = side === 7 ? 1 : 1;
    const innerSide = side === 7 ? 5 : 3;
    const centreInset = side === 7 ? 2 : 2;
    const centreSide = side === 7 ? 3 : 1;
    eyes.push(
      `<rect x="${x}" y="${y}" width="${side}" height="${side}" fill="${paper}"/>` +
        `<rect x="${f(x + 0.04)}" y="${f(y + 0.04)}" width="${f(side - 0.08)}" height="${f(side - 0.08)}" rx="${outer}" fill="${ink}"/>` +
        `<rect x="${x + innerInset}" y="${y + innerInset}" width="${innerSide}" height="${innerSide}" rx="${side === 7 ? 0.6 : 0.35}" fill="${paper}"/>` +
        `<rect x="${x + centreInset}" y="${y + centreInset}" width="${centreSide}" height="${centreSide}" rx="${side === 7 ? 0.35 : 0.12}" fill="${ink}"/>`,
    );
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" role="img" aria-label="Generated QR code" shape-rendering="geometricPrecision">`,
    `<title>QR code woven from its data and error-correction blocks</title>`,
    `<rect width="${total}" height="${total}" fill="${paper}"/>`,
    `<g>${ribbonData.join("")}${ribbonEc.join("")}</g>`,
    ...Array.from(tilesByFill, ([fill, shapes]) => `<g fill="${fill}">${shapes.join("")}</g>`),
    ...Array.from(ecDiamondsByFill, ([fill, shapes]) => `<g fill="${fill}">${shapes.join("")}</g>`),
    `<g fill="${ink}">${inkRects.join("")}</g>`,
    `<g>${eyes.join("")}</g>`,
    "</svg>",
  ].join("");
}

export function generateBlocks(options: BlocksOptions): BlocksResult {
  const { data, errorCorrection, palette = "signal", look = "weave", size = DEFAULT_SIZE, margin = DEFAULT_MARGIN } = options;
  const ink = requireHex(options.ink ?? DEFAULT_INK, "ink");
  const paper = requireHex(options.paper ?? DEFAULT_PAPER, "paper");
  const colors = BLOCK_PALETTES.find(({ id }) => id === palette)?.colors;
  if (!colors) {
    throw new Error("Unknown Blocks palette.");
  }
  if (!LEVELS.includes(errorCorrection)) {
    throw new Error("Blocks error correction must be L, M, Q or H.");
  }
  if (!LOOKS.includes(look)) {
    throw new Error("Blocks look must be weave or tiles.");
  }
  if (!Number.isInteger(size) || size <= 0) {
    throw new Error("Blocks size must be a positive whole number of pixels.");
  }
  if (!Number.isInteger(margin) || margin < 0) {
    throw new Error("Blocks margin must be a whole number of modules, 0 or more.");
  }

  const qr = encode(data, errorCorrection);
  if (qr.version > MAX_VERSION) {
    throw new Error(TOO_LONG);
  }

  const layout = blocksLayout(qr.version, errorCorrection);
  const tints = colors.map((color) => errorCorrectionTint(color, paper));
  const total = layout.size + margin * 2;
  const svg =
    look === "tiles"
      ? renderTiles(layout, qr, ink, paper, colors, tints, margin, total, size)
      : renderWeave(layout, qr, ink, paper, colors, tints, margin, total, size);

  return {
    svg,
    text: data,
    modules: layout.size,
    version: qr.version,
    errorCorrection,
    blocks: layout.blocks,
    errorCodewords: layout.errorCodewords,
  };
}
