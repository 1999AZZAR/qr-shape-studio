import { describe, expect, it } from "vitest";
import { wrapPoster } from "./poster";
import { generateFluidQRCode } from "./qr/fluid";
import { generateQRCode } from "./qr";
import { renderQArtSvg } from "./qart";
import { renderHalftoneSvg } from "./halftone";
import { contrastRatio, contrastWarning, relativeLuminance } from "./scan/contrast";

describe("creative QR options", () => {
  it("validates and renders foreground gradients", async () => {
    const result = await generateQRCode({
      data: "https://example.com",
      dot: {
        shape: "rounded",
        color: "#111827",
        gradient: { type: "linear", from: "#111827", to: "#104f91", angle: 45 },
      },
      export: { background: { type: "colored", color: "#ffffff" }, size: 512, margin: 4 },
    });
    expect(result.svg).toContain("<linearGradient");
    expect(result.svg).toContain('fill="url(#qr-paint-gradient)"');
    expect(result.svg).toContain('stop-color="#104f91"');

    await expect(
      generateQRCode({
        data: "https://example.com",
        dot: {
          shape: "square",
          gradient: { type: "linear", from: "not-a-color", to: "#111827" },
        },
      }),
    ).rejects.toThrow("dot.gradient.from");
  });

  it("removes modules hidden under an opaque logo plate", async () => {
    const plain = await generateQRCode({
      data: "https://example.com",
      export: { background: { type: "colored", color: "#ffffff" }, size: 512, margin: 4 },
    });
    const withLogo = await generateQRCode({
      data: "https://example.com",
      export: { background: { type: "colored", color: "#ffffff" }, size: 512, margin: 4 },
      logo: {
        src: "data:image/png;base64,iVBORw0KGgo=",
        sizeRatio: 0.2,
        paddingRatio: 0.2,
        backgroundColor: "#ffffff",
        showPlate: true,
      },
    });
    expect(withLogo.svg.length).not.toBe(plain.svg.length);
    expect(withLogo.svg).toContain("<image");
  });

  it("renders connected fluid modules with unified eyes", async () => {
    const result = await generateFluidQRCode({
      data: "https://example.com",
      dot: { color: "#111827" },
      export: { background: { type: "colored", color: "#ffffff" }, size: 512, margin: 4 },
      eyeStyle: "circle",
    });
    expect(result.svg).toContain('fill-rule="evenodd"');
    expect(result.svg).toContain('scale(');
    expect(result.modules).toBeGreaterThanOrEqual(21);
    const square = await generateFluidQRCode({
      data: "https://example.com",
      eyeStyle: "square",
      cornerRadius: 0,
    });
    expect(square.svg).toContain("Q");
  });

  it("wraps an existing QR SVG into poster frames at non-square sizes", async () => {
    const qr = await generateQRCode({
      data: "https://example.com",
      dot: { shape: "rounded", color: "#111827" },
      export: { background: { type: "colored", color: "#ffffff" }, size: 640, margin: 4 },
    });
    const stack = wrapPoster({
      innerSvg: qr.svg,
      innerModules: qr.modules + 8,
      width: 1024,
      background: "#ffd22e",
      accent: "#111827",
      template: "stack",
      title: "Scan me",
      subtitle: "example.com",
      footer: "Point your camera",
    });
    expect(stack.width).toBe(1024);
    expect(stack.height).toBeGreaterThan(stack.width);
    expect(stack.svg).toContain('width="1024"');
    expect(stack.svg).toContain("<svg x=");
    expect(stack.svg).toContain('viewBox="0 0 640 640"');

    const wide = wrapPoster({
      innerSvg: qr.svg,
      innerModules: qr.modules + 8,
      width: 1024,
      background: "#ffffff",
      accent: "#111827",
      template: "wide",
      title: "Open the menu",
      subtitle: "",
      footer: "Scan",
    });
    expect(wide.height).toBeLessThan(wide.width);
  });

  it("renders pixel art and halftone SVGs from matrices", () => {
    const matrix = [
      [true, false, true],
      [false, true, false],
      [true, true, false],
    ];
    const art = renderQArtSvg(matrix, "#111827", "#ffffff", 512);
    expect(art).toContain('viewBox="0 0 11 11"');
    expect(art).toContain('fill="#111827"');
    expect(art).toContain('width="512"');

    const subcells = [
      [true, false, true],
      [false, false, false],
      [true, false, false],
    ];
    const halftone = renderHalftoneSvg(subcells, "#000000", "#ffffff", 512);
    expect(halftone).toContain('viewBox="0 0 3 3"');
    expect(halftone).toContain("<rect");
  });

  it("computes WCAG contrast and warns on light or low-contrast colours", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastWarning(["#111827"], "#ffffff")).toBeNull();
    expect(contrastWarning(["#dddddd"], "#ffffff")).toContain("Low contrast");
    expect(contrastWarning(["#ffffff"], "#111827")).toContain("Light modules on a dark background");
  });
});
