export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function parseHex(hex: string): Rgb | null {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    return null;
  }
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  };
}

export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) {
    return 0;
  }
  const linear = [rgb.r, rgb.g, rgb.b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const light = Math.max(a, b);
  const dark = Math.min(a, b);
  return (light + 0.05) / (dark + 0.05);
}

export function isDarkOnLight(foreground: string, background: string): boolean {
  return relativeLuminance(foreground) < relativeLuminance(background);
}

export function contrastWarning(colors: string[], background: string): string | null {
  const worst = Math.min(...colors.map((color) => contrastRatio(color, background)));
  if (!Number.isFinite(worst)) {
    return null;
  }
  if (worst < 4.5) {
    return `Low contrast (${worst.toFixed(1)}:1). Aim for at least 4.5:1.`;
  }
  if (colors.some((color) => !isDarkOnLight(color, background))) {
    return "Light modules on a dark background may not scan in every app. Test with your phone before printing.";
  }
  return null;
}
