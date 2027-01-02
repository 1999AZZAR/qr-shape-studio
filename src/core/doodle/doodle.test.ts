import { describe, expect, it } from "vitest";
import { search, solve, type Art, type SearchJob } from "./engine/index.js";
import {
  canDraw,
  defaultLetteringWords,
  defaultMessage,
  modulesOf,
  normalizeQRText,
  renderArtSvg,
} from "./generate";
import { decode, rasterize } from "../../test/decode";
import { improvement, MIN_STEPS, PATIENCE } from "./engine/search.js";
import { renderQArtSvg } from "../qart";

describe("doodle engine payload preservation", () => {
  it.each([
    "https://example.com/Path/To/Page?Token=AbC&x=Y",
    "https://s.id/AbCd",
    "Mixed Case Text 123",
    "hello world",
  ])("encodes %s without changing case", (text) => {
    const version = 5;
    const n = 17 + 4 * version;
    const result = solve({
      text,
      version,
      target: Array.from({ length: n }, () => new Array<number>(n).fill(0)),
      weight: Array.from({ length: n }, () => new Array<number>(n).fill(1)),
      spend: 0,
      worth: 0,
      passes: 0,
    });
    const matrix = result.matrix.map((row) => row.map(Boolean));
    const side = (n + 8) * 10;
    const svg = renderQArtSvg(matrix, "#000000", "#ffffff", side);
    expect(decode(rasterize(svg, side))).toBe(text);
  });
});

describe("doodle search budget", () => {
  it("is done on a fast device once its planned time is up", () => {
    expect(improvement(1, MIN_STEPS * 3)).toBe(1);
    expect(improvement(0.5, MIN_STEPS * 3)).toBe(0.5);
  });

  it("keeps a slow device working until it has made enough attempts, within a ceiling", () => {
    expect(improvement(1, MIN_STEPS / 2)).toBe(0.5);
    expect(improvement(PATIENCE, 1)).toBe(1);
  });
});

describe("doodle variants", () => {
  it("normalises bare domains into links", () => {
    expect(normalizeQRText("example.com/path")).toBe("https://example.com/path");
    expect(normalizeQRText("https://example.com")).toBe("https://example.com");
    expect(normalizeQRText("hello world")).toBe("hello world");
  });

  it("derives the default handwritten message from the link", () => {
    expect(defaultMessage("https://www.example.com/path", "doodle")).toBe("hi! visit example.com");
    expect(defaultMessage("hello", "doodle")).toBe("hi! scan me");
    expect(defaultMessage("https://example.com", "icons")).toBe("Hi!");
  });

  it("reports whether a look can encode the content", () => {
    expect(canDraw("https://example.com", "doodle")).toBe(true);
    expect(canDraw("https://example.com", "icons")).toBe(true);
    expect(canDraw("x".repeat(2000), "doodle")).toBe(false);
    expect(canDraw("x".repeat(2000), "icons")).toBe(false);
  });

  it("counts the quiet zone per look", () => {
    const doodle = { size: 29, strokes: [], doodles: [], score: 0 } as unknown as Art;
    const icons = { style: "icons", quiet: 4, size: 57, strokes: [], doodles: [], score: 0 } as unknown as Art;
    expect(modulesOf(doodle)).toBe(35);
    expect(modulesOf(icons)).toBe(65);
  });

  it("overrides the icons flat fill colour", () => {
    const art = {
      style: "icons",
      quiet: 4,
      size: 21,
      strokes: [],
      bites: [],
      bumps: [],
      loose: [],
      links: [],
      doodles: [],
      matrix: [],
      score: 0,
    } as unknown as Art;
    const svg = renderArtSvg(art, "#111827", 512, "#a9d3ff");
    expect(svg).toContain('fill="#a9d3ff"');
    expect(svg).not.toContain('fill="#ffd65c"');
  });

  it("renders a sized SVG in the requested ink", () => {
    const art = {
      size: 21,
      strokes: [{ pts: [[1, 1], [4, 4]], closed: false, pen: 0.5, group: 0 }],
      bites: [],
      dots: [[3, 3]],
      doodles: [],
      matrix: [],
      score: 0,
    } as unknown as Art;
    const svg = renderArtSvg(art, "#1c3aa9", 512);
    expect(svg).toContain('<svg width="512" height="512"');
    expect(svg).toContain('viewBox="-3 -3 27 27"');
    expect(svg).toContain('stroke="#1c3aa9"');
  });
});

describe("lettering doodle mechanism", () => {
  const seed = (start: number) => {
    let state = start >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 2 ** 32;
    };
  };

  it("suggests phrases from a link and from plain text", () => {
    expect(defaultLetteringWords("https://example.com/some/long/path")).toEqual({
      top: "HI THERE\nSCAN ME",
      mid: "come visit\nexample.com",
      bot: "have fun\nsee you",
    });
    expect(defaultLetteringWords("hello").top).toBe("Hi!\nSCAN\nME");
  });

  it.each([
    ["https://example.com/Path/To/Page?Token=AbC", true, true],
    ["https://glassgallery.my.id", false, true],
  ])("writes lettering that scans for %s", async (text, underline, doodles) => {
    const words = defaultLetteringWords(text);
    const job: SearchJob = {
      text,
      message: "",
      look: "doodle",
      mechanism: "lettering",
      lettering: { ...words, underline, doodles },
      ms: 100,
      rush: 100,
    };
    const pages = await search(job, () => true, () => false, seed(7));
    expect(pages.length).toBeGreaterThan(0);
    const art = pages[0];
    expect(art.size).toBeGreaterThan(20);
    if (!doodles) {
      expect(art.doodles).toHaveLength(0);
    }
    const modules = modulesOf(art);
    const svg = renderArtSvg(art, "#000000", modules * 10);
    expect(decode(rasterize(svg, modules * 10))).toBe(text);
  }, 15000);
});
