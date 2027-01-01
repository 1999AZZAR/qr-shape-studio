import { describe, expect, it } from "vitest";
import { decode, downsample, pixelAt, rasterize } from "../../test/decode";
import { wrapPoster, type PosterTemplate } from "../poster";
import { generateFluidQRCode, type FluidEyeStyle } from "./fluid";
import { generateQRCode, type DotShape, type ErrorCorrection, type QRConfig, type QRResult } from "./index";

const PIXELS_PER_MODULE = 10;
const DEFAULT_MARGIN = 4;

const SHORT = "https://example.com";
const LONG = "https://example.com/products/alignment-pattern?ref=scannability-suite&id=0123456789";
const UTF8 = "Héllo wörld – こんにちは ✓";

const LOGO_RGB = [255, 0, 170];
const LOGO = `data:image/svg+xml;base64,${btoa(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#ff00aa"/></svg>',
)}`;

const DOT_SHAPES: DotShape[] = ["square", "rounded", "circle", "diamond", "custom"];
const EYE_SHAPES: DotShape[] = ["square", "rounded", "circle", "diamond"];
const CUSTOM_DIAMOND = { path: "M0.5 0 L1 0.5 L0.5 1 L0 0.5 Z", viewBox: "0 0 1 1" };

const readWidth = (result: QRResult, margin = DEFAULT_MARGIN) => (result.modules + margin * 2) * PIXELS_PER_MODULE;
const read = (result: QRResult, margin?: number) => decode(rasterize(result.svg, readWidth(result, margin)));

const rounded = (data: string, extra: Partial<QRConfig> = {}): QRConfig => ({
  data,
  errorCorrection: "H",
  dot: { shape: "rounded", finderShape: "square", color: "#111827" },
  ...extra,
});

describe("scannability: classic dot and eye shapes at ECC H", () => {
  const cases = DOT_SHAPES.flatMap((shape) => EYE_SHAPES.map((finderShape) => ({ shape, finderShape })));

  it.each(cases)("$shape dots with $finderShape eyes", async ({ shape, finderShape }) => {
    for (const data of [SHORT, LONG]) {
      const result = await generateQRCode({
        data,
        errorCorrection: "H",
        dot: { shape, finderShape, custom: shape === "custom" ? CUSTOM_DIAMOND : undefined },
      });
      expect(read(result)).toBe(data);
    }
  });
});

describe("scannability: error correction and text", () => {
  it.each<ErrorCorrection>(["L", "M", "Q", "H"])("level %s", async (errorCorrection) => {
    const result = await generateQRCode(rounded(LONG, { errorCorrection }));
    expect(read(result)).toBe(LONG);
  });

  it("keeps a UTF-8 payload intact", async () => {
    const result = await generateQRCode(rounded(UTF8));
    expect(read(result)).toBe(UTF8);
  });
});

describe("scannability: margin and background", () => {
  it.each([0, 4, 16])("margin %i (4 is the recommended quiet zone, 0 the allowed minimum)", async (margin) => {
    const result = await generateQRCode(rounded(LONG, { export: { margin } }));
    expect(read(result, margin)).toBe(LONG);
  });

  it.each([
    ["coloured", { type: "colored", color: "#ffd22e" }],
    ["transparent, composited on white", { type: "none" }],
  ] as const)("%s background", async (_, background) => {
    const result = await generateQRCode(rounded(LONG, { export: { background } }));
    expect(read(result)).toBe(LONG);
  });
});

describe("scannability: export size", () => {
  it.each([128, 256, 1024, 4096])(
    "%i px",
    async (size) => {
      const result = await generateQRCode(rounded(SHORT, { export: { size } }));
      const exported = rasterize(result.svg, size);
      expect(exported.width).toBe(size);
      const width = readWidth(result);
      expect(decode(size > width ? downsample(exported, width) : exported)).toBe(SHORT);
    },
    30_000,
  );
});

describe("scannability: fluid", () => {
  const cases = (["rounded", "circle", "square"] as FluidEyeStyle[]).flatMap((eyeStyle) =>
    [0, 0.36, 0.5].map((cornerRadius) => ({ eyeStyle, cornerRadius })),
  );

  it.each(cases)("$eyeStyle eyes, radius $cornerRadius", async ({ eyeStyle, cornerRadius }) => {
    const result = await generateFluidQRCode({ data: LONG, errorCorrection: "H", eyeStyle, cornerRadius });
    expect(read(result)).toBe(LONG);
  });
});

describe("scannability: centre logo at ECC H", () => {
  it("decodes without a logo", async () => {
    const result = await generateQRCode(rounded(LONG));
    expect(result.svg).not.toContain("<image");
    expect(read(result)).toBe(LONG);
  });

  it.each([
    { sizeRatio: 0.2, paddingRatio: 0.28, showPlate: true },
    { sizeRatio: 0.2, paddingRatio: 0.28, showPlate: false },
    { sizeRatio: 0.32, paddingRatio: 0, showPlate: true },
  ])("size $sizeRatio, padding $paddingRatio, plate $showPlate", async (logo) => {
    const result = await generateQRCode(rounded(LONG, { logo: { src: LOGO, ...logo } }));
    const raster = rasterize(result.svg, readWidth(result));
    const centre = Math.floor(raster.width / 2);
    expect(pixelAt(raster, centre, centre)).toEqual(LOGO_RGB);
    expect(decode(raster)).toBe(LONG);
  });
});

describe("scannability: posters", () => {
  it.each<PosterTemplate>(["stack", "wide", "circle"])("%s template", async (template) => {
    const inner = await generateQRCode(rounded(LONG));
    const poster = wrapPoster({
      innerSvg: inner.svg,
      innerModules: inner.modules + DEFAULT_MARGIN * 2,
      width: 1024,
      template,
      title: "Scan me",
      subtitle: "",
      footer: "Point your camera",
      background: "#ffd22e",
      accent: "#111827",
    });
    const raster = rasterize(poster.svg, Math.round(poster.scanModules * PIXELS_PER_MODULE));
    expect(Math.abs(raster.height - (raster.width * poster.height) / poster.width)).toBeLessThanOrEqual(1);
    expect(decode(raster)).toBe(LONG);
  });
});
