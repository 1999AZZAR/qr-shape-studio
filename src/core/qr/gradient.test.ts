import { describe, expect, it } from "vitest";
import { pixelAt, rasterize, type Raster } from "../../test/decode";
import { wrapPoster } from "../poster";
import { generateFluidQRCode } from "./fluid";
import { generateQRCode, type DotShape, type QRGradient } from "./index";

const SIZE = 370;
const gradient: QRGradient = { type: "linear", from: "#ff0000", to: "#0000ff", angle: 0 };
const dot = { color: "#000000", finderColor: "#000000", gradient };
const settings = { data: "https://example.com", errorCorrection: "M" as const, export: { size: SIZE, margin: 4 } };

/** Mean red share of the painted pixels in a vertical strip. */
function redShare(raster: Raster, from: number, to: number): number {
  let red = 0;
  let blue = 0;
  for (let x = Math.round(from * raster.width); x < to * raster.width; x += 1) {
    for (let y = 0; y < raster.height; y += 1) {
      const [r, g, b] = pixelAt(raster, x, y);
      if (g < 40) {
        red += r;
        blue += b;
      }
    }
  }
  return red / (red + blue);
}

/** `inset` is where the code starts, as a share of the image width. */
function expectOneRamp(raster: Raster, inset = 4 / 33) {
  const span = 1 - inset * 2;
  expect(redShare(raster, inset, inset + span * 0.12)).toBeGreaterThan(0.85);
  expect(redShare(raster, 1 - inset - span * 0.12, 1 - inset)).toBeLessThan(0.15);
  const middle = redShare(raster, 0.48, 0.52);
  expect(middle).toBeGreaterThan(0.4);
  expect(middle).toBeLessThan(0.6);
}

describe("one gradient across the whole code", () => {
  it.each(["square", "rounded", "circle", "diamond", "custom"] as DotShape[])("classic %s dots", async (shape) => {
    const custom = shape === "custom" ? { path: "M0 0H1V1H0Z", viewBox: "0 0 1 1" } : undefined;
    const { svg } = await generateQRCode({ ...settings, dot: { ...dot, shape, custom, finderShape: "square" } });
    expectOneRamp(rasterize(svg, SIZE));
  });

  it("fluid modules and eyes", async () => {
    const { svg } = await generateFluidQRCode({ ...settings, dot });
    expectOneRamp(rasterize(svg, SIZE));
  });

  it("stays continuous inside a poster", async () => {
    const qr = await generateFluidQRCode({ ...settings, dot });
    const poster = wrapPoster({
      innerSvg: qr.svg,
      innerModules: qr.modules + 8,
      width: 1000,
      template: "stack",
      title: "",
      subtitle: "",
      footer: "",
      background: "#ffffff",
      accent: "#000000",
    });
    // Stack places the 62%-wide code in the middle; its own quiet zone is 4 of 33 modules.
    expectOneRamp(rasterize(poster.svg, 1000), 0.19 + (0.62 * 4) / 33);
  });
});
