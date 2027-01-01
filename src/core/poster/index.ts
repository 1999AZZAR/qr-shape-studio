export type PosterTemplate = "stack" | "wide" | "circle";

export interface PosterOptions {
  innerSvg: string;
  innerModules: number;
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
  scanModules: number;
}

const TEMPLATES = new Set<PosterTemplate>(["stack", "wide", "circle"]);
const CHAR_WIDTH = 0.6;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function maxCharsFor(width: number, fontSize: number, minimum = 4): number {
  return Math.max(minimum, Math.floor(width / (fontSize * CHAR_WIDTH)));
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return [];
  }
  const tokens = words.flatMap((word) =>
    word.length > maxChars ? word.match(new RegExp(`.{1,${maxChars}}`, "g")) ?? [word] : [word],
  );
  const lines: string[] = [];
  let current = "";
  let truncated = false;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const next = current ? `${current} ${token}` : token;
    if (next.length <= maxChars) {
      current = next;
    } else if (current) {
      lines.push(current);
      current = token;
      if (lines.length >= maxLines) {
        truncated = true;
        break;
      }
    } else {
      lines.push(token.slice(0, maxChars));
      if (lines.length >= maxLines) {
        truncated = true;
        break;
      }
    }
  }
  if (!truncated && current) {
    if (lines.length < maxLines) {
      lines.push(current);
    } else {
      truncated = true;
    }
  }
  if (truncated && lines.length) {
    lines[lines.length - 1] = `${lines[lines.length - 1].replace(/[\s,.;:!?-]+$/, "")}…`;
  }
  return lines;
}

