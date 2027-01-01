import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { generateQRCode } from ".";
import { alignmentCentres } from "./svg";

const alignment = createRequire(import.meta.url)("qrcode/lib/core/alignment-pattern") as {
  getRowColCoords: (version: number) => number[];
};

describe("scan-safe shapes", () => {
  it("places alignment patterns where the encoder does, for every version", () => {
    for (let version = 1; version <= 40; version += 1) {
      expect(alignmentCentres(version * 4 + 17)).toEqual(alignment.getRowColCoords(version));
    }
  });

  it.each(["square", "rounded", "circle", "diamond"] as const)("draws %s corner markers as three whole rings", async (finderShape) => {
    const { svg } = await generateQRCode({ data: "https://example.com", dot: { shape: "square", finderShape } });
    const rings = svg.match(/<path fill-rule="evenodd" d="([^"]+)"/)?.[1] ?? "";
    expect(rings.match(/Z/g)).toHaveLength(9);
  });

  it("keeps alignment modules solid only for sparse data shapes", async () => {
    const data = "https://example.com/a-link-long-enough-for-an-alignment-pattern";
    const circle = await generateQRCode({ data, dot: { shape: "circle", finderShape: "square" } });
    const diamond = await generateQRCode({ data, dot: { shape: "diamond", finderShape: "diamond" } });
    const solid = (svg: string) => svg.match(/<rect x=/g)?.length ?? 0;
    // Corner markers are whole paths, so only the 17 dark modules of one alignment pattern remain as squares.
    expect(solid(circle.svg)).toBe(17);
    expect(solid(diamond.svg)).toBe(17);
    expect(circle.svg.match(/fill-rule="evenodd"/g)).toHaveLength(1);
  });
});
