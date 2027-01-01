import QRCode from "qrcode";
import type { ErrorCorrection } from "./types";

export type QRMatrix = ReadonlyArray<ReadonlyArray<boolean>>;

// Colour, shape, margin and size edits re-render the same payload, so only a few matrices are ever live.
const CACHE_LIMIT = 4;
const cache = new Map<string, QRMatrix>();

export function clearEncoderCache(): void {
  cache.clear();
}

export function encodeQRCode(data: string, errorCorrection: ErrorCorrection): QRMatrix {
  const key = `${errorCorrection}\u0000${data}`;
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }

  const qr = QRCode.create(data, {
    errorCorrectionLevel: errorCorrection,
  });
  const count = qr.modules.size;
  const matrix = Array.from({ length: count }, (_, row) =>
    Array.from({ length: count }, (_, column) => Boolean(qr.modules.get(row, column))),
  );

  cache.set(key, matrix);
  if (cache.size > CACHE_LIMIT) {
    cache.delete(cache.keys().next().value as string);
  }
  return matrix;
}
