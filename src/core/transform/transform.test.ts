import { Resvg } from "@resvg/resvg-js";
import { beforeAll, describe, expect, it } from "vitest";
import { decode, pixelAt, rasterize } from "../../test/decode";
import { wrapPoster } from "../poster";
import { generateQRCode } from "../qr";
import { generateFluidQRCode } from "../qr/fluid";
import { IDENTITY_TRANSFORM, isIdentityTransform, transformSvg, type TransformOptions } from "./index";

const DATA = "https://example.com/Path/To/Page?Token=AbC";
const WIDTH = 1400;

describe.each([
  { name: "Classic", generate: generateQRCode },
  { name: "Fluid", generate: generateFluidQRCode },
])("$name QR transforms", ({ generate }) => {
  let innerSvg: string;
  let scanModules: number;

  beforeAll(async () => {
    const result = await generate({
      data: DATA,
      errorCorrection: "H",
      export: { size: 1024, background: { type: "colored", color: "#ffffff" } },
    });
    innerSvg = result.svg;
    scanModules = result.modules + 8;
  });

  it("preserves the original pixels and payload for identity", () => {
    const transformed = transformSvg(innerSvg, WIDTH);
    expect(transformed).toMatchObject({ width: WIDTH, height: WIDTH, scaleFactor: 1 });
    const raster = rasterize(transformed.svg, WIDTH);
    expect(Buffer.from(raster.data).equals(Buffer.from(rasterize(innerSvg, WIDTH).data))).toBe(true);
    expect(decode(raster)).toBe(DATA);
  });

  const scanCases: [string, TransformOptions][] = [
    ...[-15, -10, -5, 5, 10, 15].map((rotate): [string, TransformOptions] => [`rotate ${rotate}°`, { rotate }]),
    ["skew X", { skewX: 14 }],
    ["skew Y", { skewY: -12 }],
    ["skew both axes", { skewX: -10, skewY: 12 }],
    ["scale down", { scale: 0.85 }],
    ["scale up", { scale: 1.2 }],
    ["rotate, skew, and scale", { rotate: 10, skewX: -8, skewY: 6, scale: 0.85 }],
  ];

  it.each(scanCases)("decodes after %s", (_, options) => {
    const { svg } = transformSvg(innerSvg, WIDTH, options);
    expect(decode(rasterize(svg, WIDTH))).toBe(DATA);
  });

  it.each(["flipX", "flipY"] as const)("decodes the mirrored QR after %s", (axis) => {
    const { svg } = transformSvg(innerSvg, WIDTH, { [axis]: true });
    expect(decode(rasterize(svg, WIDTH))).toBe(DATA);
  });

  it("decodes after nesting in a poster", () => {
    const { svg, scaleFactor } = transformSvg(innerSvg, WIDTH, { rotate: 10, skewY: 5 });
    const poster = wrapPoster({
      innerSvg: svg,
      innerModules: scanModules * scaleFactor,
      width: WIDTH,
      template: "stack",
      title: "",
      subtitle: "",
      footer: "",
      background: "#fff",
      accent: "#111",
    });
    expect(decode(rasterize(poster.svg, WIDTH))).toBe(DATA);
  });
});

const RECTANGULAR_ART = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox='-10, 20, 200, 100' width='1024' height='512'>
  <title>Test artwork</title>
  <rect x="-10" y="20" width="200" height="100" fill="#ffcc00"/>
  <rect x="-10" y="20" width="20" height="20" fill="#ff0000"/>
