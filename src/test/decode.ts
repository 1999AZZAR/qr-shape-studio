import { Resvg } from "@resvg/resvg-js";
import jsQR from "jsqr";

export interface Raster {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export function rasterize(svg: string, width: number): Raster {
  const image = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    background: "#ffffff",
    font: { loadSystemFonts: false },
  }).render();
  return { data: new Uint8ClampedArray(image.pixels), width: image.width, height: image.height };
}

/** Area-averaged shrink, so a large export is judged at the scale the decoder reads reliably. */
export function downsample(source: Raster, width: number): Raster {
  const height = Math.max(1, Math.round((source.height * width) / source.width));
  const scaleX = source.width / width;
  const scaleY = source.height / height;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const top = y * scaleY;
    const bottom = Math.min(source.height, (y + 1) * scaleY);
    for (let x = 0; x < width; x += 1) {
      const left = x * scaleX;
      const right = Math.min(source.width, (x + 1) * scaleX);
      const sum = [0, 0, 0, 0];
      let area = 0;
      for (let row = Math.floor(top); row < bottom; row += 1) {
        const rowWeight = Math.min(bottom, row + 1) - Math.max(top, row);
        for (let column = Math.floor(left); column < right; column += 1) {
          const weight = rowWeight * (Math.min(right, column + 1) - Math.max(left, column));
          const offset = (row * source.width + column) * 4;
          for (let channel = 0; channel < 4; channel += 1) {
            sum[channel] += source.data[offset + channel] * weight;
          }
          area += weight;
        }
      }
      for (let channel = 0; channel < 4; channel += 1) {
        data[(y * width + x) * 4 + channel] = sum[channel] / area;
      }
    }
  }
  return { data, width, height };
}

export function decode({ data, width, height }: Raster): string | null {
  return jsQR(data, width, height, { inversionAttempts: "dontInvert" })?.data ?? null;
}

export function decodeBoth({ data, width, height }: Raster): string | null {
  return jsQR(data, width, height, { inversionAttempts: "attemptBoth" })?.data ?? null;
}

export function pixelAt({ data, width }: Raster, x: number, y: number): number[] {
  const offset = (y * width + x) * 4;
  return Array.from(data.slice(offset, offset + 3));
}
