import { describe, expect, it } from "vitest";
import { fitText, isMeasured, textWidth } from "./fit";
import { wrapPoster, type PosterTemplate } from "./index";

const inner = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
const TEMPLATES: PosterTemplate[] = ["stack", "wide", "circle"];
const words = (unit: string, length: number) => unit.repeat(length).slice(0, length).trim();

const COPY: Array<[string, (length: number) => string]> = [
  ["unbroken W", (length) => "W".repeat(length)],
  ["sentences", (length) => words("Eight wide words about the print edition ", length)],
  ["CJK", (length) => "漢".repeat(length)],
  ["emoji", (length) => "📣".repeat(length / 2)],
  ["long tokens", (length) => words("MMMMMMMMMMMMMMMMM@@@@@@@@@ ", length)],
];

function textElements(svg: string) {
  return [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)" text-anchor="(\w+)"[^>]*font-size="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].map(
    ([element, x, y, anchor, fontSize, text]) => {
      const length = textWidth(text, Number(fontSize));
      const left = anchor === "middle" ? Number(x) - length / 2 : Number(x);
      return {
        left,
        right: left + length,
        baseline: Number(y),
        fontSize: Number(fontSize),
        pinned: element.match(/textLength="([\d.]+)"/)?.[1],
        text,
      };
    },
  );
}

describe("text fitting", () => {
  const box = { fontSize: 90, minFontSize: 50, maxWidth: 880, maxLines: 3 };

  it("keeps short text at full size", () => {
    expect(fitText("Scan me", box)).toEqual({ lines: ["Scan me"], fontSize: 90, status: "ok" });
  });

  it("shrinks before breaking a word", () => {
    const fitted = fitText("Electroencephalographically", box);
    expect(fitted.lines).toEqual(["Electroencephalographically"]);
    expect(fitted.status).toBe("reduced");
  });

  it("splits by grapheme, keeping emoji whole", () => {
    const fitted = fitText("👩‍👩‍👧".repeat(30), box);
    expect(fitted.lines.join("")).toBe("👩‍👩‍👧".repeat(30));
  });

  it("only claims to have measured characters it has metrics for", () => {
    expect(isMeasured("It’s here – scan… Crème & Straße")).toBe(true);
    for (const text of ["Привет, мир", "Γειά", "مرحبا", "漢字", "📣"]) {
      expect(isMeasured(text)).toBe(false);
    }
  });

  it("reports text that cannot fit instead of cutting it", () => {
    expect(fitText("W".repeat(200), box).status).toBe("overflow");
  });

  it("treats two-em dashes as wide glyphs and blocks overflow instead of clipping", () => {
    const poster = wrapPoster({
      innerSvg: inner,
      innerModules: 37,
      width: 1024,
      template: "wide",
      title: "⸺".repeat(40),
      subtitle: "",
      footer: "",
      background: "#ffffff",
      accent: "#111111",
    });
    expect(poster.fit.title).toBe("overflow");
    expect(poster.svg).toContain("<text");
  });
});

describe.each(TEMPLATES)("%s poster text bounds", (template) => {
  it.each(COPY)("holds %s copy at every field limit", (_name, copy) => {
    for (const width of [256, 1024, 4096]) {
      const fields = { title: copy(40), subtitle: copy(80), footer: copy(48) };
      const poster = wrapPoster({
        innerSvg: inner,
        innerModules: 37,
        width,
        template,
        ...fields,
        background: "#ffffff",
        accent: "#111111",
      });
      expect(Object.values(poster.fit)).not.toContain("overflow");
      const lines = textElements(poster.svg);
      const printed = lines.map((line) => line.text).join("").replace(/\s/g, "");
      expect(printed).toBe(`${fields.title}${fields.subtitle}${fields.footer}`.replace(/\s/g, ""));
      for (const line of lines) {
        expect(line.left).toBeGreaterThanOrEqual(0);
        expect(line.right).toBeLessThanOrEqual(width + 0.01);
        expect(line.baseline - line.fontSize).toBeGreaterThanOrEqual(0);
        expect(line.baseline + line.fontSize * 0.25).toBeLessThanOrEqual(poster.height);
        expect(Boolean(line.pinned)).toBe(true);
        if (line.pinned) {
          expect(Number(line.pinned)).toBeCloseTo(line.right - line.left, 1);
        }
      }
    }
  });

  it("omits empty fields and decorative filler", () => {
    const poster = wrapPoster({
      innerSvg: inner,
      innerModules: 37,
      width: 1024,
      template,
      title: "",
      subtitle: "",
      footer: "",
      background: "#ffffff",
      accent: "#111111",
    });
    expect(poster.fit).toEqual({});
    expect(poster.svg).not.toContain("<text");
    expect(poster.svg).not.toContain("opacity");
    expect(poster.svg.match(/<circle/g)?.length ?? 0).toBeLessThanOrEqual(template === "circle" ? 1 : 0);
  });
});
