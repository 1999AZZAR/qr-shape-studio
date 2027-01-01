import { describe, expect, it } from "vitest";
import { scanAdvice, type ScanContext } from "./advice";

const base: ScanContext = {
  variant: "classic",
  contrastNote: null,
  ink: "#000000",
  iconFill: "#ffd65c",
  posterContrastLow: false,
  margin: 4,
  hasLogo: false,
  logoSizeRatio: 20,
  errorCorrection: "H",
  shape: "rounded",
  finderShape: "square",
};

describe("scan advice", () => {
  it("names contrast before shapes", () => {
    const advice = scanAdvice({ ...base, contrastNote: "Low contrast", shape: "custom" });
    expect(advice.message).toBe("Low contrast");
    expect(advice.fix?.kind).toBe("colors");
  });

  it.each<[Partial<ScanContext>, string]>([
    [{ margin: 1 }, "margin"],
    [{ hasLogo: true, errorCorrection: "M" }, "ecc"],
    [{ hasLogo: true, logoSizeRatio: 30 }, "logo-size"],
    [{ shape: "circle" }, "shapes"],
    [{ finderShape: "diamond" }, "shapes"],
  ])("offers a fix for %o", (change, kind) => {
    expect(scanAdvice({ ...base, ...change }).fix?.kind).toBe(kind);
  });

  it("never suggests settings already in use", () => {
    const advice = scanAdvice(base);
    expect(advice.fix).toBeUndefined();
    expect(advice.message).not.toMatch(/Square|Rounded|margin/);
  });
});
