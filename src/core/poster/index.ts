export type PosterTemplate = "stack" | "wide" | "circle";

export interface PosterOptions {
  innerSvg: string;
  width: number;
  template: PosterTemplate;
  title: string;
  subtitle: string;
  footer: string;
  background: string;
  accent: string;
}

export interface PosterResult {
  svg: string;
  width: number;
  height: number;
}

const TEMPLATES = new Set<PosterTemplate>(["stack", "wide", "circle"]);

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return [];
  }
  const lines: string[] = [];
  let current = "";
  let truncated = false;
  const allChars = words.join(" ").length;
  for (const word of words) {
    const parts = word.length > maxChars ? word.match(new RegExp(`.{1,${maxChars}}`, "g")) ?? [word] : [word];
    for (const part of parts) {
      const next = current ? `${current} ${part}` : part;
      if (next.length <= maxChars) {
        current = next;
      } else {
        if (current) {
          lines.push(current);
        }
        if (lines.length >= maxLines) {
          truncated = true;
          break;
        }
        current = part;
      }
    }
    if (truncated) {
      break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length >= maxLines) {
    truncated = true;
  }
  if (truncated && lines.length) {
    const kept = lines.join(" ").length;
    if (kept < allChars) {
      lines[lines.length - 1] = `${lines[lines.length - 1].replace(/[\s,.;:!?-]+$/, "")}…`;
    }
  }
  return lines;
}

function textBlock(
  lines: string[],
  x: number,
  startY: number,
  lineHeight: number,
  fontSize: number,
  fill: string,
  anchor: "start" | "middle" = "middle",
  weight = 800,
): string {
  return lines
    .map(
      (line, index) =>
        `<text x="${x}" y="${startY + index * lineHeight}" text-anchor="${anchor}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="${weight}" fill="${escapeXml(fill)}">${escapeXml(line)}</text>`,
    )
    .join("");
}

