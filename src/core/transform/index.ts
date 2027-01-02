export interface TransformOptions {
  rotate?: number;
  skewX?: number;
  skewY?: number;
  flipX?: boolean;
  flipY?: boolean;
  scale?: number;
}

export const IDENTITY_TRANSFORM: Required<TransformOptions> = {
  rotate: 0,
  skewX: 0,
  skewY: 0,
  flipX: false,
  flipY: false,
  scale: 1,
};

export function isIdentityTransform(options: TransformOptions): boolean {
  return (options.rotate ?? 0) === 0 &&
    (options.skewX ?? 0) === 0 &&
    (options.skewY ?? 0) === 0 &&
    (options.flipX ?? false) === false &&
    (options.flipY ?? false) === false &&
    (options.scale ?? 1) === 1;
}

function validateRange(value: number, min: number, max: number, name: string, unit = ""): void {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${name} must be between ${min} and ${max}${unit}.`);
  }
}

// Read quoted attributes from the generated SVG markup in both Node and the browser.
function readAttributes(markup: string): Map<string, { value: string; source: string }> {
  return new Map(
    Array.from(markup.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g), ([source, name, double, single]) =>
      [name, { value: double ?? single, source }],
    ),
  );
}

function pixelLength(value?: string): number {
  const length = Number(value?.trim().replace(/px$/, ""));
  return Number.isFinite(length) && length > 0 ? length : NaN;
}

function readSvg(innerSvg: string) {
  const root = innerSvg.trim().replace(/^<\?xml\s+[^?]*\?>\s*/, "")
    .match(/^<svg\b((?:"[^"]*"|'[^']*'|[^"'<>])*)>([\s\S]*)<\/svg\s*>$/);
  if (!root) {
    throw new Error("A generated QR SVG is required.");
  }

  const attributes = readAttributes(root[1]);
  const viewBox = attributes.get("viewBox")?.value.trim().split(/[\s,]+/).map(Number);
  if (!viewBox || viewBox.length !== 4 || !viewBox.every(Number.isFinite) || viewBox[2] <= 0 || viewBox[3] <= 0) {
    throw new Error("The QR SVG must have a valid viewBox.");
  }

  const [x, y, viewWidth, viewHeight] = viewBox;
  const sourceWidth = pixelLength(attributes.get("width")?.value);
  const sourceHeight = pixelLength(attributes.get("height")?.value);
  const viewAspect = viewHeight / viewWidth;
  const viewportAspect = Number.isFinite(sourceWidth) && Number.isFinite(sourceHeight)
    ? sourceHeight / sourceWidth
    : viewAspect;
  const viewportHeight = viewWidth * viewportAspect;
  const content = root[2];
  const background = Math.abs(viewportAspect / viewAspect - 1) < 0.000001
    ? readBackground(content, x, y, viewWidth, viewHeight)
    : undefined;

  for (const name of ["x", "y", "width", "height", "viewBox"]) {
    attributes.delete(name);
  }
  const preserved = Array.from(attributes.values(), ({ source }) => ` ${source}`).join("");
  const nested = `<svg width="${viewWidth}" height="${viewportHeight}" viewBox="${viewBox.join(" ")}"${preserved}>${content}</svg>`;
  return { nested, background, viewWidth, viewportHeight };
}

function readBackground(content: string, x: number, y: number, width: number, height: number): string | undefined {
  const artwork = content.replace(/^\s*(?:(?:<!--[\s\S]*?-->|<(title|desc|defs)\b[^>]*>[\s\S]*?<\/\1>)\s*)*/, "");
  const rect = artwork.match(/^<rect\b((?:"[^"]*"|'[^']*'|[^"'<>])*)>/);
  if (!rect) return undefined;

  const attrs = readAttributes(rect[1]);
  const value = (name: string) => attrs.get(name)?.value;
  const coversViewBox = Number(value("x") ?? 0) === x &&
    Number(value("y") ?? 0) === y &&
    Number(value("width")) === width &&
    Number(value("height")) === height;
  const changesCoverage = ["transform", "style", "class", "clip-path", "mask", "filter", "visibility", "display", "opacity", "fill-opacity"]
    .some((name) => attrs.has(name)) || Number(value("rx") ?? 0) !== 0 || Number(value("ry") ?? 0) !== 0;
  // Duplicate only simple solid paint. The source rect still paints the artwork itself.
  const fill = value("fill")?.trim();
  if (coversViewBox && !changesCoverage && fill &&
    /^(?:#[\da-f]{3}|#[\da-f]{6}|[a-z]+)$/i.test(fill) &&
    !/^(?:none|transparent|currentcolor|inherit|initial|unset|revert)$/i.test(fill)) {
    return fill;
  }
  return undefined;
}

export function transformSvg(innerSvg: string, width: number, options: TransformOptions = {}): {
  svg: string;
  width: number;
  height: number;
  /** Ratio of the padded viewBox width to the source viewBox width. */
  scaleFactor: number;
} {
  const { rotate = 0, skewX = 0, skewY = 0, flipX = false, flipY = false, scale = 1 } = options;
  validateRange(rotate, -30, 30, "Rotation", " degrees");
  validateRange(skewX, -20, 20, "Horizontal skew", " degrees");
  validateRange(skewY, -20, 20, "Vertical skew", " degrees");
  validateRange(scale, 0.5, 1.2, "Scale");
  if (typeof flipX !== "boolean" || typeof flipY !== "boolean") {
    throw new Error("Flip options must be booleans.");
  }
  if (!Number.isFinite(width) || width <= 0) {
    throw new Error("Width must be a positive number.");
  }

  const { nested, background, viewWidth, viewportHeight } = readSvg(innerSvg);
  const radians = Math.PI / 180;
  const cos = Math.cos(rotate * radians);
  const sin = Math.sin(rotate * radians);
  const shearX = Math.tan(skewX * radians);
  const shearY = Math.tan(skewY * radians);
  const scaleX = flipX ? -scale : scale;
  const scaleY = flipY ? -scale : scale;
  // SVG applies scale and flips first, then skewY, skewX, and rotation.
  const a = (cos * (1 + shearX * shearY) - sin * shearY) * scaleX;
  const b = (sin * (1 + shearX * shearY) + cos * shearY) * scaleX;
  const c = (cos * shearX - sin) * scaleY;
  const d = (sin * shearX + cos) * scaleY;

  // The transformed rectangle is centered, so each extent is the sum of its projected sides.
  // Retain at least the source canvas size so scaling down adds padding.
  const paddedWidth = Math.max(viewWidth, Math.abs(a) * viewWidth + Math.abs(c) * viewportHeight);
  const paddedHeight = Math.max(viewportHeight, Math.abs(b) * viewWidth + Math.abs(d) * viewportHeight);
  const height = width * (paddedHeight / paddedWidth);
  const tx = (paddedWidth - a * viewWidth - c * viewportHeight) / 2;
  const ty = (paddedHeight - b * viewWidth - d * viewportHeight) / 2;
  const changesCanvas = scale !== 1 || rotate !== 0 || skewX !== 0 || skewY !== 0;
  const padding = background && changesCanvas
    ? `<rect width="${paddedWidth}" height="${paddedHeight}" fill="${background}"/>`
    : "";
  const artwork = isIdentityTransform(options)
    ? nested
    : `<g transform="matrix(${a} ${b} ${c} ${d} ${tx} ${ty})">${nested}</g>`;

  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${paddedWidth} ${paddedHeight}">${padding}${artwork}</svg>`,
    width,
    height,
    scaleFactor: paddedWidth / viewWidth,
  };
}
