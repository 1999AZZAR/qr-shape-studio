import { describe, expect, it } from "vitest";
import { generateTopography } from "./index";
import { decode, rasterize } from "../../test/decode";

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
    for (const width of [640, 320, 224]) {
      expect(decode(rasterize(result.svg, width))).toBe(text);
    }
  });

  it("is deterministic for a seed and changes terrain for another", () => {
    const first = generateTopography({ data: samples[0], seed: 1 });
    const again = generateTopography({ data: samples[0], seed: 1 });
    const other = generateTopography({ data: samples[0], seed: 2 });
    expect(first.svg).toBe(again.svg);
    expect(first.svg).not.toBe(other.svg);
  });

  it("stays scannable across terrain seeds and small renders", () => {
    for (const seed of [1, 2, 3, 7]) {
      const result = generateTopography({ data: "https://glassgallery.my.id", seed });
      expect(decode(rasterize(result.svg, Math.round(result.modules * 3.5)))).toBe("https://glassgallery.my.id");
    }
  });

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