function splitInnerSvg(innerSvg: string): { content: string; viewBox: string } {
  const trimmed = innerSvg.trim();
  const root = trimmed.match(/^<svg\b[^>]*>/)?.[0] ?? "";
  const viewBox = root.match(/\bviewBox="([^"]+)"/)?.[1] ?? "0 0 100 100";
  const content = trimmed
    .replace(/^<svg\b[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replace(/<title>[\s\S]*?<\/title>/, "");
  return { content, viewBox };
}

export function wrapPoster(options: PosterOptions): PosterResult {
  if (!TEMPLATES.has(options.template)) {
    throw new Error("template must be stack, wide, or circle");
  }
  if (!options.innerSvg.trim()) {
    throw new Error("A generated QR SVG is required before making a poster");
  }
  const width = Math.round(Math.max(256, options.width));
  const background = options.background;
  const accent = options.accent;
  const qrBackground = "#ffffff";
  const title = options.title.trim();
  const subtitle = options.subtitle.trim();
  const footer = options.footer.trim();

  let height: number;
  if (options.template === "stack") {
    height = Math.round(width * 1.32);
  } else if (options.template === "wide") {
    height = Math.round(width * 0.62);
  } else {
    height = Math.round(width * 1.18);
  }

  const qrSize = Math.round(
    options.template === "stack"
      ? width * 0.64
      : options.template === "wide"
        ? Math.min(height * 0.72, width * 0.4)
        : width * 0.56,
  );

  const { content: innerContent, viewBox: innerViewBox } = splitInnerSvg(options.innerSvg);

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="QR poster">`,
    "<title>QR poster</title>",
    `<rect x="0" y="0" width="${width}" height="${height}" fill="${escapeXml(background)}"/>`,
  ];

  if (options.template === "stack") {
    const pad = Math.round(width * 0.07);
    const titleSize = Math.round(width * 0.095);
    const subtitleSize = Math.round(width * 0.036);
    const footerSize = Math.round(width * 0.034);
    const qrX = Math.round((width - qrSize) / 2);
    const qrY = Math.round(height * 0.255);
    const platePad = Math.round(qrSize * 0.045);
    const footerHeight = Math.round(height * 0.085);
    const footerY = height - pad - footerHeight;
    parts.push(
      `<circle cx="${width - pad * 0.5}" cy="${pad * 0.7}" r="${Math.round(width * 0.16)}" fill="${escapeXml(accent)}" opacity="0.12"/>`,
      `<circle cx="${pad * 0.5}" cy="${height - pad * 0.8}" r="${Math.round(width * 0.13)}" fill="${escapeXml(accent)}" opacity="0.12"/>`,
      `<rect x="${pad}" y="${pad * 0.7}" width="${Math.round(width * 0.22)}" height="8" rx="4" fill="${escapeXml(accent)}"/>`,
    );
    const titleLines = wrapText(title, 18, 2);
    parts.push(textBlock(titleLines, width / 2, pad + titleSize, titleSize * 1.05, titleSize, accent));
    const afterTitle = pad + titleSize + titleLines.length * titleSize * 1.05;
    if (subtitle) {
      const subLines = wrapText(subtitle, 38, 2);
      parts.push(
        textBlock(
          subLines,
          width / 2,
          afterTitle + subtitleSize * 0.2,
          subtitleSize * 1.35,
          subtitleSize,
          accent,
          "middle",
          600,
        ),
      );
    }
    parts.push(
      `<rect x="${qrX - platePad}" y="${qrY - platePad}" width="${qrSize + platePad * 2}" height="${qrSize + platePad * 2}" rx="${Math.round(qrSize * 0.06)}" fill="${escapeXml(qrBackground)}"/>`,
      `<svg x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" viewBox="${escapeXml(innerViewBox)}">${innerContent}</svg>`,
    );
    if (footer) {
      parts.push(
        `<rect x="${pad}" y="${footerY}" width="${width - pad * 2}" height="${footerHeight}" rx="${footerHeight / 2}" fill="${escapeXml(accent)}"/>`,
      );
      const footerLines = wrapText(footer, 34, 1);
      parts.push(
        textBlock(
          footerLines,
          width / 2,
          footerY + footerHeight * 0.62,
          footerSize * 1.2,
          footerSize,
          background,
          "middle",
          800,
        ),
      );
    }
  } else if (options.template === "wide") {
    const pad = Math.round(height * 0.085);
    const qrX = pad;
    const qrY = Math.round((height - qrSize) / 2);
    const textX = qrX + qrSize + Math.round(width * 0.055);
    const maxTextWidth = width - textX - pad;
    const titleSize = Math.round(height * 0.145);
    const subtitleSize = Math.round(height * 0.046);
    const footerSize = Math.round(height * 0.042);
    const platePad = Math.round(qrSize * 0.05);
    parts.push(
      `<rect x="0" y="0" width="${Math.round(width * 0.018)}" height="${height}" fill="${escapeXml(accent)}"/>`,
      `<circle cx="${width - pad * 0.4}" cy="${pad * 0.35}" r="${Math.round(height * 0.2)}" fill="${escapeXml(accent)}" opacity="0.12"/>`,
      `<rect x="${qrX - platePad}" y="${qrY - platePad}" width="${qrSize + platePad * 2}" height="${qrSize + platePad * 2}" rx="${Math.round(qrSize * 0.07)}" fill="${escapeXml(qrBackground)}"/>`,
      `<svg x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" viewBox="${escapeXml(innerViewBox)}">${innerContent}</svg>`,
    );
    const titleChars = Math.max(8, Math.floor(maxTextWidth / (titleSize * 0.56)));
    const titleLines = wrapText(title, titleChars, 2);
    const titleY = Math.round(height * 0.24);
    parts.push(textBlock(titleLines, textX, titleY, titleSize * 1.02, titleSize, accent, "start"));
    let cursor = titleY + (titleLines.length - 1) * titleSize * 1.02 + subtitleSize * 1.6;
    if (subtitle) {
      const subChars = Math.max(12, Math.floor(maxTextWidth / (subtitleSize * 0.52)));
      const subLines = wrapText(subtitle, subChars, 3);
      parts.push(textBlock(subLines, textX, cursor, subtitleSize * 1.4, subtitleSize, accent, "start", 600));
      cursor += subLines.length * subtitleSize * 1.4;
    }
    if (footer) {
      const footerChars = Math.max(12, Math.floor(maxTextWidth / (footerSize * 0.52)));
      const footerLines = wrapText(footer, footerChars, 2);
      const pillHeight = Math.round(footerSize * 2.1);
      const pillWidth = Math.min(
        maxTextWidth,
        Math.max(...footerLines.map((line) => line.length)) * footerSize * 0.56 + footerSize * 1.6,
      );
      const pillY = Math.min(height - pad - pillHeight, cursor + height * 0.04);
      parts.push(
        `<rect x="${textX}" y="${pillY}" width="${pillWidth}" height="${pillHeight}" rx="${pillHeight / 2}" fill="${escapeXml(accent)}"/>`,
      );
      parts.push(
        textBlock(
          footerLines.slice(0, 1),
          textX + pillWidth / 2,
          pillY + pillHeight * 0.63,
          footerSize * 1.2,
          footerSize,
          background,
          "middle",
          800,
        ),
      );
    }
  } else {
    const cx = width / 2;
    const cy = Math.round(height * 0.41);
    const qrX = Math.round(cx - qrSize / 2);
    const qrY = Math.round(cy - qrSize / 2);
    const discRadius = Math.round(qrSize * 0.72);
    const titleSize = Math.round(width * 0.082);
    const subtitleSize = Math.round(width * 0.034);
    const footerSize = Math.round(width * 0.032);
    parts.push(
      `<circle cx="${cx}" cy="${cy}" r="${Math.round(discRadius * 1.13)}" fill="${escapeXml(accent)}" opacity="0.14"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${discRadius}" fill="${escapeXml(qrBackground)}"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${Math.round(discRadius * 1.07)}" fill="none" stroke="${escapeXml(accent)}" stroke-width="${Math.max(3, Math.round(width * 0.012))}"/>`,
      `<svg x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" viewBox="${escapeXml(innerViewBox)}">${innerContent}</svg>`,
    );
    const baseY = Math.round(height * 0.78);
    const titleLines = wrapText(title, 20, 2);
    parts.push(textBlock(titleLines, cx, baseY, titleSize * 1.04, titleSize, accent));
    let cursor = baseY + (titleLines.length - 1) * titleSize * 1.04 + subtitleSize * 1.55;
    if (subtitle) {
      const subLines = wrapText(subtitle, 42, 2);
      parts.push(textBlock(subLines, cx, cursor, subtitleSize * 1.35, subtitleSize, accent, "middle", 600));
      cursor += subLines.length * subtitleSize * 1.35;
    }
    if (footer) {
      const footerLines = wrapText(footer, 44, 2);
      parts.push(textBlock(footerLines, cx, cursor + footerSize * 0.85, footerSize * 1.35, footerSize, accent, "middle", 700));
    }
    parts.push(
      `<circle cx="${cx}" cy="${Math.round(height * 0.13)}" r="${Math.round(width * 0.022)}" fill="${escapeXml(accent)}"/>`,
    );
  }

  parts.push("</svg>");
  return { svg: parts.join(""), width, height };
}
