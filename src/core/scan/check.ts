import jsQR from "jsqr";

/** Scheme and host are case-insensitive and the solver upper-cases them. */
export function canonical(text: string): string {
  return text.replace(/^https?:\/\/[^/?#]*/i, (match) => match.toLowerCase());
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function svgAspect(svg: string): number {
  const root = svg.match(/<svg\b[^>]*>/)?.[0] ?? "";
  const width = Number(root.match(/\bwidth="([\d.]+)"/)?.[1]);
  const height = Number(root.match(/\bheight="([\d.]+)"/)?.[1]);
  if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
    return width / height;
  }
  const viewBox = root.match(/\bviewBox="([^"]+)"/)?.[1]?.trim().split(/\s+/).map(Number);
  if (viewBox && viewBox.length === 4 && viewBox[2] > 0 && viewBox[3] > 0) {
    return viewBox[2] / viewBox[3];
  }
  return 1;
}

function withSize(svg: string, width: number, height: number): string {
  const root = svg.match(/<svg\b[^>]*>/)?.[0];
  if (!root) {
    return svg;
  }
  const sized = root
    .replace(/\swidth="[^"]*"/g, "")
    .replace(/\sheight="[^"]*"/g, "")
    .replace(/^<svg\b/, `<svg width="${width}" height="${height}"`);
  return svg.replace(root, sized);
}

async function raster(svg: string, width: number, height: number): Promise<HTMLCanvasElement> {
  const sized = withSize(svg, width, height);
  const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      throw new Error("Canvas 2D context unavailable");
    }
    // Transparent SVG pixels are (0,0,0,0); jsQR ignores alpha, so composite onto white first.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function read(source: HTMLCanvasElement): string | null {
  const ctx = source.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return null;
  }
  const { data, width, height } = ctx.getImageData(0, 0, source.width, source.height);
  return jsQR(data, width, height, { inversionAttempts: "dontInvert" })?.data ?? null;
}

function scaled(source: HTMLCanvasElement, width: number, height: number): HTMLCanvasElement {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return canvas;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Out of focus: every pixel averaged with its neighbours a fifth of a module away. */
function blurred(source: HTMLCanvasElement, modules: number): HTMLCanvasElement {
  const canvas = createCanvas(source.width, source.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return canvas;
  }
  const d = source.width / modules / 5;
  const offsets: Array<[number, number]> = [
    [0, 0],
    [d, 0],
    [-d, 0],
    [0, d],
    [0, -d],
    [d, d],
    [-d, d],
    [d, -d],
    [-d, -d],
  ];
  offsets.forEach(([x, y], index) => {
    ctx.globalAlpha = 1 / (index + 1);
    ctx.drawImage(source, x, y);
  });
  return canvas;
}

/** Few pixels per module, tilted and washed out. */
function roughCopy(source: HTMLCanvasElement, modules: number): HTMLCanvasElement {
  const width = Math.max(1, Math.round(modules * 3));
  const height = Math.max(1, Math.round((width * source.height) / source.width));
  const small = scaled(source, width, height);
  const sideWidth = Math.max(1, Math.round(width * 2.4));
  const sideHeight = Math.max(1, Math.round((sideWidth * source.height) / source.width));
  const canvas = createCanvas(sideWidth, sideHeight);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return canvas;
  }
  ctx.fillStyle = "#d8d8d8";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(0.12);
  ctx.globalAlpha = 0.75;
  ctx.drawImage(small, -width, -height, width * 2, height * 2);
  return canvas;
}

/** Whether an SVG reads as `text` from sharp to hopeless camera conditions. */
export async function isReadable(
  svg: string,
  modules: number,
  text: string,
  cancelled: () => boolean = () => false,
): Promise<boolean> {
  const aspect = svgAspect(svg);
  const baseWidth = Math.round(Math.max(21, modules) * 10);
  const baseHeight = Math.max(1, Math.round(baseWidth / aspect));
  let base: HTMLCanvasElement;
  try {
    base = await raster(svg, baseWidth, baseHeight);
  } catch {
    return false;
  }
  const widthAt = (scale: number) => Math.max(1, Math.round(modules * scale));
  const views = [
    () => base,
    () => scaled(base, widthAt(5), Math.max(1, Math.round((widthAt(5) * base.height) / base.width))),
    () => scaled(base, widthAt(3.5), Math.max(1, Math.round((widthAt(3.5) * base.height) / base.width))),
    () => blurred(base, modules),
    () => roughCopy(base, modules),
  ];
  for (const view of views) {
    if (cancelled()) {
      return false;
    }
    const got = read(view());
    if (got === null || canonical(got) !== canonical(text)) {
      return false;
    }
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  }
  return true;
}
