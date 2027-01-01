export interface PngDeps {
  createImage: () => HTMLImageElement;
  createCanvas: () => HTMLCanvasElement;
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
}

const browserDeps: PngDeps = {
  createImage: () => new Image(),
  createCanvas: () => document.createElement("canvas"),
  createObjectURL: (blob) => URL.createObjectURL(blob),
  revokeObjectURL: (url) => URL.revokeObjectURL(url),
};

export function svgBlob(svg: string): Blob {
  return new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
}

function loadImage(image: HTMLImageElement, url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("The SVG could not be loaded as an image"));
    image.src = url;
  });
}

function encodePng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      // Browsers yield null, not an exception, for a canvas too large to back.
      if (blob && blob.size > 0) {
        resolve(blob);
      } else {
        reject(new Error("The canvas could not be encoded as PNG"));
      }
    }, "image/png");
  });
}

export async function svgToPngBlob(
  svg: string,
  width: number,
  height: number,
  deps: PngDeps = browserDeps,
): Promise<Blob> {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error("PNG width and height must be positive integers");
  }
  const canvas = deps.createCanvas();
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context unavailable");
  }
  const url = deps.createObjectURL(svgBlob(svg));
  try {
    const image = deps.createImage();
    await loadImage(image, url);
    context.drawImage(image, 0, 0, width, height);
    return await encodePng(canvas);
  } finally {
    deps.revokeObjectURL(url);
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  // Revoking in the same tick can cancel the download before the browser has read the URL.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
