import type { QRMatrix } from "./encoder";
import type { CustomShape, DotShape, QRGradient, ResolvedQRConfig } from "./types";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export const GRADIENT_ID = "qr-paint-gradient";

/** Square the gradient spans, in the user space of whatever it paints. */
export interface GradientArea {
  origin: number;
  size: number;
}

// userSpaceOnUse keeps one ramp across the whole code; the default restarts it inside every module.
export function gradientMarkup(gradient: QRGradient, { origin, size }: GradientArea): string {
  const stops = `<stop offset="0%" stop-color="${escapeXml(gradient.from)}"/><stop offset="100%" stop-color="${escapeXml(gradient.to)}"/>`;
  const centre = origin + size / 2;
  if (gradient.type === "radial") {
    return `<defs><radialGradient id="${GRADIENT_ID}" gradientUnits="userSpaceOnUse" cx="${centre}" cy="${centre}" r="${size * 0.7}">${stops}</radialGradient></defs>`;
  }
  const radians = ((gradient.angle ?? 45) * Math.PI) / 180;
  const dx = (Math.cos(radians) * size) / 2;
  const dy = (Math.sin(radians) * size) / 2;
  const at = (value: number) => value.toFixed(2);
  return `<defs><linearGradient id="${GRADIENT_ID}" gradientUnits="userSpaceOnUse" x1="${at(centre - dx)}" y1="${at(centre - dy)}" x2="${at(centre + dx)}" y2="${at(centre + dy)}">${stops}</linearGradient></defs>`;
}

const CIRCLE_RADIUS = 0.54;
const SPARSE_SHAPES: ReadonlySet<DotShape> = new Set(["circle", "diamond", "custom"]);

export function renderModule(
  shape: DotShape,
  x: number,
  y: number,
  size: number,
  custom?: CustomShape,
): string {
  switch (shape) {
    case "square":
      return `<rect x="${x}" y="${y}" width="${size}" height="${size}"/>`;
    case "rounded":
      return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.28}" ry="${size * 0.28}"/>`;
    case "circle":
      // Slightly larger than the module so neighbouring dots touch; smaller dots fail the scan gate.
      return `<circle cx="${x + size / 2}" cy="${y + size / 2}" r="${size * CIRCLE_RADIUS}"/>`;
    case "diamond": {
      const centerX = x + size / 2;
      const centerY = y + size / 2;
      return `<path d="M ${centerX} ${y} L ${x + size} ${centerY} L ${centerX} ${y + size} L ${x} ${centerY} Z"/>`;
    }
    case "custom": {
      if (!custom) {
        throw new Error("Custom shape definition is missing");
      }

      const [minX, minY, width, height] = custom.viewBox.trim().split(/\s+/).map(Number);
      const scaleX = size / width;
      const scaleY = size / height;
      return `<path d="${escapeXml(custom.path)}" transform="translate(${x} ${y}) scale(${scaleX} ${scaleY}) translate(${-minX} ${-minY})"/>`;
    }
    default:
      throw new Error(`Unsupported dot shape: ${shape satisfies never}`);
  }
}

/** Row/column centres of the alignment patterns for a symbol that is `moduleCount` wide. */
export function alignmentCentres(moduleCount: number): number[] {
  const version = (moduleCount - 17) / 4;
  if (version < 2) {
    return [];
  }
  const count = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((moduleCount - 13) / (count * 2 - 2)) * 2;
  const centres = [6];
  for (let centre = moduleCount - 7; centres.length < count; centre -= step) {
    centres.splice(1, 0, centre);
  }
  return centres;
}

function isAlignmentModule(row: number, column: number, moduleCount: number, centres: number[]): boolean {
  const last = moduleCount - 7;
  return centres.some((centreRow) =>
    centres.some((centreColumn) => {
      const onFinder =
        (centreRow === 6 && (centreColumn === 6 || centreColumn === last)) || (centreRow === last && centreColumn === 6);
      return !onFinder && Math.abs(row - centreRow) <= 2 && Math.abs(column - centreColumn) <= 2;
    }),
  );
}

