import jsQR from "jsqr";

export const MAX_QR_IMAGE_BYTES = 10 * 1024 * 1024;

export interface PixelRaster {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Reads a QR from RGBA pixels; accepts normal and inverted codes. */
export function decodeQrPixels(image: PixelRaster): string | null {
  if (image.width < 1 || image.height < 1 || image.data.length < image.width * image.height * 4) {
    return null;
  }
  const result = jsQR(image.data, image.width, image.height, { inversionAttempts: "attemptBoth" });
  return result && result.data.length > 0 ? result.data : null;
}

function contrastStretch(image: PixelRaster): PixelRaster {
  let min = 255;
  let max = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    const lum = 0.299 * image.data[i] + 0.587 * image.data[i + 1] + 0.114 * image.data[i + 2];
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  if (max - min < 24) {
    return image;
  }
  const range = max - min;
  const out = new Uint8ClampedArray(image.data.length);
  for (let i = 0; i < image.data.length; i += 4) {
    out[i] = ((image.data[i] - min) / range) * 255;
    out[i + 1] = ((image.data[i + 1] - min) / range) * 255;
    out[i + 2] = ((image.data[i + 2] - min) / range) * 255;
    out[i + 3] = image.data[i + 3];
  }
  return { data: out, width: image.width, height: image.height };
}

interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // Fall through to an <img> element for formats such as SVG.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return {
      source: image,
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
      release: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("That image could not be read. Choose another.");
  }
}

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const IMAGE_EXTENSIONS = /\.(?:png|jpe?g|webp|gif|svg|bmp|avif)$/i;

/** Reads an uploaded or dropped QR image in the browser, trying several sizes and contrast. */
export async function decodeQrFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/") && !(file.type === "" && IMAGE_EXTENSIONS.test(file.name))) {
    throw new Error("That file is not an image. Choose a QR image.");
  }
  if (file.size > MAX_QR_IMAGE_BYTES) {
    throw new Error("That image is over 10 MB. Choose a smaller image.");
  }
  const loaded = await loadImage(file);
  try {
    const longest = Math.max(loaded.width, loaded.height);
    if (longest < 1) {
      throw new Error("That image is empty. Choose another.");
    }
    const targets: number[] = [];
    for (const limit of [2000, 1400, 900, 600]) {
      const size = Math.max(1, Math.round(Math.min(longest, limit)));
      if (!targets.includes(size)) {
        targets.push(size);
      }
    }
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      throw new Error("Canvas 2D context unavailable");
    }
    for (const target of targets) {
      const scale = target / longest;
      const width = Math.max(1, Math.round(loaded.width * scale));
      const height = Math.max(1, Math.round(loaded.height * scale));
      if (width < 24 || height < 24) {
        continue;
      }
      canvas.width = width;
      canvas.height = height;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      let raster: PixelRaster;
      try {
        context.drawImage(loaded.source, 0, 0, width, height);
        const pixels = context.getImageData(0, 0, width, height);
        raster = { data: pixels.data, width, height };
      } catch {
        throw new Error("That image could not be read. Choose another.");
      }
      const found = decodeQrPixels(raster);
      if (found !== null) {
        return found;
      }
      await nextTask();
      const boosted = decodeQrPixels(contrastStretch(raster));
      if (boosted !== null) {
        return boosted;
      }
    }
    throw new Error("No QR code found in that image. Try a sharper, closer crop with the code filling more of the frame.");
  } finally {
    loaded.release();
  }
}

function truncate(value: string, maxLength = 36): string {
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength - 1)}…` : trimmed;
}

function wifiLabel(text: string): string | null {
  if (!/^WIFI:/i.test(text)) {
    return null;
  }
  const fields = new Map<string, string>();
  const body = text.slice(5);
  let part = "";
  let escaped = false;
  const pieces: string[] = [];
  for (const character of body) {
    if (escaped) {
      part += character;
      escaped = false;
    } else if (character === "\\") {
      escaped = true;
    } else if (character === ";") {
      pieces.push(part);
      part = "";
    } else {
      part += character;
    }
  }
  if (part) {
    pieces.push(part);
  }
  for (const piece of pieces) {
    const colon = piece.indexOf(":");
    if (colon <= 0) {
      continue;
    }
    fields.set(piece.slice(0, colon).toUpperCase(), piece.slice(colon + 1));
  }
  const ssid = fields.get("S");
  return ssid ? `Wi-Fi network “${truncate(ssid)}”` : "Wi-Fi network";
}

function vcardLabel(text: string): string | null {
  if (!/^BEGIN:VCARD/i.test(text.trim())) {
    return null;
  }
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const name = /^FN[^:]*:(.+)$/im.exec(unfolded)?.[1] ?? /^N[^:]*:([^;\r\n]+)/im.exec(unfolded)?.[1];
  return name ? `Contact card “${truncate(name.replace(/\\,/g, ","))}”` : "Contact card";
}

/** Short human label for common QR payload types (Wi-Fi, vCard, mailto, tel, geo, links). */
export function describeQrContent(raw: string): string {
  const text = raw.trim();
  const wifi = wifiLabel(text);
  if (wifi) {
    return wifi;
  }
  const vcard = vcardLabel(text);
  if (vcard) {
    return vcard;
  }
  if (/^BEGIN:VEVENT/i.test(text)) {
    return "Calendar event";
  }
  if (/^otpauth:\/\//i.test(text)) {
    return "Authenticator code";
  }
  const mail = /^(?:mailto|MATMSG:TO):([^?\s;:]+)/i.exec(text)?.[1];
  if (mail) {
    return `Email to ${truncate(mail)}`;
  }
  if (/^(?:mailto|MATMSG:)/i.test(text)) {
    return "Email";
  }
  const sms = /^(?:SMSTO|sms):([^?:]+)/i.exec(text)?.[1];
  if (sms) {
    return `Text message to ${truncate(sms)}`;
  }
  const phone = /^tel:([+\d().\-\s]+)/i.exec(text)?.[1];
  if (phone) {
    return `Phone number ${truncate(phone)}`;
  }
  const geo = /^geo:(-?[\d.]+),(-?[\d.]+)/i.exec(text);
  if (geo) {
    return `Location ${geo[1]}, ${geo[2]}`;
  }
  if (/^https?:\/\//i.test(text)) {
    try {
      return `Link ${truncate(new URL(text).hostname.replace(/^www\./, ""))}`;
    } catch {
      return "Link";
    }
  }
  return "Text";
}