function textBlock(
  lines: string[],
  x: number,
  top: number,
  lineHeight: number,
  fontSize: number,
  fill: string,
  anchor: "start" | "middle" = "middle",
  weight = 800,
): string {
  const baselineOffset = fontSize * 0.82;
  return lines
    .map(
      (line, index) =>
        `<text x="${x}" y="${top + baselineOffset + index * lineHeight}" text-anchor="${anchor}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="${weight}" fill="${escapeXml(fill)}">${escapeXml(line)}</text>`,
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
  const widthValue = width;
  const background = options.background;
  const accent = options.accent;
  const title = options.title.trim();
  const subtitle = options.subtitle.trim();
  const footer = options.footer.trim();
  const { content: innerContent, viewBox: innerViewBox } = splitInnerSvg(options.innerSvg);

  let height: number;
  let qrSize: number;
  const parts: string[] = [];

  if (options.template === "stack") {
    const pad = Math.round(width * 0.07);
    const contentWidth = width - pad * 2;
    const titleSize = Math.round(width * 0.09);
    const subtitleSize = Math.round(width * 0.036);
    const footerSize = Math.round(width * 0.032);
    qrSize = Math.round(width * 0.62);
    const platePad = Math.round(qrSize * 0.045);
    const plateSize = qrSize + platePad * 2;
    const titleLineHeight = titleSize * 1.05;
    const subtitleLineHeight = subtitleSize * 1.35;
    const footerLineHeight = footerSize * 1.25;
    const titleLines = wrapText(title, maxCharsFor(contentWidth, titleSize, 8), 3);
    const subtitleLines = subtitle ? wrapText(subtitle, maxCharsFor(contentWidth, subtitleSize, 16), 3) : [];
    const footerLines = footer
      ? wrapText(footer, maxCharsFor(contentWidth - footerSize * 1.6, footerSize, 10), 2)
      : [];
    const footerHeight = footerLines.length
      ? Math.max(footerSize * 2.2, footerLines.length * footerLineHeight + footerSize * 1.1)
      : 0;

    let cursor = pad;
    const titleTop = cursor;
    cursor += titleLines.length * titleLineHeight;
    let subtitleTop = cursor;
    if (subtitleLines.length) {
      cursor += titleLines.length ? subtitleSize * 0.45 : 0;
      subtitleTop = cursor;
      cursor += subtitleLines.length * subtitleLineHeight;
    }
    const topBlockBottom = cursor;
    if (topBlockBottom > pad) {
      cursor += width * 0.05;
    }
    const plateTop = cursor;
    cursor += plateSize;
    let footerTop = cursor;
    if (footerLines.length) {
      cursor += width * 0.055;
      footerTop = cursor;
      cursor += footerHeight;
    }
    height = Math.max(Math.round(width * 1.2), Math.round(cursor + pad));
    const plateX = Math.round((width - plateSize) / 2);

    parts.push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="QR poster">`,
      "<title>QR poster</title>",
      `<rect x="0" y="0" width="${width}" height="${height}" fill="${escapeXml(background)}"/>`,
      `<circle cx="${width - pad * 0.5}" cy="${pad * 0.7}" r="${Math.round(width * 0.16)}" fill="${escapeXml(accent)}" opacity="0.12"/>`,
      `<circle cx="${pad * 0.5}" cy="${height - pad * 0.8}" r="${Math.round(width * 0.13)}" fill="${escapeXml(accent)}" opacity="0.12"/>`,
      `<rect x="${pad}" y="${pad * 0.7}" width="${Math.round(width * 0.22)}" height="8" rx="4" fill="${escapeXml(accent)}"/>`,
    );
    if (titleLines.length) {
      parts.push(textBlock(titleLines, widthValue / 2, titleTop, titleLineHeight, titleSize, accent));
    }
    if (subtitleLines.length) {
      parts.push(textBlock(subtitleLines, widthValue / 2, subtitleTop, subtitleLineHeight, subtitleSize, accent, "middle", 600));
    }
    parts.push(
      `<rect x="${plateX}" y="${plateTop}" width="${plateSize}" height="${plateSize}" rx="${Math.round(qrSize * 0.06)}" fill="#ffffff"/>`,
      `<svg x="${plateX + platePad}" y="${plateTop + platePad}" width="${qrSize}" height="${qrSize}" viewBox="${escapeXml(innerViewBox)}">${innerContent}</svg>`,
    );
    if (footerLines.length) {
      parts.push(
        `<rect x="${pad}" y="${footerTop}" width="${contentWidth}" height="${footerHeight}" rx="${footerHeight / 2}" fill="${escapeXml(accent)}"/>`,
      );
      const footerTextTop = footerTop + (footerHeight - footerLines.length * footerLineHeight) / 2 + footerSize * 0.1;
      parts.push(textBlock(footerLines, widthValue / 2, footerTextTop, footerLineHeight, footerSize, background, "middle", 800));
    }
    parts.push("</svg>");
  } else if (options.template === "wide") {
    const pad = Math.round(width * 0.055);
    const gap = Math.round(width * 0.04);
    qrSize = Math.round(width * 0.34);
    const platePad = Math.round(qrSize * 0.05);
    const plateSize = qrSize + platePad * 2;
    const textX = pad + plateSize + gap;
    const rightWidth = width - textX - pad;
    const titleSize = Math.round(Math.max(14, width * 0.064));
    const subtitleSize = Math.round(Math.max(11, width * 0.028));
    const footerSize = Math.round(Math.max(10, width * 0.025));
    const titleLineHeight = titleSize * 1.05;
    const subtitleLineHeight = subtitleSize * 1.35;
    const footerLineHeight = footerSize * 1.25;
    const titleLines = wrapText(title, maxCharsFor(rightWidth, titleSize, 6), 3);
    const subtitleLines = subtitle ? wrapText(subtitle, maxCharsFor(rightWidth, subtitleSize, 12), 4) : [];
    const footerLines = footer
      ? wrapText(footer, maxCharsFor(rightWidth - footerSize * 1.6, footerSize, 10), 2)
      : [];
    const pillHeight = footerLines.length
      ? Math.max(footerSize * 2.1, footerLines.length * footerLineHeight + footerSize * 1.1)
      : 0;
    const titleHeight = titleLines.length * titleLineHeight;
    const subtitleHeight = subtitleLines.length * subtitleLineHeight;
    const subtitleGap = titleLines.length && subtitleLines.length ? titleSize * 0.35 : 0;
    const footerGap = footerLines.length && (titleLines.length || subtitleLines.length) ? footerSize * 0.95 : 0;
    const textHeight = titleHeight + subtitleGap + subtitleHeight + footerGap + pillHeight;
    height = Math.max(
      Math.round(width * 0.5),
      Math.max(plateSize, Math.round(textHeight)) + pad * 2,
    );
    const plateTop = Math.round((height - plateSize) / 2);
    const textTop = Math.round((height - textHeight) / 2);

    parts.push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="QR poster">`,
      "<title>QR poster</title>",
      `<rect x="0" y="0" width="${width}" height="${height}" fill="${escapeXml(background)}"/>`,
      `<rect x="0" y="0" width="${Math.round(width * 0.018)}" height="${height}" fill="${escapeXml(accent)}"/>`,
      `<circle cx="${width - pad * 0.4}" cy="${pad * 0.35}" r="${Math.round(height * 0.2)}" fill="${escapeXml(accent)}" opacity="0.12"/>`,
      `<rect x="${pad}" y="${plateTop}" width="${plateSize}" height="${plateSize}" rx="${Math.round(qrSize * 0.07)}" fill="#ffffff"/>`,
      `<svg x="${pad + platePad}" y="${plateTop + platePad}" width="${qrSize}" height="${qrSize}" viewBox="${escapeXml(innerViewBox)}">${innerContent}</svg>`,
    );
    let cursor = textTop;
    if (titleLines.length) {
      parts.push(textBlock(titleLines, textX, cursor, titleLineHeight, titleSize, accent, "start"));
      cursor += titleHeight + subtitleGap;
    }
    if (subtitleLines.length) {
      parts.push(textBlock(subtitleLines, textX, cursor, subtitleLineHeight, subtitleSize, accent, "start", 600));
      cursor += subtitleHeight + footerGap;
    }
    if (footerLines.length) {
      const longest = Math.max(...footerLines.map((line) => line.length));
      const pillWidth = Math.min(rightWidth, longest * footerSize * CHAR_WIDTH + footerSize * 1.6);
      parts.push(
        `<rect x="${textX}" y="${cursor}" width="${pillWidth}" height="${pillHeight}" rx="${pillHeight / 2}" fill="${escapeXml(accent)}"/>`,
      );
      const footerTextTop = cursor + (pillHeight - footerLines.length * footerLineHeight) / 2 + footerSize * 0.1;
      parts.push(textBlock(footerLines, textX + pillWidth / 2, footerTextTop, footerLineHeight, footerSize, background, "middle", 800));
    }
    parts.push("</svg>");
  } else {
    const pad = Math.round(width * 0.06);
    qrSize = Math.round(width * 0.52);
    const discRadius = Math.round(qrSize * 0.72);
    const cx = widthValue / 2;
    const cy = pad + Math.round(discRadius * 1.13);
    const discBottom = cy + Math.round(discRadius * 1.13);
    const titleSize = Math.round(width * 0.075);
    const subtitleSize = Math.round(width * 0.034);
    const footerSize = Math.round(width * 0.031);
    const titleLineHeight = titleSize * 1.05;
    const subtitleLineHeight = subtitleSize * 1.35;
    const footerLineHeight = footerSize * 1.35;
    const titleLines = wrapText(title, maxCharsFor(width - pad * 2, titleSize, 8), 3);
    const subtitleLines = subtitle ? wrapText(subtitle, maxCharsFor(width - pad * 2, subtitleSize, 16), 3) : [];
    const footerLines = footer ? wrapText(footer, maxCharsFor(width - pad * 2, footerSize, 12), 3) : [];

    let cursor = discBottom + Math.round(width * 0.055);
    const titleTop = cursor;
    cursor += titleLines.length * titleLineHeight;
    let subtitleTop = cursor;
    if (subtitleLines.length) {
      cursor += titleLines.length ? subtitleSize * 0.45 : 0;
      subtitleTop = cursor;
      cursor += subtitleLines.length * subtitleLineHeight;
    }
    let footerTop = cursor;
    if (footerLines.length) {
      cursor += (titleLines.length || subtitleLines.length) ? footerSize * 0.9 : 0;
      footerTop = cursor;
      cursor += footerLines.length * footerLineHeight;
    }
    height = Math.max(Math.round(width * 1.12), Math.round(cursor + pad));
    const qrX = Math.round(cx - qrSize / 2);
    const qrY = Math.round(cy - qrSize / 2);

    parts.push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="QR poster">`,
      "<title>QR poster</title>",
      `<rect x="0" y="0" width="${width}" height="${height}" fill="${escapeXml(background)}"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${Math.round(discRadius * 1.13)}" fill="${escapeXml(accent)}" opacity="0.14"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${discRadius}" fill="#ffffff"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${Math.round(discRadius * 1.07)}" fill="none" stroke="${escapeXml(accent)}" stroke-width="${Math.max(3, Math.round(width * 0.012))}"/>`,
      `<svg x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" viewBox="${escapeXml(innerViewBox)}">${innerContent}</svg>`,
    );
    if (titleLines.length) {
      parts.push(textBlock(titleLines, cx, titleTop, titleLineHeight, titleSize, accent));
    }
    if (subtitleLines.length) {
      parts.push(textBlock(subtitleLines, cx, subtitleTop, subtitleLineHeight, subtitleSize, accent, "middle", 600));
    }
    if (footerLines.length) {
      parts.push(textBlock(footerLines, cx, footerTop, footerLineHeight, footerSize, accent, "middle", 700));
    }
    parts.push(
      `<circle cx="${cx}" cy="${Math.round(height * (pad / width) + width * 0.02)}" r="${Math.round(width * 0.022)}" fill="${escapeXml(accent)}"/>`,
    );
    parts.push("</svg>");
  }

  const innerModules = Math.max(1, options.innerModules);
  return {
    svg: parts.join(""),
    width,
    height,
    scanModules: innerModules * (width / qrSize),
  };
}
