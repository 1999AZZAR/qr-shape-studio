import { describe, expect, it } from "vitest";
import { generateTopography } from "./index";
import { decode, downsample, rasterize } from "../../test/decode";

const samples = [
  "https://example.com/Path/To/Page?Token=AbC&x=Y",
  "https://glassgallery.my.id",
  "Mixed Case Text 123",
  "hello",
];

describe("topography style", () => {
  it.each(samples)("encodes %s without changing case", (text) => {
    const result = generateTopography({ data: text, seed: 7, size: 1024 });
    expect(result.text).toBe(text);
    expect(result.aspect).toBeLessThan(1);
    const base = rasterize(result.svg, Math.round(result.modules * 10));
    expect(decode(base)).toBe(text);
    for (const scale of [5, 3.5]) {
      expect(decode(downsample(base, Math.round(result.modules * scale)))).toBe(text);
    }
  }, 30000);

  it("is deterministic for a seed and changes terrain for another", () => {
    const first = generateTopography({ data: samples[0], seed: 1 });
    const again = generateTopography({ data: samples[0], seed: 1 });
    const other = generateTopography({ data: samples[0], seed: 2 });
    expect(first.svg).toBe(again.svg);
    expect(first.svg).not.toBe(other.svg);
  }, 30000);

  it("stays scannable across terrain seeds and small renders", () => {
    for (const seed of [1, 2, 3, 7]) {
      const result = generateTopography({ data: "https://glassgallery.my.id", seed });
      const base = rasterize(result.svg, Math.round(result.modules * 10));
      expect(decode(downsample(base, Math.round(result.modules * 3.5)))).toBe("https://glassgallery.my.id");
    }
  }, 30000);

  it("scans in the dark colour presets", () => {
    for (const [ink, paper] of [
      ["#0f3d2e", "#f4f1e8"],
      ["#102a56", "#ffffff"],
      ["#3d1a4a", "#fbf7ff"],
    ]) {
      const result = generateTopography({ data: "https://glassgallery.my.id", seed: 3, ink, paper });
      const base = rasterize(result.svg, Math.round(result.modules * 10));
      expect(decode(downsample(base, Math.round(result.modules * 3.5)))).toBe("https://glassgallery.my.id");
    }
  }, 30000);

  it("applies ink and paper colours", () => {
    const result = generateTopography({
      data: "https://example.com",
      ink: "#0f3d2e",
      paper: "#f4f1e8",
      seed: 3,
    });
    expect(result.svg).toContain("#0f3d2e");
    expect(result.svg).toContain("#f4f1e8");
  });

  it("rejects empty and overly long content", () => {
    expect(() => generateTopography({ data: "   " })).toThrow(/Enter a link/);
    expect(() => generateTopography({ data: "x".repeat(600) })).toThrow(/too long for Topography/);
  });
});