export function squareRing(x: number, y: number, size: number): string {
  return [
    [0, 7],
    [1, 5],
    [2, 3],
  ]
    .map(([inset, span]) => `M${x + inset * size} ${y + inset * size}h${span * size}v${span * size}h${-span * size}Z`)
    .join("");
}

export function circleRing(x: number, y: number, size: number): string {
  const centreX = x + size * 3.5;
  const centreY = y + size * 3.5;
  return [3.5, 2.5, 1.5]
    .map((units) => {
      const radius = units * size;
      return `M${centreX - radius} ${centreY}a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0Z`;
    })
    .join("");
}

export function roundedRing(x: number, y: number, size: number): string {
  return (
    [
      [0, 7, 1.35],
      [1, 5, 0.95],
      [2, 3, 0.75],
    ] as const
  )
    .map(([inset, span, corner]) => {
      const left = x + inset * size;
      const top = y + inset * size;
      const right = left + span * size;
      const bottom = top + span * size;
      const radius = corner * size;
      return `M${left + radius} ${top}H${right - radius}Q${right} ${top} ${right} ${top + radius}V${bottom - radius}Q${right} ${bottom} ${right - radius} ${bottom}H${left + radius}Q${left} ${bottom} ${left} ${bottom - radius}V${top + radius}Q${left} ${top} ${left + radius} ${top}Z`;
    })
    .join("");
}

export function facetedRing(x: number, y: number, size: number): string {
  return (
    [
      [0, 7, 2],
      [1, 5, 1.3],
      [2, 3, 0.8],
    ] as const
  )
    .map(([inset, span, cut]) => {
      const left = x + inset * size;
      const top = y + inset * size;
      const right = left + span * size;
      const bottom = top + span * size;
      const chamfer = cut * size;
      return `M${left + chamfer} ${top}H${right - chamfer}L${right} ${top + chamfer}V${bottom - chamfer}L${right - chamfer} ${bottom}H${left + chamfer}L${left} ${bottom - chamfer}V${top + chamfer}Z`;
    })
    .join("");
}

