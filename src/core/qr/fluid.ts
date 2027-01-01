import { encodeQRCode } from "./encoder";
import { gradientMarkup } from "./svg";
import type { QRConfig, QRResult } from "./types";
import { resolveQRConfig } from "./validator";

export type FluidEyeStyle = "rounded" | "circle" | "square";

export interface FluidConfig extends QRConfig {
  eyeStyle?: FluidEyeStyle;
  cornerRadius?: number;
}

const EYE_STYLES = new Set<FluidEyeStyle>(["rounded", "circle", "square"]);

function roundedRectPath(x: number, y: number, width: number, height: number, radius: number): string {
  const r = Math.min(radius, width / 2, height / 2);
  if (r <= 0) {
    return `M${x} ${y}H${x + width}V${y + height}H${x}Z`;
  }
  return [
    `M${x + r} ${y}`,
    `H${x + width - r}`,
    `Q${x + width} ${y} ${x + width} ${y + r}`,
    `V${y + height - r}`,
    `Q${x + width} ${y + height} ${x + width - r} ${y + height}`,
    `H${x + r}`,
    `Q${x} ${y + height} ${x} ${y + height - r}`,
    `V${y + r}`,
    `Q${x} ${y} ${x + r} ${y}`,
    "Z",
  ].join("");
}

function circlePath(cx: number, cy: number, radius: number): string {
  return `M${cx - radius} ${cy}a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0Z`;
}

function eyePath(style: FluidEyeStyle, x: number, y: number): string {
  if (style === "circle") {
    const cx = x + 3.5;
    const cy = y + 3.5;
    return `${circlePath(cx, cy, 3.5)}${circlePath(cx, cy, 2.5)}${circlePath(cx, cy, 1.5)}`;
  }
  const outerRadius = style === "rounded" ? 1.35 : 0;
  const holeRadius = style === "rounded" ? 0.95 : 0;
  const pupilRadius = style === "rounded" ? 0.75 : 0;
  return [
    roundedRectPath(x, y, 7, 7, outerRadius),
    roundedRectPath(x + 1, y + 1, 5, 5, holeRadius),
    roundedRectPath(x + 2, y + 2, 3, 3, pupilRadius),
  ].join("");
}

function cellPath(
  x: number,
  y: number,
  topLeft: number,
  topRight: number,
  bottomRight: number,
  bottomLeft: number,
): string {
  return [
    `M${x + topLeft} ${y}`,
    `H${x + 1 - topRight}`,
    `Q${x + 1} ${y} ${x + 1} ${y + topRight}`,
    `V${y + 1 - bottomRight}`,
    `Q${x + 1} ${y + 1} ${x + 1 - bottomRight} ${y + 1}`,
    `H${x + bottomLeft}`,
    `Q${x} ${y + 1} ${x} ${y + 1 - bottomLeft}`,
    `V${y + topLeft}`,
    `Q${x} ${y} ${x + topLeft} ${y}`,
    "Z",
  ].join("");
}

export async function generateFluidQRCode(config: FluidConfig): Promise<QRResult> {
  const eyeStyle = config.eyeStyle ?? "rounded";
  if (!EYE_STYLES.has(eyeStyle)) {
    throw new Error("eyeStyle must be rounded, circle, or square");
  }
  const cornerRadius = config.cornerRadius ?? 0.36;
  if (!Number.isFinite(cornerRadius) || cornerRadius < 0 || cornerRadius > 0.5) {
    throw new Error("cornerRadius must be between 0 and 0.5");
  }

  const resolved = resolveQRConfig(config);
  const modules = encodeQRCode(resolved.data, resolved.errorCorrection);
  const n = modules.length;
  const { background, margin, size } = resolved.export;
  const moduleSize = size / (n + margin * 2);
  const offset = margin * moduleSize;
  const isFinderCell = (row: number, column: number): boolean =>
    (row < 7 && column < 7) ||
    (row < 7 && column >= n - 7) ||
    (row >= n - 7 && column < 7);
  const isDark = (row: number, column: number): boolean =>
    row >= 0 && column >= 0 && row < n && column < n && modules[row][column] && !isFinderCell(row, column);

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Generated QR code">`,
    "<title>Generated QR code</title>",
  ];
  if (resolved.dot.gradient) {
    parts.push(gradientMarkup(resolved.dot.gradient, { origin: 0, size: n }));
  }
  if (background.type === "colored") {
    parts.push(
      `<rect x="0" y="0" width="${size}" height="${size}" fill="${background.color.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"/>`,
    );
  }
  const mainPaint = resolved.dot.gradient ? "url(#qr-paint-gradient)" : resolved.dot.color;
  const eyesMatch =
    resolved.dot.eyesMatchForeground ?? resolved.dot.finderColor === resolved.dot.color;
  const eyePaint =
    resolved.dot.gradient && eyesMatch ? "url(#qr-paint-gradient)" : resolved.dot.finderColor;
  const radius = cornerRadius;
  const mainPaths: string[] = [];
  for (let row = 0; row < n; row += 1) {
    for (let column = 0; column < n; column += 1) {
      if (!isDark(row, column)) {
        continue;
      }
      const up = isDark(row - 1, column);
      const down = isDark(row + 1, column);
      const left = isDark(row, column - 1);
      const right = isDark(row, column + 1);
      mainPaths.push(
        cellPath(
          column,
          row,
          !up && !left ? radius : 0,
          !up && !right ? radius : 0,
          !down && !right ? radius : 0,
          !down && !left ? radius : 0,
        ),
      );
    }
  }

  const eyes = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ]
    .map(([x, y]) => eyePath(eyeStyle, x, y))
    .join("");

  parts.push(
    `<g transform="translate(${offset} ${offset}) scale(${moduleSize})">`,
    `<path fill="${mainPaint}" d="${mainPaths.join("")}"/>`,
    `<path fill="${eyePaint}" fill-rule="evenodd" d="${eyes}"/>`,
    "</g>",
    "</svg>",
  );
  return {
    svg: parts.join(""),
    size,
    modules: n,
    errorCorrection: resolved.errorCorrection,
  };
}
