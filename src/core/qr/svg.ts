import type { CustomShape, DotShape, QRGradient, ResolvedQRConfig } from "./types";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function gradientMarkup(gradient: QRGradient): string {
  const stops = `<stop offset="0%" stop-color="${escapeXml(gradient.from)}"/><stop offset="100%" stop-color="${escapeXml(gradient.to)}"/>`;
  if (gradient.type === "radial") {
    return `<defs><radialGradient id="qr-paint-gradient" cx="50%" cy="50%" r="70%">${stops}</radialGradient></defs>`;
  }
  const radians = ((gradient.angle ?? 45) * Math.PI) / 180;
  const dx = Math.cos(radians) * 50;
  const dy = Math.sin(radians) * 50;
  const x1 = (50 - dx).toFixed(2);
  const y1 = (50 - dy).toFixed(2);
  const x2 = (50 + dx).toFixed(2);
  const y2 = (50 + dy).toFixed(2);
  return `<defs><linearGradient id="qr-paint-gradient" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">${stops}</linearGradient></defs>`;
}

function renderModule(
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
      return `<circle cx="${x + size / 2}" cy="${y + size / 2}" r="${size / 2}"/>`;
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

export function renderQRCodeSvg(modules: boolean[][], config: ResolvedQRConfig): string {
  const moduleCount = modules.length;
  const { background, margin, size } = config.export;
  const moduleSize = size / (moduleCount + margin * 2);
  const offset = margin * moduleSize;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Generated QR code" shape-rendering="geometricPrecision">`,
    "<title>Generated QR code</title>",
  ];

  if (config.dot.gradient) {
    parts.push(gradientMarkup(config.dot.gradient));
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

      const shapeToUse = isFinderPattern ? config.dot.finderShape : config.dot.shape;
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

  const mainFill = config.dot.gradient ? "url(#qr-paint-gradient)" : escapeXml(config.dot.color);
  const finderFill =
    config.dot.gradient && config.dot.finderColor === config.dot.color
      ? "url(#qr-paint-gradient)"
      : escapeXml(config.dot.finderColor);

  parts.push(`<g fill="${mainFill}">`);
  parts.push(mainDots.join(""));
  parts.push("</g>");

  parts.push(`<g fill="${finderFill}">`);
  parts.push(finderDots.join(""));
  parts.push("</g>");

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
