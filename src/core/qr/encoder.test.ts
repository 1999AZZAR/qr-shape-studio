import QRCode from "qrcode";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { clearEncoderCache, encodeQRCode } from "./encoder";
import { generateFluidQRCode } from "./fluid";
import { generateQRCode } from "./index";

const DATA = "https://example.com/cache";
const LOGO = "data:image/png;base64,iVBORw0KGgo=";

describe("encoder cache", () => {
  let create: MockInstance<typeof QRCode.create>;

  beforeEach(() => {
    clearEncoderCache();
    create = vi.spyOn(QRCode, "create");
  });

  afterEach(() => {
    create.mockRestore();
  });

  it("encodes once across visual changes, and again for new data or error correction", async () => {
    const base = { data: DATA, errorCorrection: "H" as const };
    await generateQRCode(base);
    await generateQRCode({ ...base, dot: { shape: "circle", color: "#1c3aa9" } });
    await generateQRCode({ ...base, export: { margin: 0, size: 512, background: { type: "none" } } });
    await generateQRCode({ ...base, logo: { src: LOGO, sizeRatio: 0.3 } });
    await generateFluidQRCode({ ...base, eyeStyle: "circle", cornerRadius: 0.5 });
    expect(create).toHaveBeenCalledTimes(1);

    await generateQRCode({ ...base, data: `${DATA}/2` });
    expect(create).toHaveBeenCalledTimes(2);
    await generateQRCode({ ...base, errorCorrection: "M" });
    expect(create).toHaveBeenCalledTimes(3);
  });

  it("does not cache failures", () => {
    const tooLong = "x".repeat(5000);
    expect(() => encodeQRCode(tooLong, "H")).toThrow();
    expect(() => encodeQRCode(tooLong, "H")).toThrow();
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("evicts the least recently used entry", () => {
    for (const data of ["a", "b", "c", "d", "a", "e"]) {
      encodeQRCode(data, "L");
    }
    expect(create).toHaveBeenCalledTimes(5);
    encodeQRCode("a", "L");
    expect(create).toHaveBeenCalledTimes(5);
    encodeQRCode("b", "L");
    expect(create).toHaveBeenCalledTimes(6);
  });
});
