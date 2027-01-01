import { describe, expect, it, vi } from "vitest";
import { svgToPngBlob, type PngDeps } from "./png";

interface Faults {
  imageError?: boolean;
  noContext?: boolean;
  drawThrows?: boolean;
  encoded?: Blob | null;
}

function fakeDeps({ imageError, noContext, drawThrows, encoded = new Blob(["png"]) }: Faults = {}) {
  const drawImage = vi.fn(() => {
    if (drawThrows) {
      throw new Error("draw failed");
    }
  });
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => (noContext ? null : { drawImage }),
    toBlob: (callback: (blob: Blob | null) => void) => callback(encoded),
  };
  const image = {
    onload: null as (() => void) | null,
    onerror: null as (() => void) | null,
    set src(_: string) {
      queueMicrotask(() => (imageError ? this.onerror : this.onload)?.());
    },
  };
  const sources: Blob[] = [];
  const createObjectURL = vi.fn((blob: Blob) => {
    sources.push(blob);
    return "blob:test";
  });
  const revokeObjectURL = vi.fn();
  const deps = {
    createImage: () => image,
    createCanvas: () => canvas,
    createObjectURL,
    revokeObjectURL,
  } as unknown as PngDeps;
  return { deps, canvas, drawImage, sources, createObjectURL, revokeObjectURL };
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';

describe("svgToPngBlob", () => {
  it("returns the encoded PNG at the requested dimensions and releases the URL", async () => {
    const fake = fakeDeps();
    const blob = await svgToPngBlob(SVG, 300, 400, fake.deps);
    expect(await blob.text()).toBe("png");
    expect([fake.canvas.width, fake.canvas.height]).toEqual([300, 400]);
    expect(fake.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 300, 400);
    expect(fake.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:test");
  });

  it("passes non-Latin-1 text through unchanged", async () => {
    const fake = fakeDeps();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><text>こんにちは ✓ 😀</text></svg>';
    await svgToPngBlob(svg, 10, 10, fake.deps);
    expect(fake.sources[0].type).toBe("image/svg+xml;charset=utf-8");
    expect(await fake.sources[0].text()).toBe(svg);
  });

  it.each<[string, Faults]>([
    ["the image fails to load", { imageError: true }],
    ["drawImage throws", { drawThrows: true }],
    ["toBlob yields null", { encoded: null }],
    ["toBlob yields an empty blob", { encoded: new Blob([]) }],
  ])("rejects and releases the URL when %s", async (_, faults) => {
    const fake = fakeDeps(faults);
    await expect(svgToPngBlob(SVG, 10, 10, fake.deps)).rejects.toThrow();
    expect(fake.revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:test");
  });

  it("rejects without allocating a URL when there is no 2D context", async () => {
    const fake = fakeDeps({ noContext: true });
    await expect(svgToPngBlob(SVG, 10, 10, fake.deps)).rejects.toThrow("context");
    expect(fake.createObjectURL).not.toHaveBeenCalled();
  });

  it.each([
    [0, 10],
    [10, -1],
    [Number.NaN, 10],
    [10.5, 10],
  ])("rejects dimensions %s x %s", async (width, height) => {
    await expect(svgToPngBlob(SVG, width, height, fakeDeps().deps)).rejects.toThrow("positive integers");
  });
});
