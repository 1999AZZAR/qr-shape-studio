import jsQR from "jsqr";

/** Scheme and host are case-insensitive and the solver upper-cases them. */
export function canonical(text: string): string {
  return text.replace(/^https?:\/\/[^/?#]*/i, (match) => match.toLowerCase());
}

function createCanvas(side: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  return canvas;
}

function withSize(svg: string, side: number): string {
  const root = svg.match(/<svg\b[^>]*>/)?.[0];
  if (!root) {
    return svg;
  }
  const sized = root
    .replace(/\swidth="[^"]*"/g, "")
    .replace(/\sheight="[^"]*"/g, "")
    .replace(/^<svg\b/, `<svg width="${side}" height="${side}"`);
  return svg.replace(root, sized);
}

async function raster(svg: string, side: number): Promise<HTMLCanvasElement> {
  const sized = withSize(svg, side);
  const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = createCanvas(side);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      throw new Error("Canvas 2D context unavailable");
    }
    // Transparent SVG pixels are (0,0,0,0); jsQR ignores alpha, so composite onto white first.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, side, side);
    ctx.drawImage(image, 0, 0, side, side);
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

function scaled(source: HTMLCanvasElement, side: number): HTMLCanvasElement {
  const canvas = createCanvas(side);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return canvas;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, side, side);
  return canvas;
}

/** Out of focus: every pixel averaged with its neighbours a fifth of a module away. */
function blurred(source: HTMLCanvasElement, modules: number): HTMLCanvasElement {
  const side = source.width;
  const canvas = createCanvas(side);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return canvas;
  }
  const d = side / modules / 5;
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
  const px = Math.round(modules * 3);
  const small = scaled(source, px);
  const side = Math.round(px * 2.4);
  const canvas = createCanvas(side);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return canvas;
  }
  ctx.fillStyle = "#d8d8d8";
  ctx.fillRect(0, 0, side, side);
  ctx.translate(side / 2, side / 2);
  ctx.rotate(0.12);
  ctx.globalAlpha = 0.75;
  ctx.drawImage(small, -px, -px, px * 2, px * 2);
  return canvas;
}

/** Whether an SVG reads as `text` from sharp to hopeless camera conditions. */
export async function isReadable(
  svg: string,
  modules: number,
  text: string,
  cancelled: () => boolean = () => false,
): Promise<boolean> {
  let base: HTMLCanvasElement;
  try {
    base = await raster(svg, Math.max(21, modules) * 10);
  } catch {
    return false;
  }
  const views = [
    () => base,
    () => scaled(base, modules * 5),
    () => scaled(base, Math.round(modules * 3.5)),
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
