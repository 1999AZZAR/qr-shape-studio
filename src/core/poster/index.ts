import { fitText, textWidth, type FitStatus, type FittedText } from "./fit";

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
  /** How each non-empty text field had to be treated to fit. */
  fit: Partial<Record<PosterField, FitStatus>>;
}

export type PosterField = "title" | "subtitle" | "footer";

const TEMPLATES = new Set<PosterTemplate>(["stack", "wide", "circle"]);
const LINE_HEIGHT = { title: 1.08, subtitle: 1.35, footer: 1.3 } as const;
const MIN_SCALE = 0.5;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

interface Block extends FittedText {
  lineHeight: number;
  height: number;
}

function block(field: PosterField, text: string, fontSize: number, maxWidth: number, maxLines: number): Block {
  const fitted = fitText(text, { fontSize, minFontSize: fontSize * MIN_SCALE, maxWidth, maxLines });
  const lineHeight = fitted.fontSize * LINE_HEIGHT[field];
  return { ...fitted, lineHeight, height: fitted.lines.length * lineHeight };
}

// textLength pins every line to its fitted width so a wider fallback font cannot push text out of the poster.
// Measured lines keep near-natural spacing; unmeasured/fallback lines are constrained to the fitted estimate.
function textBlock(
  { lines, fontSize, lineHeight }: Block,
  x: number,
  top: number,
  fill: string,
  anchor: "start" | "middle" = "middle",
  weight = 800,
): string {
  const baseline = top + lineHeight / 2 + fontSize * 0.35;
  return lines
    .map(
      (line, index) =>
        `<text x="${x}" y="${baseline + index * lineHeight}" text-anchor="${anchor}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="${weight}" textLength="${textWidth(line, fontSize).toFixed(2)}" lengthAdjust="spacingAndGlyphs" fill="${escapeXml(fill)}">${escapeXml(line)}</text>`,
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
  const width = Math.round(options.width);
  if (!Number.isFinite(width) || width < 64) {
    throw new Error("Poster width must be at least 64 px");
  }
  const background = escapeXml(options.background);
  const accent = options.accent;
  const { content: innerContent, viewBox: innerViewBox } = splitInnerSvg(options.innerSvg);
  const code = (x: number, y: number, size: number) =>
    `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${escapeXml(innerViewBox)}">${innerContent}</svg>`;

  let height: number;
  let qrSize: number;
  let blocks: Record<PosterField, Block>;
  const parts: string[] = [];
  const text = (maxWidth: number, sizes: Record<PosterField, number>, lines: Record<PosterField, number>) => ({
    title: block("title", options.title, width * sizes.title, maxWidth, lines.title),
    subtitle: block("subtitle", options.subtitle, width * sizes.subtitle, maxWidth, lines.subtitle),
    footer: block("footer", options.footer, width * sizes.footer, maxWidth - width * sizes.footer * 1.6, lines.footer),
  });
  /** Headline then subtitle, with a gap only when both are present. */
  const heading = () => {
    const { title, subtitle } = blocks;
    const gap = title.lines.length && subtitle.lines.length ? subtitle.fontSize * 0.5 : 0;
    return { subtitleOffset: title.height + gap, height: title.height + gap + subtitle.height };
  };
  const pill = () => {
    const { footer } = blocks;
    return footer.lines.length ? footer.height + footer.fontSize * 1.1 : 0;
  };

  if (options.template === "stack") {
    const pad = Math.round(width * 0.07);
    const contentWidth = width - pad * 2;
    blocks = text(contentWidth, { title: 0.09, subtitle: 0.036, footer: 0.032 }, { title: 3, subtitle: 3, footer: 2 });
    qrSize = Math.round(width * 0.62);
    const platePad = Math.round(qrSize * 0.045);
    const plateSize = qrSize + platePad * 2;
    const head = heading();
    const titleTop = pad;
    const plateTop = titleTop + head.height + (head.height ? width * 0.05 : 0);
    const footerTop = plateTop + plateSize + (pill() ? width * 0.055 : 0);
    height = Math.max(Math.round(width * 1.2), Math.ceil(footerTop + pill() + pad));
    const plateX = Math.round((width - plateSize) / 2);
    const centre = width / 2;

    parts.push(
      `<rect x="${plateX}" y="${plateTop}" width="${plateSize}" height="${plateSize}" rx="${Math.round(qrSize * 0.03)}" fill="#ffffff"/>`,
      code(plateX + platePad, plateTop + platePad, qrSize),
      textBlock(blocks.title, centre, titleTop, accent),
      textBlock(blocks.subtitle, centre, titleTop + head.subtitleOffset, accent, "middle", 600),
    );
    if (pill()) {
      parts.push(
        `<rect x="${pad}" y="${footerTop}" width="${contentWidth}" height="${pill()}" rx="${Math.round(width * 0.012)}" fill="${escapeXml(accent)}"/>`,
        textBlock(blocks.footer, centre, footerTop + blocks.footer.fontSize * 0.55, options.background),
      );
    }
  } else if (options.template === "wide") {
    const pad = Math.round(width * 0.055);
    const gap = Math.round(width * 0.04);
    qrSize = Math.round(width * 0.34);
    const platePad = Math.round(qrSize * 0.05);
    const plateSize = qrSize + platePad * 2;
    const textX = pad + plateSize + gap;
    const rightWidth = width - textX - pad;
    blocks = text(rightWidth, { title: 0.064, subtitle: 0.028, footer: 0.025 }, { title: 3, subtitle: 4, footer: 2 });
    const head = heading();
    const footerOffset = head.height + (head.height && pill() ? blocks.footer.fontSize : 0);
    const textHeight = footerOffset + pill();
    height = Math.max(Math.round(width * 0.5), Math.ceil(Math.max(plateSize, textHeight)) + pad * 2);
    const plateTop = Math.round((height - plateSize) / 2);
    const textTop = (height - textHeight) / 2;

    parts.push(
      `<rect x="${pad}" y="${plateTop}" width="${plateSize}" height="${plateSize}" rx="${Math.round(qrSize * 0.03)}" fill="#ffffff"/>`,
      code(pad + platePad, plateTop + platePad, qrSize),
      textBlock(blocks.title, textX, textTop, accent, "start"),
      textBlock(blocks.subtitle, textX, textTop + head.subtitleOffset, accent, "start", 600),
    );
    if (pill()) {
      const { footer } = blocks;
      const longest = Math.max(...footer.lines.map((line) => textWidth(line, footer.fontSize)));
      const pillWidth = Math.min(rightWidth, longest + footer.fontSize * 1.6);
      const top = textTop + footerOffset;
      parts.push(
        `<rect x="${textX}" y="${top}" width="${pillWidth}" height="${pill()}" rx="${Math.round(width * 0.008)}" fill="${escapeXml(accent)}"/>`,
        textBlock(footer, textX + pillWidth / 2, top + footer.fontSize * 0.55, options.background),
      );
    }
  } else {
    const pad = Math.round(width * 0.06);
    const contentWidth = width - pad * 2;
    // The call to action sits on the background here, so it may use the full width.
    blocks = {
      ...text(contentWidth, { title: 0.075, subtitle: 0.034, footer: 0.031 }, { title: 3, subtitle: 3, footer: 3 }),
    };
    qrSize = Math.round(width * 0.52);
    const radius = Math.round(qrSize * 0.75);
    const centre = width / 2;
    const discCentre = pad + radius;
    const head = heading();
    const titleTop = discCentre + radius + width * 0.05;
    const footerTop = titleTop + head.height + (head.height && blocks.footer.height ? blocks.footer.fontSize : 0);
    height = Math.max(Math.round(width * 1.12), Math.ceil(footerTop + blocks.footer.height + pad));
    const qrX = Math.round(centre - qrSize / 2);

    parts.push(
      `<circle cx="${centre}" cy="${discCentre}" r="${radius}" fill="#ffffff"/>`,
      code(qrX, Math.round(discCentre - qrSize / 2), qrSize),
      textBlock(blocks.title, centre, titleTop, accent),
      textBlock(blocks.subtitle, centre, titleTop + head.subtitleOffset, accent, "middle", 600),
      textBlock(blocks.footer, centre, footerTop, accent, "middle", 700),
    );
  }

  const fit: PosterResult["fit"] = {};
  for (const field of ["title", "subtitle", "footer"] as const) {
    if (blocks[field].lines.length) {
      fit[field] = blocks[field].status;
    }
  }

  const innerModules = Math.max(1, options.innerModules);
  return {
    svg: [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="QR poster">`,
      "<title>QR poster</title>",
      `<rect x="0" y="0" width="${width}" height="${height}" fill="${background}"/>`,
      ...parts,
      "</svg>",
    ].join(""),
    width,
    height,
    scanModules: innerModules * (width / qrSize),
    fit,
  };
}