</svg>`;

describe("transform canvas", () => {
  it("recognizes default and explicitly neutral options", () => {
    expect(isIdentityTransform({})).toBe(true);
    expect(isIdentityTransform(IDENTITY_TRANSFORM)).toBe(true);
    expect(isIdentityTransform({ rotate: undefined, scale: 1 })).toBe(true);
    expect(isIdentityTransform({ flipY: true })).toBe(false);
    expect(isIdentityTransform({ scale: 0.85 })).toBe(false);
  });

  it("pads to fit a rotation and carries the source color into the corners", () => {
    const { svg, width, height, scaleFactor } = transformSvg(RECTANGULAR_ART, 400, { rotate: 30 });
    const paddedWidth = 200 * Math.sqrt(3) / 2 + 100 / 2;
    const paddedHeight = 200 / 2 + 100 * Math.sqrt(3) / 2;
    expect(width).toBe(400);
    expect(height).toBeCloseTo(400 * paddedHeight / paddedWidth);
    expect(scaleFactor).toBeCloseTo(paddedWidth / 200);
    expect(pixelAt(rasterize(svg, 400), 0, 0)).toEqual([255, 204, 0]);
  });

  it("preserves a source viewport with a different aspect ratio from its viewBox", () => {
    const square = RECTANGULAR_ART.replace("height='512'", "height='1024'");
    const { svg, height } = transformSvg(square, 400);
    expect(height).toBe(400);
    expect(Buffer.from(rasterize(svg, 400).data).equals(Buffer.from(rasterize(square, 400).data))).toBe(true);
  });

  it("keeps padding transparent when the source has no background", () => {
    const transparent = RECTANGULAR_ART.replace(/<rect[^>]*#ffcc00"\/>/, "");
    const { svg } = transformSvg(transparent, 400, { skewY: 15 });
    const raster = new Resvg(svg).render();
    expect(raster.pixels[(raster.width - 1) * 4 + 3]).toBe(0);
    expect(raster.pixels.some((value, index) => index % 4 === 3 && value === 255)).toBe(true);
  });

  it("shrinks the artwork within the original canvas and expands the canvas when scaling up", () => {
    const smaller = transformSvg(RECTANGULAR_ART, 400, { scale: 0.85 });
    expect(smaller).toMatchObject({ width: 400, height: 200, scaleFactor: 1 });
    const raster = rasterize(smaller.svg, 400);
    expect(pixelAt(raster, 5, 5)).toEqual([255, 204, 0]);
    expect(pixelAt(raster, 40, 25)).toEqual([255, 0, 0]);
    const larger = transformSvg(RECTANGULAR_ART, 400, { scale: 1.2 });
    expect(larger.height).toBe(200);
    expect(larger.scaleFactor).toBeCloseTo(1.2);
  });

  it.each([
    ["flipX", 390, 10],
    ["flipY", 10, 190],
  ] as const)("mirrors the artwork along %s", (axis, x, y) => {
    const { svg, height } = transformSvg(RECTANGULAR_ART, 400, { [axis]: true });
    expect(height).toBe(200);
    const raster = rasterize(svg, 400);
    expect(pixelAt(raster, 10, 10)).toEqual([255, 204, 0]);
    expect(pixelAt(raster, x, y)).toEqual([255, 0, 0]);
  });
});

describe("transform validation", () => {
  it.each<[TransformOptions, string]>([
    [{ rotate: 31 }, "Rotation must be between -30 and 30 degrees."],
    [{ rotate: NaN }, "Rotation"],
    [{ skewX: -21 }, "Horizontal skew"],
    [{ skewY: Infinity }, "Vertical skew"],
    [{ scale: 0.49 }, "Scale must be between 0.5 and 1.2."],
    [{ scale: 1.21 }, "Scale"],
    [{ flipX: 1 } as unknown as TransformOptions, "Flip options must be booleans."],
  ])("rejects %o", (options, message) => {
    expect(() => transformSvg(RECTANGULAR_ART, 400, options)).toThrow(message);
  });

  it("rejects an invalid export width or viewBox", () => {
    expect(() => transformSvg(RECTANGULAR_ART, 0)).toThrow("Width must be a positive number.");
    expect(() => transformSvg('<svg viewBox="0 0 0 100"></svg>', 400)).toThrow("valid viewBox");
  });
});