export function renderQRCodeSvg(modules: QRMatrix, config: ResolvedQRConfig): string {
  const moduleCount = modules.length;
  const { background, margin, size } = config.export;
  const moduleSize = size / (moduleCount + margin * 2);
  const offset = margin * moduleSize;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Generated QR code" shape-rendering="geometricPrecision">`,
    "<title>Generated QR code</title>",
  ];

  if (config.dot.gradient) {
    parts.push(gradientMarkup(config.dot.gradient, { origin: offset, size: moduleCount * moduleSize }));
  }

  if (background.type === "colored") {
    parts.push(`<rect x="0" y="0" width="${size}" height="${size}" fill="${escapeXml(background.color)}"/>`);
  }

  const logo = config.logo
    ? (() => {
        const logoSize = size * config.logo.sizeRatio;
        const logoPadding = logoSize * config.logo.paddingRatio;
        const logoPlateSize = logoSize + logoPadding * 2;
        const logoPlatePosition = (size - logoPlateSize) / 2;
        const logoPosition = (size - logoSize) / 2;
        return {
          ...config.logo,
          logoSize,
          logoPlateSize,
          logoPlatePosition,
          logoPosition,
          logoRadius: logoPlateSize * 0.08,
        };
      })()
    : null;

  const coversModule = (row: number, column: number): boolean => {
    if (!logo || !logo.showPlate) {
      return false;
    }
    const x = offset + (column + 0.5) * moduleSize;
    const y = offset + (row + 0.5) * moduleSize;
    return (
      x >= logo.logoPlatePosition &&
      x <= logo.logoPlatePosition + logo.logoPlateSize &&
      y >= logo.logoPlatePosition &&
      y <= logo.logoPlatePosition + logo.logoPlateSize
    );
  };

  const mainDots: string[] = [];
  const finderDots: string[] = [];
  const { finderShape } = config.dot;
  // Corner markers are drawn whole: separate modules leave hairline seams and, once shaped, scan poorly.
  const composedEye =
    finderShape === "circle"
      ? circleRing
      : finderShape === "diamond"
        ? facetedRing
        : finderShape === "rounded"
          ? roundedRing
          : finderShape === "square"
            ? squareRing
            : null;
  // Sparse data shapes keep alignment patterns solid so scanners can still locate them.
  const solidAlignment = SPARSE_SHAPES.has(config.dot.shape) ? alignmentCentres(moduleCount) : [];

  for (let row = 0; row < moduleCount; row += 1) {
    for (let column = 0; column < moduleCount; column += 1) {
      if (!modules[row][column]) {
        continue;
      }

      const isFinderPattern =
        (row < 7 && column < 7) ||
        (row < 7 && column >= moduleCount - 7) ||
        (row >= moduleCount - 7 && column < 7);

      if (!isFinderPattern && coversModule(row, column)) {
        continue;
      }

      if (isFinderPattern && composedEye) {
        continue;
      }

      const shapeToUse = isFinderPattern
        ? finderShape
        : isAlignmentModule(row, column, moduleCount, solidAlignment)
          ? "square"
          : config.dot.shape;
      const dotSvg = renderModule(
        shapeToUse,
        offset + column * moduleSize,
        offset + row * moduleSize,
        moduleSize,
        config.dot.custom,
      );

      if (isFinderPattern) {
        finderDots.push(dotSvg);
      } else {
        mainDots.push(dotSvg);
      }
    }
  }

  if (composedEye) {
    const far = offset + (moduleCount - 7) * moduleSize;
    const rings = [
      [offset, offset],
      [far, offset],
      [offset, far],
    ]
      .map(([x, y]) => composedEye(x, y, moduleSize))
      .join("");
    finderDots.push(`<path fill-rule="evenodd" d="${rings}"/>`);
  }

  const mainFill = config.dot.gradient ? `url(#${GRADIENT_ID})` : escapeXml(config.dot.color);
  const eyesMatch = config.dot.eyesMatchForeground ?? config.dot.finderColor === config.dot.color;
  const finderFill =
    config.dot.gradient && eyesMatch ? `url(#${GRADIENT_ID})` : escapeXml(config.dot.finderColor);

  // Custom modules carry their own transform, which would restart a gradient in each one, so they clip it instead.
  const paint = (id: string, dots: string[], fill: string, custom: boolean): string =>
    custom && fill.startsWith("url(")
      ? `<clipPath id="${id}">${dots.join("")}</clipPath><rect width="${size}" height="${size}" fill="${fill}" clip-path="url(#${id})"/>`
      : `<g fill="${fill}">${dots.join("")}</g>`;

  parts.push(paint("qr-dot-clip", mainDots, mainFill, config.dot.shape === "custom"));
  parts.push(paint("qr-eye-clip", finderDots, finderFill, finderShape === "custom"));

  if (logo) {
    if (logo.showPlate) {
      parts.push(
        `<rect x="${logo.logoPlatePosition}" y="${logo.logoPlatePosition}" width="${logo.logoPlateSize}" height="${logo.logoPlateSize}" rx="${logo.logoRadius}" ry="${logo.logoRadius}" fill="${escapeXml(logo.backgroundColor)}"/>`,
      );
    }

    parts.push(
      `<image href="${escapeXml(logo.src)}" x="${logo.logoPosition}" y="${logo.logoPosition}" width="${logo.logoSize}" height="${logo.logoSize}" preserveAspectRatio="xMidYMid meet"/>`,
    );
  }

  parts.push("</svg>");
  return parts.join("");
}
