import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import { decode, downsample, rasterize } from "../../test/decode";
import type { ErrorCorrection } from "../qr/types";
import { relativeLuminance } from "../scan/contrast";
import { BLOCK_PALETTES, blocksLayout, generateBlocks, type BlocksResult } from "./index";

const LEVELS: ErrorCorrection[] = ["L", "M", "Q", "H"];
const VERSIONS = Array.from({ length: 10 }, (_, index) => index + 1);
const SHORT = "https://Example.com/AbC";
const LONG = "https://Example.com/Products/Reed-Solomon?ref=Blocks&id=0123456789abcdefABCDEF";
const UTF8 = "Héllo Wörld – こんにちは ✓ MiXeD";
const MARGIN = 4;
const SCALES = [10, 5, 3.5];

function expectScans(result: BlocksResult, text: string, margin = MARGIN) {
  const total = result.modules + margin * 2;
  const base = rasterize(result.svg, total * 10);
  for (const scale of SCALES) {
    expect(decode(downsample(base, Math.round(total * scale))), `${scale}x`).toBe(text);
  }
}

// GF(256) with the QR polynomial x^8 + x^4 + x^3 + x^2 + 1.
function multiply(a: number, b: number): number {
  let product = 0;
  for (let x = a, y = b; y; y >>= 1) {
    if (y & 1) product ^= x;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  return product;
}

function syndromes(codewords: number[], count: number): number[] {
  let root = 1;
  return Array.from({ length: count }, () => {
    const value = codewords.reduce((sum, codeword) => multiply(sum, root) ^ codeword, 0);
    root = multiply(root, 2);
    return value;
  });
}

const MASKS: Array<(row: number, column: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

describe("blocks layout", () => {
  const cases = VERSIONS.flatMap((version) => LEVELS.map((level) => ({ version, level })));

  it.each(cases)("version $version-$level maps every module to a valid RS block", ({ version, level }) => {
    const qr = QRCode.create("A", { version, errorCorrectionLevel: level });
    const layout = blocksLayout(version, level);
    const reserved = (qr.modules as unknown as { reservedBit: Uint8Array }).reservedBit;
    const mask = MASKS[qr.maskPattern!];
    const values: number[] = [];
    const owners: Array<{ role: string; block: number }> = [];

    layout.cells.forEach((cells, row) =>
      cells.forEach((cell, column) => {
        expect(cell.role === "function").toBe(Boolean(reserved[row * layout.size + column]));
        if (cell.role !== "data" && cell.role !== "ec") return;
        const dark = Boolean(qr.modules.get(row, column)) !== mask(row, column);
        values[cell.codeword] = (values[cell.codeword] ?? 0) | (Number(dark) << cell.bit);
        owners[cell.codeword] = cell;
      }),
    );

    const perBlock = layout.errorCodewords / layout.blocks;
    for (let block = 0; block < layout.blocks; block += 1) {
      const own = values.filter((_, index) => owners[index].block === block);
      const errorCount = owners.filter((owner) => owner.block === block && owner.role === "ec").length;
      expect(errorCount).toBe(perBlock);
      expect(syndromes(own, perBlock)).toEqual(new Array(perBlock).fill(0));
    }
  });
});

describe("blocks scannability", () => {
  it.each([SHORT, LONG, UTF8])("decodes %s exactly", (data) => {
    const result = generateBlocks({ data, errorCorrection: "M" });
    expect(result.text).toBe(data);
    expectScans(result, data);
  });

  const cases = BLOCK_PALETTES.flatMap(({ id }) => (["M", "H"] as const).map((level) => ({ id, level })));

  it.each(cases)("$id palette at ECC $level", ({ id, level }) => {
    for (const data of [SHORT, LONG, UTF8]) {
      expectScans(generateBlocks({ data, errorCorrection: level, palette: id }), data);
    }
  });

  it("decodes a version 10 symbol", () => {
    const data = "Ab".repeat(55);
    const result = generateBlocks({ data, errorCorrection: "H" });
    expect(result.version).toBe(10);
    expectScans(result, data);
  });

  it("honours custom ink, paper and margin", () => {
    const result = generateBlocks({ data: LONG, errorCorrection: "Q", ink: "#000000", paper: "#FFF7E6", margin: 2 });
    expect(result.svg).toContain('fill="#fff7e6"');
    expectScans(result, LONG, 2);
  });
});

describe("blocks output", () => {
  it("colours data and error correction differently for every block in tiles mode", () => {
    for (const { id, colors } of BLOCK_PALETTES) {
      const { svg } = generateBlocks({ data: "Ab".repeat(55), errorCorrection: "H", palette: id, look: "tiles" });
      const fills = new Set(Array.from(svg.matchAll(/<g fill="(#[0-9a-f]{6})"/g), (match) => match[1]));
      // Every data colour is present, plus a distinct lighter tint for each block.
      for (const color of colors) expect(fills.has(color), `${id} data fill`).toBe(true);
      const tints = Array.from(fills).filter((fill) => fill !== "#111827" && !colors.includes(fill));
      expect(tints).toHaveLength(colors.length);
    }
  });

  it("keeps every error-correction tint lighter than every data colour", () => {
    for (const { id, colors } of BLOCK_PALETTES) {
      const { svg } = generateBlocks({ data: "Ab".repeat(55), errorCorrection: "H", palette: id, look: "tiles" });
      const fills = Array.from(svg.matchAll(/<g fill="(#[0-9a-f]{6})"/g), (match) => match[1]);
      const tints = fills.filter((fill) => fill !== "#111827" && !colors.includes(fill));
      expect(tints).toHaveLength(colors.length);
      expect(Math.min(...tints.map(relativeLuminance)), id).toBeGreaterThan(Math.max(...colors.map(relativeLuminance)));
    }
  });

  it("weaves data and error-correction byte trails into the background", () => {
    const { svg } = generateBlocks({ data: "Ab".repeat(55), errorCorrection: "H" });
    expect(svg).toContain("woven from its data and error-correction blocks");
    expect(svg).toContain("stroke-linecap=\"round\"");
    expect(svg).toMatch(/<path d="M[^"]+" stroke="#[0-9a-f]{6}" stroke-width="\.92"/);
    expect(svg).toContain('rx=".18"');
    expect(svg).not.toBe(
      generateBlocks({ data: "Ab".repeat(55), errorCorrection: "H", look: "tiles" }).svg,
    );
  });

  it("reports block metadata that follows the ECC level", () => {
    const results = LEVELS.map((errorCorrection) => generateBlocks({ data: LONG, errorCorrection }));
    for (const result of results) {
      expect(result.modules).toBe(result.version * 4 + 17);
      expect(result.version).toBe(QRCode.create(LONG, { errorCorrectionLevel: result.errorCorrection }).version);
    }
    expect(new Set(results.map((result) => result.errorCodewords)).size).toBe(LEVELS.length);
    expect(generateBlocks({ data: "A", errorCorrection: "H" })).toMatchObject({
      version: 1,
      modules: 21,
      blocks: 1,
      errorCodewords: 17,
    });
  });

  it("sizes the SVG and its quiet zone", () => {
    const { svg } = generateBlocks({ data: "A", errorCorrection: "M", size: 300 });
    expect(svg).toContain('width="300" height="300" viewBox="0 0 29 29"');
    expect(svg).toContain('shape-rendering="geometricPrecision"');
    const tiles = generateBlocks({ data: "A", errorCorrection: "M", size: 300, look: "tiles" }).svg;
    expect(tiles).toContain('shape-rendering="crispEdges"');
  });

  it("is deterministic", () => {
    const options = { data: UTF8, errorCorrection: "Q" } as const;
    expect(generateBlocks(options).svg).toBe(generateBlocks(options).svg);
  });

  it.each([272, 5000])("rejects %i bytes as too long", (length) => {
    expect(() => generateBlocks({ data: "a".repeat(length), errorCorrection: "L" })).toThrow(
      /too long for Blocks/,
    );
  });

  it("rejects unsafe or invalid options", () => {
    const base = { data: "A", errorCorrection: "M" } as const;
    expect(() => generateBlocks({ ...base, ink: '"/><script>' })).toThrow(/ink/);
    expect(() => generateBlocks({ ...base, paper: "white" })).toThrow(/paper/);
    expect(() => generateBlocks({ ...base, size: 0 })).toThrow(/size/);
    expect(() => generateBlocks({ ...base, margin: -1 })).toThrow(/margin/);
    expect(() => generateBlocks({ ...base, look: "glitch" } as never)).toThrow(/look/);
  });
});
