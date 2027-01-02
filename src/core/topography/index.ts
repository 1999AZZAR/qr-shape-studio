import { encodeQRCode } from "../qr/encoder";

export interface TopographyOptions {
  data: string;
  seed?: number;
  ink?: string;
  paper?: string;
  size?: number;
}

export interface TopographyResult {
  svg: string;
  text: string;
  /** Full sheet width in code modules, including frame and bottom legend. */
  modules: number;
  /** QR symbol width in modules. */
  codeModules: number;
  seed: number;
  version: number;
}

const PAD_X = 12;
const PAD_Y = 9;
const TRIM = 2;
const FINE = 3;
const THIN = 0.24;
const THICK = 0.33;
const QUIET = 4.15;
const BORDER = 2.5;
const MAX_VERSION = 8;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fixed = (value: number) => value.toFixed(2);

interface Contour {
  level: number;
  points: number[][];
  closed: boolean;
}

interface Segment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  radius: number;
}

function catmullRom(a: number, b: number, c: number, d: number, t: number): number {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

function terrainField(
  width: number,
  height: number,
  matrix: boolean[][],
  seed: number,
): { samples: Float64Array; columns: number; rows: number } {
  const random = seededRandom(seed);
  const phase = [random() * Math.PI * 2, random() * Math.PI * 2, random() * Math.PI * 2];
  const hills = [
    [width * (0.08 + random() * 0.08), height * (0.15 + random() * 0.12), 2.2 + random() * 1.2, 0.16 + random() * 0.05],
    [width * (0.82 + random() * 0.1), height * (0.75 + random() * 0.14), 2.4 + random() * 1.4, 0.15 + random() * 0.05],
  ];
  const base = Array.from({ length: height }, () => new Float64Array(width));
  const slope = 0.58 + random() * 0.1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const gx = x + 0.5 - PAD_X;
      const gy = y + 0.5 - PAD_Y;
      let value =
        slope * gx +
        0.34 * gy +
        0.4 * Math.sin(x * 0.27 + phase[0]) * Math.cos(y * 0.21 + phase[1]) +
        0.26 * Math.sin((x + y) * 0.13 + phase[2]);
      for (const [hx, hy, amplitude, frequency] of hills) {
        const dx = x - hx;
        const dy = y - hy;
        value += amplitude * Math.exp(-(dx * dx + dy * dy) * frequency * 0.18);
      }
      base[y][x] = value + 14;
    }
  }
  const field = base.map((row) => Float64Array.from(row));
  const n = matrix.length;
  const jitterPhase = random() * Math.PI * 2;
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const bx = x + PAD_X;
      const by = y + PAD_Y;
      const jitter = 0.22 * Math.sin(x * 1.9 + y * 2.7 + jitterPhase);
      const value = base[by][bx] + jitter;
      field[by][bx] = matrix[y][x] ? Math.round(value) : Math.floor(value) + 0.5;
    }
  }

  const columns = (width - 1) * FINE + 1;
  const rows = (height - 1) * FINE + 1;
  const intermediate = new Float64Array(columns * height);
  for (let y = 0; y < height; y += 1) {
    const row = field[y];
    for (let x = 0; x < columns; x += 1) {
      const cell = Math.min(width - 2, Math.floor(x / FINE));
      const at = (index: number) => row[Math.max(0, Math.min(width - 1, index))];
      intermediate[y * columns + x] = catmullRom(
        at(cell - 1),
        at(cell),
        at(cell + 1),
        at(cell + 2),
        x / FINE - cell,
      );
    }
  }
  const samples = new Float64Array(columns * rows);
  for (let y = 0; y < rows; y += 1) {
    const cell = Math.min(height - 2, Math.floor(y / FINE));
    const t = y / FINE - cell;
    const rowAt = (index: number) => Math.max(0, Math.min(height - 1, index)) * columns;
    for (let x = 0; x < columns; x += 1) {
      samples[y * columns + x] = catmullRom(
        intermediate[rowAt(cell - 1) + x],
        intermediate[rowAt(cell) + x],
        intermediate[rowAt(cell + 1) + x],
        intermediate[rowAt(cell + 2) + x],
        t,
      );
    }
  }
  return { samples, columns, rows };
}

