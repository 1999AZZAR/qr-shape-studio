import { describe, expect, it } from "vitest";
import { generateQRCode } from "../core/qr";
import { contrastRatio } from "../core/scan/contrast";
import { decodeBoth, rasterize } from "../test/decode";
import { COLOR_PRESETS } from "./presets";

describe("colour presets", () => {
  it.each(COLOR_PRESETS)("$name is high contrast and decodes", async ({ code, background }) => {
    expect(contrastRatio(code, background)).toBeGreaterThan(7);
    const data = "https://example.com/preset";
    const qr = await generateQRCode({
      data,
      errorCorrection: "H",
      dot: { shape: "rounded", color: code },
      export: { background: { type: "colored", color: background }, margin: 4 },
    });
    expect(decodeBoth(rasterize(qr.svg, (qr.modules + 8) * 10))).toBe(data);
  });
});