function extractContours(samples: Float64Array, columns: number, rows: number): Contour[] {
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < samples.length; i += 1) {
    const value = samples[i];
    if (value < low) low = value;
    if (value > high) high = value;
  }
  const contours: Contour[] = [];
  for (let level = Math.ceil(low); level <= high; level += 1) {
    const threshold = level + 1e-5;
    const links = new Map<string, { point: number[]; edges: string[] }>();
    const keyOf = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
    const pointFor = (x1: number, y1: number, v1: number, x2: number, y2: number, v2: number) => {
      const t = (threshold - v1) / (v2 - v1);
      return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
    };
    const addSegment = (a: number[], b: number[]) => {
      const ka = keyOf(a[0], a[1]);
      const kb = keyOf(b[0], b[1]);
      if (!links.has(ka)) links.set(ka, { point: a, edges: [] });
      if (!links.has(kb)) links.set(kb, { point: b, edges: [] });
      links.get(ka)!.edges.push(kb);
      links.get(kb)!.edges.push(ka);
    };
    for (let y = 0; y < rows - 1; y += 1) {
      for (let x = 0; x < columns - 1; x += 1) {
        const index = y * columns + x;
        const v0 = samples[index];
        const v1 = samples[index + 1];
        const v2 = samples[index + columns + 1];
        const v3 = samples[index + columns];
        const above0 = v0 > threshold;
        const above1 = v1 > threshold;
        const above2 = v2 > threshold;
        const above3 = v3 > threshold;
        if (above0 === above1 && above1 === above2 && above2 === above3) continue;
        const top = above0 !== above1 ? pointFor(x, y, v0, x + 1, y, v1) : null;
        const right = above1 !== above2 ? pointFor(x + 1, y, v1, x + 1, y + 1, v2) : null;
        const bottom = above3 !== above2 ? pointFor(x, y + 1, v3, x + 1, y + 1, v2) : null;
        const left = above0 !== above3 ? pointFor(x, y, v0, x, y + 1, v3) : null;
        const edges = [top, right, bottom, left].filter((point): point is number[] => point !== null);
        if (edges.length === 2) {
          addSegment(edges[0], edges[1]);
        } else if (edges.length === 4) {
          const middle = (v0 + v1 + v2 + v3) / 4 > threshold;
          if (middle === above0) {
            addSegment(top!, right!);
            addSegment(bottom!, left!);
          } else {
            addSegment(top!, left!);
            addSegment(right!, bottom!);
          }
        }
      }
    }
    const visited = new Set<string>();
    for (const start of links.keys()) {
      if (visited.has(start)) continue;
      const chain: number[][] = [];
      let current: string | null = start;
      let previous: string | null = null;
      let closed = false;
      while (current && !visited.has(current)) {
        visited.add(current);
        const node = links.get(current);
        if (!node) break;
        chain.push(node.point);
        if (node.edges.includes(start) && chain.length > 2) closed = true;
        const next = node.edges.find((candidate) => candidate !== previous && !visited.has(candidate)) ?? null;
        previous = current;
        current = next;
      }
      if (chain.length < 3) continue;
      contours.push({
        level,
        closed,
        points: chain.map(([x, y]) => [x / FINE + 0.5, y / FINE + 0.5]),
      });
    }
  }
  return contours;
}

function clipSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): [number, number, number, number] | null {
  let t0 = 0;
  let t1 = 1;
  const tests: Array<[number, number]> = [
    [-(bx - ax), ax - left],
    [bx - ax, right - ax],
    [-(by - ay), ay - top],
    [by - ay, bottom - ay],
  ];
  for (const [p, q] of tests) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  if (t0 > t1) return null;
  return [ax + t0 * (bx - ax), ay + t0 * (by - ay), ax + t1 * (bx - ax), ay + t1 * (by - ay)];
}

function smoothPath(points: number[][], closed: boolean, dx: number, dy: number): string {
  if (points.length < 2) return "";
  const shifted = points.map(([x, y]) => [x + dx, y + dy]);
  if (closed) shifted.push(shifted[0]);
  let path = `M${fixed(shifted[0][0])} ${fixed(shifted[0][1])}`;
  for (let i = 1; i < shifted.length - 1; i += 1) {
    const midX = (shifted[i][0] + shifted[i + 1][0]) / 2;
    const midY = (shifted[i][1] + shifted[i + 1][1]) / 2;
    path += `Q${fixed(shifted[i][0])} ${fixed(shifted[i][1])} ${fixed(midX)} ${fixed(midY)}`;
  }
  const last = shifted[shifted.length - 1];
  path += `L${fixed(last[0])} ${fixed(last[1])}`;
  return closed ? `${path}Z` : path;
}

function lobePath(cx: number, cy: number, radius: number, random: () => number): string {
  const phases = [random() * Math.PI * 2, random() * Math.PI * 2, random() * Math.PI * 2];
  const steps = 56;
  const points: string[] = [];
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    const wobble =
      1 +
      0.022 * Math.sin(2 * angle + phases[0]) +
      0.016 * Math.sin(3 * angle + phases[1]) +
      0.01 * Math.sin(4 * angle + phases[2]);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const superellipse = 1 / Math.pow(Math.pow(Math.abs(cos), 2.8) + Math.pow(Math.abs(sin), 2.8), 1 / 2.8);
    const distance = radius * superellipse * wobble;
    points.push(`${fixed(cx + cos * distance)} ${fixed(cy + sin * distance)}`);
  }
  return `M${points.join("L")}Z`;
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    let rest = word;
    while (rest.length > maxChars) {
      if (line) {
        lines.push(line);
        line = "";
      }
      lines.push(rest.slice(0, maxChars));
      rest = rest.slice(maxChars);
    }
    if ((line ? `${line} ${rest}` : rest).trim().length > maxChars) {
      lines.push(line);
      line = rest;
    } else {
      line = (line ? `${line} ${rest}` : rest).trim();
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

/** Turns text into a contour-map sheet; the code area stays scannable while the margins carry the map. */
export function generateTopography({
  data,
  seed = 1,
  ink = "#111827",
  paper = "#f8fafc",
  size = 1024,
}: TopographyOptions): TopographyResult {
  const text = data;
  if (!text.trim()) {
    throw new Error("Enter a link or some text to generate a QR code.");
  }
  const matrix = encodeQRCode(text, "H");
  const n = matrix.length;
  const version = (n - 17) / 4;
  if (version > MAX_VERSION) {
    throw new Error("That content is too long for Topography. Try shorter content or another style.");
  }
  const boolMatrix = matrix.map((row) => row.map(Boolean));
  const mapWidth = n + 2 * PAD_X;
  const mapHeight = n + 2 * PAD_Y;
  const effectiveSeed = ((seed >>> 0) ^ hashText(text)) || 1;
  const { samples, columns, rows } = terrainField(mapWidth, mapHeight, boolMatrix, effectiveSeed);
  const contours = extractContours(samples, columns, rows);

  const viewWidth = mapWidth - 2 * TRIM;
  const viewHeight = mapHeight - 2 * TRIM;
  const legendHeight = viewWidth - viewHeight;
  const sheetSide = viewWidth + 2 * BORDER;
  const shiftX = BORDER - TRIM;
  const shiftY = BORDER - TRIM;
  const codeLeft = BORDER + PAD_X - TRIM;
  const codeTop = BORDER + PAD_Y - TRIM;
  const quietSize = n + 2 * QUIET;
  const quietLeft = codeLeft - QUIET;
  const quietTop = codeTop - QUIET;

  const lines = contours.map((contour) => ({
    ...contour,
    radius: contour.level % 5 === 0 ? THICK : THIN,
  }));

  const segments: Segment[] = [];
  for (const contour of lines) {
    const points = contour.points;
    for (let i = 0; i < points.length - 1; i += 1) {
      const clipped = clipSegment(
        points[i][0],
        points[i][1],
        points[i + 1][0],
        points[i + 1][1],
        PAD_X,
        PAD_Y,
        PAD_X + n,
        PAD_Y + n,
      );
      if (!clipped) continue;
      const [ax, ay, bx, by] = clipped;
      if (Math.hypot(ax - bx, ay - by) > 0.02) {
        segments.push({ ax, ay, bx, by, radius: contour.radius });
      }
    }
  }

  const distanceAt = (x: number, y: number): number => {
    let best = 9;
    for (const segment of segments) {
      const dx = segment.bx - segment.ax;
      const dy = segment.by - segment.ay;
      const length = dx * dx + dy * dy;
      let t = length ? ((x - segment.ax) * dx + (y - segment.ay) * dy) / length : 0;
      t = Math.max(0, Math.min(1, t));
      const distance =
        Math.hypot(x - segment.ax - t * dx, y - segment.ay - t * dy) - segment.radius;
      if (distance < best) best = distance;
    }
    return best;
  };

  const spots: Array<[number, number]> = [];
  const clears: Array<[number, number]> = [];
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const distance = distanceAt(PAD_X + x + 0.5, PAD_Y + y + 0.5);
      if (boolMatrix[y][x]) {
        if (distance > 0.02) spots.push([codeLeft + x + 0.5, codeTop + y + 0.5]);
      } else if (distance < 0.2) {
        clears.push([codeLeft + x + 0.5, codeTop + y + 0.5]);
      }
    }
  }

  const thinPath = lines
    .filter((line) => line.level % 5 !== 0)
    .map((line) => smoothPath(line.points, line.closed, shiftX, shiftY))
    .join("");
  const thickPath = lines
    .filter((line) => line.level % 5 === 0)
    .map((line) => smoothPath(line.points, line.closed, shiftX, shiftY))
    .join("");

  const gridPath = (() => {
    const parts: string[] = [];
    for (let x = 2; x < viewWidth; x += 6) {
      parts.push(`M${fixed(BORDER + x)} ${BORDER}V${fixed(BORDER + viewHeight)}`);
    }
    for (let y = 2; y < viewHeight; y += 6) {
      parts.push(`M${BORDER} ${fixed(BORDER + y)}H${fixed(BORDER + viewWidth)}`);
    }
    return parts.join("");
  })();

  const random = seededRandom(effectiveSeed ^ 0x9e3779b9);
  const lobes: string[] = [];
  const marks = [
    [3.5, 3.5, 3.55],
    [n - 3.5, 3.5, 3.55],
    [3.5, n - 3.5, 3.55],
    ...(n > 21 ? [[n - 6.5, n - 6.5, 2.25]] : []),
  ] as const;
  for (const [mx, my, radius] of marks) {
    const cx = codeLeft + mx;
    const cy = codeTop + my;
    if (radius > 3) {
      const seedOffset = random() * 1000;
      const local = seededRandom((effectiveSeed + mx * 131 + my * 17 + seedOffset) >>> 0);
      lobes.push(`<path fill="${escapeXml(paper)}" stroke="none" d="${lobePath(cx, cy, 3.98, local)}"/>`);
      const same = seededRandom((effectiveSeed + mx * 131 + my * 17 + seedOffset) >>> 0);
      lobes.push(
        `<path fill="${escapeXml(ink)}" fill-rule="evenodd" stroke="none" d="${lobePath(cx, cy, radius, same)}${lobePath(cx, cy, 2.55, seededRandom((effectiveSeed + mx * 131 + my * 17 + seedOffset) >>> 0))}${lobePath(cx, cy, 1.55, seededRandom((effectiveSeed + mx * 131 + my * 17 + seedOffset) >>> 0))}"/>`,
      );
    } else {
      const local = seededRandom((effectiveSeed + mx * 131 + my * 17) >>> 0);
      lobes.push(`<path fill="${escapeXml(paper)}" stroke="none" d="${lobePath(cx, cy, 2.35, local)}"/>`);
      const same = seededRandom((effectiveSeed + mx * 131 + my * 17) >>> 0);
      lobes.push(
        `<path fill="none" stroke="${escapeXml(ink)}" stroke-width="${fixed(THICK * 2)}" d="${lobePath(cx, cy, 2.0, same)}"/>`,
      );
      const center = seededRandom((effectiveSeed + mx * 131 + my * 17) >>> 0);
      lobes.push(`<path fill="${escapeXml(ink)}" stroke="none" d="${lobePath(cx, cy, 0.58, center)}"/>`);
    }
  }

  const hostLabel = (() => {
    const match = /^https?:\/\/([^/?#]+)/i.exec(text);
    return (match?.[1] ?? "").toLowerCase().replace(/^www\./, "");
  })();
  const rawTitle = (hostLabel || "QR CODE").toUpperCase();
  const title = rawTitle.length > 24 ? `${rawTitle.slice(0, 22)}…` : rawTitle;
  const titleWidth = Math.min(1.05, (viewWidth * 0.24 - 1.9) / Math.max(8, title.length * 0.68));
  const scanTarget = text
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .toLowerCase();
  const scanChars = Math.max(12, Math.floor((viewWidth * 0.38 - 7.8) / 0.37));
  const scanLines = wrapText(`Scan this sheet to visit ${scanTarget}`, scanChars, 3);
  const barLeft = BORDER + 1.2;
  const section1 = viewWidth * 0.24;
  const section2 = viewWidth * 0.62;
  const scaleTop = BORDER + viewHeight + 1.6;
  const compassX = BORDER + viewWidth - 4.2;
  const compassY = BORDER + viewHeight + 3;
  const plateFont = `font-family="Helvetica Neue, Helvetica, Arial, sans-serif"`;
  const scaleBar = (x: number, y: number, width: number, label: string, ticks: Array<[number, string]>) => {
    const height = 0.42;
    const step = width / 4;
    let bars = `<path d="M${fixed(x)} ${fixed(y)}h${fixed(width)}v${height}h${fixed(-width)}Z" fill="none" stroke="${escapeXml(ink)}" stroke-width=".07"/>`;
    for (let i = 0; i < 4; i += 1) {
      if (i % 2 === 0) {
        bars += `<path d="M${fixed(x + i * step)} ${fixed(y)}h${fixed(step)}v${height}h${fixed(-step)}Z" fill="${escapeXml(ink)}" stroke="none"/>`;
      }
    }
    const labels = ticks
      .map(
        ([position, textLabel]) =>
          `<path d="M${fixed(x + position * width)} ${fixed(y)}v-.26" stroke="${escapeXml(ink)}" stroke-width=".07"/>` +
          `<text x="${fixed(x + position * width)}" y="${fixed(y - 0.46)}" text-anchor="middle" font-size=".66" fill="${escapeXml(ink)}" ${plateFont}>${escapeXml(textLabel)}</text>`,
      )
      .join("");
    return `${bars}${labels}<text x="${fixed(x)}" y="${fixed(y + 1.25)}" font-size=".62" letter-spacing=".08" fill="${escapeXml(ink)}" ${plateFont}>${escapeXml(label)}</text>`;
  };
  const legend = `
    <g stroke="${escapeXml(ink)}" fill="none" stroke-linejoin="miter">
      <path d="M0 0H${fixed(viewWidth)}V${fixed(legendHeight)}H0Z" stroke-width=".14" transform="translate(${BORDER} ${fixed(BORDER + viewHeight + 0.0)})"/>
      <path d="M${fixed(section1)} 0V${fixed(legendHeight)}M${fixed(section2)} 0V${fixed(legendHeight)}" stroke-width=".1" transform="translate(${BORDER} ${fixed(BORDER + viewHeight)})"/>
    </g>
    <g fill="${escapeXml(ink)}" ${plateFont} stroke="none">
      <text x="${fixed(barLeft)}" y="${fixed(BORDER + viewHeight + 1.55)}" font-size=".92" letter-spacing=".08">TOPOGRAPHIC MAP</text>
      <text x="${fixed(barLeft)}" y="${fixed(BORDER + viewHeight + 3.05)}" font-size="${fixed(titleWidth)}" font-weight="700">${escapeXml(title)}</text>
      <text x="${fixed(barLeft)}" y="${fixed(BORDER + viewHeight + 4.45)}" font-size=".62" letter-spacing=".06">CONTOUR INTERVAL 20 M</text>
      <text x="${fixed(barLeft)}" y="${fixed(BORDER + viewHeight + 5.45)}" font-size=".62" letter-spacing=".06">SCALE 1:24 000</text>
      <g transform="translate(${fixed(barLeft + section1)} ${fixed(BORDER + viewHeight)})">
        ${scaleBar(1.1, scaleTop - (BORDER + viewHeight), section2 - section1 - 2.4, "KILOMETRES", [[0, "0"], [0.25, "1"], [0.5, "2"], [1, "4"]])}
        ${scaleBar(1.1, scaleTop - (BORDER + viewHeight) + 2.55, section2 - section1 - 2.2, "MILES", [[0, "0"], [0.5, "1"], [1, "2"]])}
      </g>
      <g transform="translate(${fixed(BORDER + section2 + 0.9)} ${fixed(BORDER + viewHeight + 1.15)})" font-size=".68">
        ${scanLines.map((line, index) => `<text x="0" y="${fixed(index * 0.92)}">${escapeXml(line)}</text>`).join("")}
      </g>
      <g transform="translate(${fixed(compassX)} ${fixed(compassY)})" stroke="${escapeXml(ink)}" fill="${escapeXml(paper)}">
        <circle r="1.55" stroke-width=".07"/>
        <circle r="1.78" stroke-width=".22" stroke-dasharray=".05 .13"/>
        <path stroke-width=".05" d="M0 -1.35L.42 -.42L0 0Z"/>
        <path stroke-width=".05" d="M0 -1.35L-.42 -.42L0 0Z"/>
        <path stroke-width=".05" d="M0 1.35L.42 .42L0 0Z"/>
        <path stroke-width=".05" d="M0 1.35L-.42 .42L0 0Z"/>
        <path stroke-width=".05" d="M1.35 0L.42 .42L0 0Z"/>
        <path stroke-width=".05" d="M-1.35 0L-.42 .42L0 0Z"/>
        <path stroke-width=".05" d="M1.35 0L.42 -.42L0 0Z"/>
        <path stroke-width=".05" d="M-1.35 0L-.42 -.42L0 0Z"/>
      </g>
      <g transform="translate(${fixed(compassX)} ${fixed(compassY)})" text-anchor="middle" font-size=".58" font-weight="700">
        <text y="-2.15">N</text><text x="2.35" y=".2">E</text><text y="2.75">S</text><text x="-2.35" y=".2">W</text>
      </g>
    </g>
  `;

  const ticks = (() => {
    const parts: string[] = [];
    let column = 41;
    for (let x = 2.5; x < viewWidth; x += 6, column += 1) {
      if (x < BORDER + 2 || x > BORDER + viewWidth - 2) continue;
      const sx = BORDER + x;
      parts.push(
        `<path d="M${fixed(sx)} ${BORDER}v-.4" stroke="${escapeXml(ink)}" stroke-width=".07"/>` +
          `<text x="${fixed(sx)}" y="${fixed(BORDER - 0.62)}" text-anchor="middle" font-size=".58" fill="${escapeXml(ink)}" ${plateFont}>${column}</text>`,
      );
    }
    let row = 78;
    for (let y = 2.5; y < viewHeight; y += 6, row -= 1) {
      if (y < BORDER + 2 || y > BORDER + viewHeight - 2) continue;
      const sy = BORDER + y;
      parts.push(
        `<path d="M${BORDER} ${fixed(sy)}h-.35M${fixed(BORDER + viewWidth)} ${fixed(sy)}h.35" stroke="${escapeXml(ink)}" stroke-width=".07"/>` +
          `<text x="${fixed(BORDER - 0.55)}" y="${fixed(sy + 0.2)}" text-anchor="end" font-size=".58" fill="${escapeXml(ink)}" ${plateFont}>${row}</text>` +
          `<text x="${fixed(BORDER + viewWidth + 0.55)}" y="${fixed(sy + 0.2)}" font-size=".58" fill="${escapeXml(ink)}" ${plateFont}>${row}</text>`,
      );
    }
    return parts.join("");
  })();

  const clipId = `topo-${effectiveSeed.toString(36)}`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${fixed(sheetSide)} ${fixed(sheetSide)}" role="img" aria-label="Topographic map QR code">` +
    `<title>Topographic map QR code</title>` +
    `<defs>` +
    `<clipPath id="${clipId}-map"><rect x="${BORDER}" y="${BORDER}" width="${fixed(viewWidth)}" height="${fixed(viewHeight)}"/></clipPath>` +
    `<clipPath id="${clipId}-country"><path clip-rule="evenodd" d="M${BORDER} ${BORDER}H${fixed(BORDER + viewWidth)}V${fixed(BORDER + viewHeight)}H${BORDER}Z M${fixed(quietLeft)} ${fixed(quietTop)}H${fixed(quietLeft + quietSize)}V${fixed(quietTop + quietSize)}H${fixed(quietLeft)}Z"/></clipPath>` +
    `<clipPath id="${clipId}-code"><rect x="${fixed(codeLeft)}" y="${fixed(codeTop)}" width="${n}" height="${n}"/></clipPath>` +
    `</defs>` +
    `<rect width="100%" height="100%" fill="${escapeXml(paper)}"/>` +
    `<g clip-path="url(#${clipId}-map)" fill="none" stroke="${escapeXml(ink)}" stroke-linecap="round" stroke-linejoin="round">` +
    `<g clip-path="url(#${clipId}-country)">` +
    `<path d="${gridPath}" stroke-width=".05" stroke-opacity=".24"/>` +
    `<path d="${thinPath}" stroke-width="${fixed(THIN * 2)}"/>` +
    `<path d="${thickPath}" stroke-width="${fixed(THICK * 2)}"/>` +
    `</g>` +
    `</g>` +
    `<rect x="${fixed(quietLeft)}" y="${fixed(quietTop)}" width="${fixed(quietSize)}" height="${fixed(quietSize)}" fill="${escapeXml(paper)}"/>` +
    `<g clip-path="url(#${clipId}-code)" fill="none" stroke="${escapeXml(ink)}" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${thinPath}" stroke-width="${fixed(THIN * 2)}"/>` +
    `<path d="${thickPath}" stroke-width="${fixed(THICK * 2)}"/>` +
    `</g>` +
    `<g fill="${escapeXml(paper)}" stroke="none">${clears
      .map(([x, y]) => `<circle cx="${fixed(x)}" cy="${fixed(y)}" r=".48"/>`)
      .join("")}</g>` +
    `<g fill="${escapeXml(ink)}" stroke="none">${spots
      .map(([x, y]) => `<circle cx="${fixed(x)}" cy="${fixed(y)}" r=".33"/>`)
      .join("")}</g>` +
    lobes.join("") +
    `<g clip-path="url(#${clipId}-map)">${ticks}<rect x="${BORDER}" y="${BORDER}" width="${fixed(viewWidth)}" height="${fixed(viewHeight)}" fill="none" stroke="${escapeXml(ink)}" stroke-width=".14"/></g>` +
    legend +
    `</svg>`;

  return {
    svg,
    text,
    modules: Math.round(sheetSide),
    codeModules: n,
    seed: effectiveSeed,
    version,
  };
}
