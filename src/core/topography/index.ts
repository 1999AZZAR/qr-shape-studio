import { fits, resetSolveCache, solve } from "../doodle/engine/index.js";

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
  /** Height / width ratio of the map sheet. */
  aspect: number;
  seed: number;
  version: number;
}

const PADDING_X = 16;
const PADDING_Y = 7;
const TRIM = 2;
const BORDER = 3;
const LEGEND_GAP = 1.2;
const LEGEND_HEIGHT = 6.2;
const FINE = 6;
const THIN = 0.17;
const THICK = 0.25;
const CODE_THIN = 0.29;
const CODE_THICK = 0.36;
const QUIET_CLEAR = 0;
const MAX_VERSION = 7;

const DARK = 1;
const LIGHT = 2;
const SET = 3;
const LOW = 0.34;
const STEEP = 0.58;
const KNOT = 5;
const CLIFF = 12;
const KEEP = 0.8;
const SLOPE = 1.5;
const ROUNDS = 8;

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

interface Random {
  next(): number;
  normal(): number;
  int(limit: number): number;
}

function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    normal: () => (next() + next() + next() - 1.5) * 1.4,
    int: (limit) => Math.floor(next() * limit),
  };
}

const f = (value: number) => value.toFixed(2);

function discPath(points: Array<[number, number]>, radius: number): string {
  const diameter = radius * 2;
  return points
    .map(
      ([x, y]) =>
        `M${f(x - radius)} ${f(y)}a${radius} ${radius} 0 1 0 ${f(diameter)} 0a${radius} ${radius} 0 1 0 ${f(-diameter)} 0`,
    )
    .join("");
}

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
  codeRadius: number;
}

function buildBaseTerrain(width: number, height: number, random: Random): Float64Array {
  const terrain = new Float64Array(width * height);
  const left = random.next() < 0.5;
  const peakX = left
    ? PADDING_X * (0.3 + 0.35 * random.next())
    : width - PADDING_X * (0.3 + 0.35 * random.next());
  const peakY = height * (0.2 + 0.6 * random.next());
  const lift = random.next();
  const waves = Array.from({ length: 9 }, (_, index) => {
    const angle = random.next() * Math.PI * 2;
    const frequency = 0.1 + 0.09 * index;
    return {
      x: Math.cos(angle) * frequency,
      y: Math.sin(angle) * frequency,
      phaseX: random.next() * Math.PI * 2,
      phaseY: random.next() * Math.PI * 2,
      amplitude: 0.26 / frequency / (1 + index * 0.12),
    };
  });
  const spurs = [3, 5, 8, 13].map((frequency, index) => ({
    frequency,
    phase: random.next() * Math.PI * 2,
    amplitude: [0.05, 0.05, 0.045, 0.03][index] * (0.7 + 0.6 * random.next()),
  }));

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let u = x - peakX;
      let v = (y - peakY) * 1.15;
      for (const wave of waves) {
        const phase = wave.x * x + wave.y * y;
        u += wave.amplitude * Math.sin(phase + wave.phaseX);
        v += wave.amplitude * Math.sin(phase + wave.phaseY);
      }
      const distance = Math.sqrt(u * u + v * v + 4);
      const angle = Math.atan2(v, u);
      const outside = Math.max(
        PADDING_X - x,
        x - width + PADDING_X + 1,
        PADDING_Y - y,
        y - height + PADDING_Y + 1,
      );
      const calm = 0.35 + 0.75 * Math.max(0, Math.min(1, outside / 6));
      let roughness = 1;
      for (const spur of spurs) {
        const c = Math.sin(spur.frequency * angle + spur.phase + distance * 0.05);
        roughness +=
          calm *
          spur.amplitude *
          (1 - 2 * Math.sqrt(c * c + 0.03)) *
          Math.min(1, distance / 7);
      }
      terrain[y * width + x] = 20 + lift - STEEP * distance * roughness;
    }
  }
  return terrain;
}

const BEND: Array<{ terms: Array<[number, number, number]>; center: number }> = [
  { terms: [[1, 0, 1], [-1, 0, 1]], center: -2 },
  { terms: [[1, 0, -2], [2, 0, 1]], center: 1 },
  { terms: [[-1, 0, -2], [-2, 0, 1]], center: 1 },
  { terms: [[0, 1, 1], [0, -1, 1]], center: -2 },
  { terms: [[0, 1, -2], [0, 2, 1]], center: 1 },
  { terms: [[0, -1, -2], [0, -2, 1]], center: 1 },
  ...([
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const).map(([x, y]) => ({
    terms: [
      [x, 0, -0.8],
      [0, y, -0.8],
      [x, y, 0.8],
    ] as Array<[number, number, number]>,
    center: 0.8,
  })),
];

function smoothWish(
  h: Float64Array,
  terrain: Float64Array,
  width: number,
  height: number,
  index: number,
): [number, number] {
  const x = index % width;
  const y = Math.floor(index / width);
  let a = 0.02;
  let b = 0.02 * terrain[index];
  for (const stencil of BEND) {
    let sum = 0;
    let ok = true;
    for (const [dx, dy, coefficient] of stencil.terms) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
        ok = false;
        break;
      }
      const neighbor = ny * width + nx;
      sum += coefficient * (h[neighbor] - KEEP * terrain[neighbor]);
    }
    if (!ok) continue;
    a += stencil.center * stencil.center;
    b -= stencil.center * (sum - stencil.center * KEEP * terrain[index]);
  }
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
    const neighbor = ny * width + nx;
    a += SLOPE;
    b += SLOPE * (h[neighbor] + terrain[index] - terrain[neighbor]);
  }
  return [b / a, a];
}

const RING = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
] as const;

function knotPenalty(h: Float64Array, kind: Uint8Array, width: number, height: number, index: number): number {
  if (kind[index] !== DARK) return 0;
  const x = index % width;
  const y = Math.floor(index / width);
  if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) return 0;
  let first = 0;
  let last = 0;
  let turns = 0;
  let loose = 0;
  let zero = false;
  for (const [dx, dy] of RING) {
    const diff = h[index + dy * width + dx] - h[index];
    const direction = diff > 0.04 ? 1 : diff < -0.04 ? -1 : 0;
    if (!direction) {
      zero = true;
      continue;
    }
    if (!first) first = direction;
    else if (direction !== last) turns += 1;
    else if (zero) loose += 1;
    last = direction;
    zero = false;
  }
  if (first && last !== first) turns += 1;
  return turns === 2 ? loose * 0.4 : turns ? 1.5 : 2.5;
}

function localKnots(h: Float64Array, kind: Uint8Array, width: number, height: number, index: number): number {
  let total = knotPenalty(h, kind, width, height, index);
  for (const [dx, dy] of RING) total += knotPenalty(h, kind, width, height, index + dy * width + dx);
  return total;
}

function settleHeight(
  h: Float64Array,
  kind: Uint8Array,
  width: number,
  height: number,
  index: number,
  wish: number,
  weight: number,
): [number, number] {
  const original = h[index];
  let bestEnergy = Infinity;
  let bestHeight = original;
  const x = index % width;
  const y = Math.floor(index / width);
  for (const offset of [0, 1, -1]) {
    let candidate = Math.round(wish) + offset;
    if (kind[index] === LIGHT) {
      const floor = Math.floor(wish) + offset;
      candidate = floor + Math.min(1 - LOW, Math.max(LOW, wish - floor));
    }
    h[index] = candidate;
    let energy = weight * (candidate - wish) * (candidate - wish);
    if (energy >= bestEnergy) continue;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const gap = Math.abs(h[ny * width + nx] - candidate) - 1.1;
      if (gap > 0) energy += CLIFF * gap;
    }
    if (energy >= bestEnergy) continue;
    energy += KNOT * localKnots(h, kind, width, height, index);
    if (energy < bestEnergy) {
      bestEnergy = energy;
      bestHeight = candidate;
    }
  }
  h[index] = original;
  return [bestHeight, bestEnergy];
}

function relaxField(
  h: Float64Array,
  terrain: Float64Array,
  kind: Uint8Array,
  width: number,
  height: number,
  sweeps: number,
  random: Random,
  heat: number,
): void {
  const count = width * height;
  for (let sweep = 0; sweep < sweeps; sweep += 1) {
    for (let step = 0; step < count; step += 1) {
      const index = random.int(count);
      if (kind[index] === SET) continue;
      const [wish, weight] = smoothWish(h, terrain, width, height, index);
      const value = wish + (heat ? random.normal() * heat * (1 - sweep / sweeps) : 0);
      h[index] = kind[index] ? settleHeight(h, kind, width, height, index, value, weight)[0] : value;
    }
  }
}

function sampleSurface(h: Float64Array, width: number, height: number): {
  samples: Float64Array;
  columns: number;
  rows: number;
} {
  const columns = (width - 1) * FINE + 1;
  const rows = (height - 1) * FINE + 1;
  const intermediate = new Float64Array(columns * height);
  const cr = (a: number, b: number, c: number, d: number, t: number) =>
    b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  for (let y = 0; y < height; y += 1) {
    const offset = y * width;
    for (let x = 0; x < columns; x += 1) {
      const cell = Math.min(width - 2, Math.floor(x / FINE));
      const at = (index: number) => h[offset + Math.max(0, Math.min(width - 1, index))];
      intermediate[y * columns + x] = cr(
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
      samples[y * columns + x] = cr(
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
    if (samples[i] < low) low = samples[i];
    if (samples[i] > high) high = samples[i];
  }
  const contours: Contour[] = [];
  for (let level = Math.ceil(low); level <= high; level += 1) {
    const threshold = level + 1e-5;
    const links = new Map<number, number[]>();
    const points = new Map<number, [number, number]>();
    const connect = (a: number, b: number) => {
      let listA = links.get(a);
      if (!listA) {
        listA = [];
        links.set(a, listA);
      }
      let listB = links.get(b);
      if (!listB) {
        listB = [];
        links.set(b, listB);
      }
      listA.push(b);
      listB.push(a);
    };
    const edgePoint = (
      id: number,
      x1: number,
      y1: number,
      v1: number,
      x2: number,
      y2: number,
      v2: number,
    ): number => {
      if (!points.has(id)) {
        const t = (threshold - v1) / (v2 - v1);
        points.set(id, [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
      }
      return id;
    };
    for (let y = 0; y < rows - 1; y += 1) {
      for (let x = 0; x < columns - 1; x += 1) {
        const index = y * columns + x;
        const v0 = samples[index];
        const v1 = samples[index + 1];
        const v2 = samples[index + columns + 1];
        const v3 = samples[index + columns];
        const a = v0 > threshold;
        const b = v1 > threshold;
        const c = v2 > threshold;
        const d = v3 > threshold;
        if (a === b && b === c && c === d) continue;
        const top = a !== b ? edgePoint(2 * (y * columns + x), x, y, v0, x + 1, y, v1) : -1;
        const right =
          b !== c ? edgePoint(2 * (y * columns + x + 1) + 1, x + 1, y, v1, x + 1, y + 1, v2) : -1;
        const bottom =
          d !== c ? edgePoint(2 * ((y + 1) * columns + x), x, y + 1, v3, x + 1, y + 1, v2) : -1;
        const left = a !== d ? edgePoint(2 * (y * columns + x) + 1, x, y, v0, x, y + 1, v3) : -1;
        const edges = [top, right, bottom, left].filter((id) => id >= 0);
        if (edges.length === 2) {
          connect(edges[0], edges[1]);
        } else if (edges.length === 4) {
          const middle = (v0 + v1 + v2 + v3) / 4 > threshold;
          if (middle === a) {
            connect(top, right);
            connect(bottom, left);
          } else {
            connect(top, left);
            connect(right, bottom);
          }
        }
      }
    }
    const visited = new Set<number>();
    const buildChain = (start: number): { ids: number[]; closed: boolean } => {
      const ids = [start];
      visited.add(start);
      let previous = -1;
      let current = start;
      let closed = false;
      for (;;) {
        const neighbors = links.get(current);
        if (!neighbors) break;
        let next = -1;
        for (const candidate of neighbors) {
          if (candidate !== previous && !visited.has(candidate)) {
            next = candidate;
            break;
          }
        }
        if (next < 0) {
          if (neighbors.includes(start) && ids.length > 2) closed = true;
          break;
        }
        visited.add(next);
        ids.push(next);
        previous = current;
        current = next;
      }
      return { ids, closed };
    };
    const addChain = (start: number) => {
      const { ids, closed } = buildChain(start);
      if (ids.length < 2) return;
      const chain = ids.map((id) => {
        const [x, y] = points.get(id)!;
        return [x / FINE + 0.5, y / FINE + 0.5];
      });
      contours.push({ level, points: chain, closed: closed && chain.length > 2 });
    };
    for (const [id, neighbors] of links) {
      if (neighbors.length === 1 && !visited.has(id)) addChain(id);
    }
    for (const id of links.keys()) {
      if (!visited.has(id)) addChain(id);
    }
  }
  return contours;
}

function smoothPath(points: number[][], closed: boolean): string {
  if (points.length < 2) return "";
  const copy = points.map(([x, y]) => [x, y]);
  if (closed) copy.push(copy[0]);
  let path = `M${f(copy[0][0])} ${f(copy[0][1])}`;
  for (let i = 1; i < copy.length - 1; i += 1) {
    const midX = (copy[i][0] + copy[i + 1][0]) / 2;
    const midY = (copy[i][1] + copy[i + 1][1]) / 2;
    path += `Q${f(copy[i][0])} ${f(copy[i][1])} ${f(midX)} ${f(midY)}`;
  }
  const last = copy[copy.length - 1];
  path += `L${f(last[0])} ${f(last[1])}`;
  return closed ? `${path}Z` : path;
}

function lengthOf(points: number[][], closed: boolean): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  if (closed && points.length > 1) {
    total += Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]);
  }
  return total;
}

function lobePath(cx: number, cy: number, radius: number, seed: number): string {
  const random = seededRandom(seed);
  const phases = [random.next() * Math.PI * 2, random.next() * Math.PI * 2, random.next() * Math.PI * 2];
  const steps = 72;
  const points: string[] = [];
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    const wobble =
      1 +
      0.006 * Math.sin(2 * angle + phases[0]) +
      0.004 * Math.sin(3 * angle + phases[1]) +
      0.003 * Math.sin(6 * angle + phases[2]);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const superellipse = 1 / Math.pow(Math.abs(cos) ** 4.2 + Math.abs(sin) ** 4.2, 1 / 4.2);
    const distance = radius * superellipse * wobble;
    points.push(`${f(cx + cos * distance)} ${f(cy + sin * distance)}`);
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

interface LineShape extends Contour {
  radius: number;
}

function isSolidModule(x: number, y: number, n: number): boolean {
  if ((x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8)) return true;
  return n > 21 && x >= n - 9 && x < n - 4 && y >= n - 9 && y < n - 4;
}

function easeLines(
  lines: LineShape[],
  matrix: boolean[][],
  n: number,
): void {
  if (!lines.length) return;
  const SLACK = 0.05;
  const CLEAR = 0.2;
  const codeLeft = PADDING_X;
  const codeTop = PADDING_Y;
  const weights: Float32Array[] = [];
  for (const line of lines) {
    const w = new Float32Array(line.points.length);
    for (let i = 0; i < line.points.length; i += 1) {
      const [x, y] = line.points[i];
      const outside = Math.max(codeLeft - x, x - codeLeft - n, codeTop - y, y - codeTop - n);
      w[i] = outside < 1.5 ? 1 : Math.max(0, 1 - (outside - 1.5) / 3);
    }
    weights.push(w);
  }

  // Find the closest contour point for each dark module that a line passes near.
  const pins: Array<{ line: number; point: number; x: number; y: number }> = [];
  const buckets = new Map<string, Array<{ line: number; point: number; x: number; y: number }>>();
  for (let li = 0; li < lines.length; li += 1) {
    const pts = lines[li].points;
    for (let k = 0; k < pts.length; k += 1) {
      const key = `${Math.floor(pts[k][0])},${Math.floor(pts[k][1])}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = [];
        buckets.set(key, bucket);
      }
      bucket.push({ line: li, point: k, x: pts[k][0], y: pts[k][1] });
    }
  }
  for (let my = 0; my < n; my += 1) {
    for (let mx = 0; mx < n; mx += 1) {
      if (!matrix[my][mx] || isSolidModule(mx, my, n)) continue;
      const cx = codeLeft + mx + 0.5;
      const cy = codeTop + my + 0.5;
      let best = 0.56;
      let at: { line: number; point: number; x: number; y: number } | null = null;
      const bx = Math.floor(cx);
      const by = Math.floor(cy);
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          const bucket = buckets.get(`${bx + ox},${by + oy}`);
          if (!bucket) continue;
          for (const candidate of bucket) {
            const dx = candidate.x - cx;
            const dy = candidate.y - cy;
            const d = dx * dx + dy * dy;
            if (d < best * best) {
              best = Math.sqrt(d);
              at = { line: candidate.line, point: candidate.point, x: cx, y: cy };
            }
          }
        }
      }
      if (at) pins.push(at);
    }
  }

  const getIndex = (line: LineShape, index: number): number => {
    const length = line.points.length;
    if (line.closed) return ((index % length) + length) % length;
    return Math.max(0, Math.min(length - 1, index));
  };

  for (let iteration = 0; iteration < 150; iteration += 1) {
    // Smooth each line and push it clear of light module centres.
    for (let li = 0; li < lines.length; li += 1) {
      const line = lines[li];
      const pts = line.points;
      const w = weights[li];
      const nPts = pts.length;
      if (nPts < 2) continue;
      const next: Array<[number, number]> = new Array(nPts);
      const z = line.closed ? 0.1 : 0.3;
      for (let k = 0; k < nPts; k += 1) {
        const weight = w[k];
        const p = pts[k];
        if (!weight) {
          next[k] = [p[0], p[1]];
          continue;
        }
        if (!line.closed && (k === 0 || k === nPts - 1)) {
          next[k] = [p[0], p[1]];
          continue;
        }
        const a = pts[getIndex(line, k - 1)];
        const b = pts[getIndex(line, k + 1)];
        const aa = pts[getIndex(line, k - 2)];
        const bb = pts[getIndex(line, k + 2)];
        let x =
          p[0] +
          weight *
            (z * ((a[0] + b[0]) / 2 - p[0]) +
              0.05 * (4 * (a[0] + b[0]) - aa[0] - bb[0] - 6 * p[0]));
        let y =
          p[1] +
          weight *
            (z * ((a[1] + b[1]) / 2 - p[1]) +
              0.05 * (4 * (a[1] + b[1]) - aa[1] - bb[1] - 6 * p[1]));
        const mx = Math.floor(x - codeLeft);
        const my = Math.floor(y - codeTop);
        for (let oy = -1; oy <= 1; oy += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const tx = mx + ox;
            const ty = my + oy;
            if (tx < 0 || ty < 0 || tx >= n || ty >= n) continue;
            if (matrix[ty][tx] || isSolidModule(tx, ty, n)) continue;
            const centerX = codeLeft + tx + 0.5;
            const centerY = codeTop + ty + 0.5;
            const dx = x - centerX;
            const dy = y - centerY;
            const d = Math.hypot(dx, dy);
            const needed = line.radius + CLEAR;
            if (d < needed && d > 1e-6) {
              const push = ((needed - d) / d) * 0.6 * weight;
              x += dx * push;
              y += dy * push;
            }
          }
        }
        next[k] = [x, y];
      }
      line.points = next;
    }

    // Pin contours back through dark module centres with a soft gaussian falloff.
    for (const pin of pins) {
      const line = lines[pin.line];
      const pts = line.points;
      const nPts = pts.length;
      let best = 9;
      let at = pin.point;
      for (let o = -5; o <= 5; o += 1) {
        if (!line.closed && (pin.point + o < 0 || pin.point + o >= nPts)) continue;
        const idx = getIndex(line, pin.point + o);
        const d = Math.hypot(pts[idx][0] - pin.x, pts[idx][1] - pin.y);
        if (d < best) {
          best = d;
          at = idx;
        }
      }
      pin.point = at;
      if (best <= SLACK) continue;
      const moveX = ((pin.x - pts[at][0]) * (best - SLACK)) / best;
      const moveY = ((pin.y - pts[at][1]) * (best - SLACK)) / best;
      for (let o = -5; o <= 5; o += 1) {
        if (!line.closed && (at + o < 0 || at + o >= nPts)) continue;
        const idx = getIndex(line, at + o);
        const factor = Math.exp(-(o * o) / 7) * 0.7;
        pts[idx] = [pts[idx][0] + moveX * factor, pts[idx][1] + moveY * factor];
      }
    }
  }
}

interface ContourLabel {
  x: number;
  y: number;
  angle: number;
  level: number;
}

function contourLabels(
  lines: Array<Contour & { radius: number }>,
  n: number,
  width: number,
  height: number,
  tops: Array<{ x: number; y: number }>,
): ContourLabel[] {
  const labels: ContourLabel[] = [];
  const outside = (x: number, y: number) =>
    Math.max(PADDING_X - x, x - PADDING_X - n, PADDING_Y - y, y - PADDING_Y - n);
  const edge = (x: number, y: number) =>
    Math.min(x, y, width - x, height - y) - TRIM;
  for (const line of lines) {
    if (line.level % 5 !== 0) continue;
    const points = line.closed ? [...line.points, line.points[0]] : line.points;
    const span = 12;
    const found: Array<{ sag: number; x: number; y: number; angle: number }> = [];
    for (let i = span; i < points.length - span; i += 1) {
      const [ax, ay] = points[i - span];
      const [bx, by] = points[i + span];
      const [px, py] = points[i];
      if (outside(px, py) < 3 || outside(ax, ay) < 2.4 || outside(bx, by) < 2.4) continue;
      if (edge(px, py) < 2) continue;
      const chord = Math.hypot(bx - ax, by - ay);
      if (chord < 2.3) continue;
      let sag = 0;
      for (let j = i - span; j <= i + span; j += 1) {
        const [qx, qy] = points[j];
        sag = Math.max(
          sag,
          Math.abs((qx - ax) * (by - ay) - (qy - ay) * (bx - ax)) / chord,
        );
      }
      if (sag >= 0.35) continue;
      found.push({ sag, x: px, y: py, angle: Math.atan2(by - ay, bx - ax) });
    }
    found.sort((a, b) => a.sag - b.sag);
    let placed = 0;
    for (const spot of found) {
      if (placed >= 2) break;
      if (
        labels.some(
          (label) =>
            Math.hypot(label.x - spot.x, label.y - spot.y) <
            (label.level === line.level ? 11 : 4),
        )
      ) {
        continue;
      }
      if (tops.some((top) => Math.hypot(top.x - spot.x, top.y - spot.y) < 3.4)) continue;
      let angle = (spot.angle * 180) / Math.PI;
      if (angle > 90) angle -= 180;
      if (angle < -90) angle += 180;
      labels.push({ x: spot.x, y: spot.y, angle, level: line.level });
      placed += 1;
    }
  }
  return labels;
}

function scaleBar(
  x: number,
  y: number,
  width: number,
  divisions: number,
  marks: Array<[number, string]>,
  unit: string,
  ink: string,
): string {
  const height = 0.42;
  const small = width / divisions / 6;
  let markup = `<path d="M${f(x)} ${f(y)}h${f(width)}v${height}h${f(-width)}Z" fill="none" stroke="${ink}" stroke-width=".07"/>`;
  for (let i = 0; i < 6; i += 2) {
    markup += `<path stroke="none" fill="${ink}" d="M${f(x + i * small)} ${f(y)}h${f(small)}v${height}h${f(-small)}Z"/>`;
  }
  for (let i = 1; i < divisions; i += 2) {
    markup += `<path stroke="none" fill="${ink}" d="M${f(x + (i * width) / divisions)} ${f(y)}h${f(width / divisions)}v${height}h${f(-width / divisions)}Z"/>`;
  }
  for (const [position, label] of marks) {
    markup +=
      `<path stroke-width=".07" d="M${f(x + position * width)} ${f(y)}v-.25"/>` +
      `<text x="${f(x + position * width)}" y="${f(y - 0.42)}" font-size=".72" text-anchor="middle">${escapeXml(label)}</text>`;
  }
  markup += `<text x="${f(x)}" y="${f(y + 1.2)}" font-size=".68">${escapeXml(unit)}</text>`;
  return markup;
}

/** Turns text into a contour-map sheet; the terrain is fitted around the code while the margins carry the map. */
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
  resetSolveCache();
  let version = 0;
  for (const candidate of [2, 3, 4, 5, 6, 7]) {
    if (fits(text, candidate, "H")) {
      version = candidate;
      break;
    }
  }
  if (!version || version > MAX_VERSION) {
    throw new Error("That content is too long for Topography. Keep it under about 100 characters or try another style.");
  }
  const n = 17 + 4 * version;
  let matrix: boolean[][] = [];
  const width = n + 2 * PADDING_X;
  const height = n + 2 * PADDING_Y;
  const random = seededRandom(((seed >>> 0) ^ hashText(text)) || 1);
  const terrain = buildBaseTerrain(width, height, random);
  const h = Float64Array.from(terrain);
  const kind = new Uint8Array(width * height);
  const at = (module: number) => (Math.floor(module / n) + PADDING_Y) * width + (module % n) + PADDING_X;

  const flat = (row0: number, col0: number, sizeSide: number, value: (edge: number) => number) => {
    const mid = (sizeSide - 1) / 2;
    for (let row = row0; row < row0 + sizeSide; row += 1) {
      for (let col = col0; col < col0 + sizeSide; col += 1) {
        const edge = Math.min(
          row - row0,
          col - col0,
          row0 + sizeSide - 1 - row,
          col0 + sizeSide - 1 - col,
        );
        if (Math.hypot(row - row0 - mid, col - col0 - mid) >= mid + 1.05) continue;
        const index = (row + PADDING_Y) * width + col + PADDING_X;
        h[index] = value(edge);
        kind[index] = SET;
      }
    }
  };
  const mean = (row: number, col: number, sizeSide: number) => {
    let sum = 0;
    for (let y = row; y < row + sizeSide; y += 1) {
      for (let x = col; x < col + sizeSide; x += 1) {
        sum += terrain[(y + PADDING_Y) * width + x + PADDING_X];
      }
    }
    return sum / (sizeSide * sizeSide);
  };
  for (const [row, col] of [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ] as const) {
    const level = Math.floor(mean(row, col, 7));
    flat(row - 1, col - 1, 9, (edge) => level + 0.5 + Math.min(edge, 3) * 0.6);
  }
  {
    const level = Math.floor(mean(n - 9, n - 9, 5));
    flat(n - 9, n - 9, 5, (edge) => level + 0.45 + edge * 0.05);
  }
  relaxField(h, terrain, kind, width, height, 30, random, 0);
  const freeModules: number[] = [];
  for (let module = 0; module < n * n; module += 1) {
    if (kind[at(module)] !== SET) freeModules.push(module);
  }
  const target = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const weight = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let round = 0; round < ROUNDS; round += 1) {
    if (round < ROUNDS - 1) {
      for (let y = 0; y < n; y += 1) {
        for (let x = 0; x < n; x += 1) {
          target[y][x] = 0;
          weight[y][x] = 0;
        }
      }
      for (const module of freeModules) {
        const index = at(module);
        const x = module % n;
        const y = Math.floor(module / n);
        const [wish, a] = smoothWish(h, terrain, width, height, index);
        const previous = kind[index];
        kind[index] = DARK;
        const [, darkEnergy] = settleHeight(h, kind, width, height, index, wish, a);
        kind[index] = LIGHT;
        const [, lightEnergy] = settleHeight(h, kind, width, height, index, wish, a);
        kind[index] = previous;
        const darkCost = Math.sqrt(darkEnergy);
        const lightCost = Math.sqrt(lightEnergy) * 1.1;
        target[y][x] = darkCost < lightCost ? 1 : 0;
        weight[y][x] = Math.abs(darkCost - lightCost) + 0.02;
      }
      const fit = solve({
        text,
        version,
        target,
        weight,
        spend: 0,
        worth: 0,
        passes: 4,
        rand: random.next,
        level: "H",
      });
      matrix = fit.matrix.map((row) => row.map(Boolean));
      for (const module of freeModules) {
        const x = module % n;
        const y = Math.floor(module / n);
        kind[at(module)] = matrix[y][x] ? DARK : LIGHT;
      }
    }
    relaxField(
      h,
      terrain,
      kind,
      width,
      height,
      24,
      random,
      round < ROUNDS - 2 ? 0.5 * (1 - round / ROUNDS) : 0,
    );
  }

  const { samples, columns, rows } = sampleSurface(h, width, height);
  const rawContours = extractContours(samples, columns, rows).filter((contour) => {
    const length = lengthOf(contour.points, contour.closed);
    if (contour.closed && length < 1.5) return false;
    if (contour.closed && contour.points.every(([x, y]) => {
      const dx = x - PADDING_X;
      const dy = y - PADDING_Y;
      return Math.abs(dx - 3.5) < 4 && Math.abs(dy - 3.5) < 4;
    })) {
      return false;
    }
    return true;
  });
  const lines: LineShape[] = rawContours.map((contour) => ({
    ...contour,
    radius: contour.level % 5 === 0 ? THICK : THIN,
  }));

  easeLines(lines, matrix.map((row) => row.map(Boolean)), n);
  const segments: Segment[] = [];
  const covered = new Float32Array(n * n).fill(2);
  for (const line of lines) {
    const points = line.points;
    const count = line.closed ? points.length + 1 : points.length;
    for (let i = 0; i < count - 1; i += 1) {
      const a = points[i % points.length];
      const b = points[(i + 1) % points.length];
      const segment = {
        ax: a[0],
        ay: a[1],
        bx: b[0],
        by: b[1],
        radius: line.radius,
        codeRadius: line.level % 5 === 0 ? CODE_THICK : CODE_THIN,
      };
      segments.push(segment);
      const minX = Math.max(0, Math.floor(Math.min(segment.ax, segment.bx) - PADDING_X - 1));
      const maxX = Math.min(n - 1, Math.ceil(Math.max(segment.ax, segment.bx) - PADDING_X + 1));
      const minY = Math.max(0, Math.floor(Math.min(segment.ay, segment.by) - PADDING_Y - 1));
      const maxY = Math.min(n - 1, Math.ceil(Math.max(segment.ay, segment.by) - PADDING_Y + 1));
      const dx = segment.bx - segment.ax;
      const dy = segment.by - segment.ay;
      const length = dx * dx + dy * dy;
      for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          const cx = PADDING_X + x + 0.5;
          const cy = PADDING_Y + y + 0.5;
          let t = length ? ((cx - segment.ax) * dx + (cy - segment.ay) * dy) / length : 0;
          t = Math.max(0, Math.min(1, t));
          const distance =
            Math.hypot(cx - segment.ax - t * dx, cy - segment.ay - t * dy) - segment.codeRadius;
          const index = y * n + x;
          if (distance < covered[index]) covered[index] = distance;
        }
      }
    }
  }

  const spots: Array<[number, number]> = [];
  const clears: Array<[number, number]> = [];
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const solid =
        (x < 8 && y < 8) ||
        (x >= n - 8 && y < 8) ||
        (x < 8 && y >= n - 8) ||
        (n > 21 && x >= n - 9 && x < n - 4 && y >= n - 9 && y < n - 4);
      if (solid) continue;
      const index = y * n + x;
      const distance = covered[index];
      if (matrix[y][x]) {
        if (distance > -0.02) spots.push([PADDING_X + x + 0.5, PADDING_Y + y + 0.5]);
      } else if (distance < 0.1) {
        clears.push([PADDING_X + x + 0.5, PADDING_Y + y + 0.5]);
      }
    }
  }

  const offCode = (x: number, y: number) =>
    Math.max(PADDING_X - x, x - PADDING_X - n, PADDING_Y - y, y - PADDING_Y - n);
  const tops: Array<{ x: number; y: number; elevation: number }> = [];
  for (let y = 1; y < height - 1 && tops.length < 4; y += 1) {
    for (let x = 1; x < width - 1 && tops.length < 4; x += 1) {
      if (offCode(x + 0.5, y + 0.5) < 3) continue;
      if (Math.min(x, y, width - 1 - x, height - 1 - y) < 2) continue;
      const index = y * width + x;
      let high = true;
      for (const [dx, dy] of RING) {
        if (h[y * width + x] <= h[(y + dy) * width + x + dx]) {
          high = false;
          break;
        }
      }
      if (!high) continue;
      if (
        tops.some((top) => {
          const dx = top.x - (x + 0.5);
          const dy = top.y - (y + 0.5);
          return Math.hypot(dx, dy) < 5;
        })
      ) {
        continue;
      }
      tops.push({
        x: x + 0.5,
        y: y + 0.5,
        elevation: Math.round(1000 + h[index] * 20),
      });
    }
  }
  const labels = contourLabels(lines, n, width, height, tops);

  const viewWidth = width - 2 * TRIM;
  const viewHeight = height - 2 * TRIM;
  const sheetWidth = viewWidth + BORDER * 2;
  const sheetHeight = BORDER * 2 + viewHeight + LEGEND_GAP + LEGEND_HEIGHT;
  const aspect = sheetHeight / sheetWidth;
  const svgHeight = Math.max(1, Math.round(size * aspect));

  const grid = (() => {
    const parts: string[] = [];
    const startX = (viewWidth / 2) % 6;
    const startY = (viewHeight / 2) % 6;
    for (let x = startX; x < viewWidth; x += 6) parts.push(`M${f(x)} 0V${f(viewHeight)}`);
    for (let y = startY; y < viewHeight; y += 6) parts.push(`M0 ${f(y)}H${f(viewWidth)}`);
    return parts.join("");
  })();

  const thinPath = lines
    .filter((line) => line.level % 5 !== 0)
    .map((line) => smoothPath(line.points, line.closed))
    .join("");
  const thickPath = lines
    .filter((line) => line.level % 5 === 0)
    .map((line) => smoothPath(line.points, line.closed))
    .join("");

  const finders: Array<[number, number, number]> = [
    [PADDING_X + 3.5, PADDING_Y + 3.5, 3.5],
    [PADDING_X + n - 3.5, PADDING_Y + 3.5, 3.5],
    [PADDING_X + 3.5, PADDING_Y + n - 3.5, 3.5],
    ...(n > 21
      ? [[PADDING_X + n - 6.5, PADDING_Y + n - 6.5, 1.95] as [number, number, number]]
      : []),
  ];
  const hills = finders
    .map(([cx, cy, radius], index) => {
      const hillSeed = ((seed ^ hashText(text)) + index * 7919 + Math.round(cx * 131 + cy * 17)) >>> 0;
      if (radius > 3) {
        return (
          `<path fill="${escapeXml(paper)}" stroke="none" d="${lobePath(cx, cy, 4.3, hillSeed)}"/>` +
          `<path fill="${escapeXml(ink)}" fill-rule="evenodd" stroke="none" d="${lobePath(cx, cy, 3.5, hillSeed)}${lobePath(cx, cy, 2.5, hillSeed)}${lobePath(cx, cy, 1.5, hillSeed)}"/>`
        );
      }
      return (
        `<path fill="${escapeXml(paper)}" stroke="none" d="${lobePath(cx, cy, 2.5, hillSeed)}"/>` +
        `<path fill="none" stroke="${escapeXml(ink)}" stroke-width="${f(THICK * 2)}" d="${lobePath(cx, cy, 1.95, hillSeed)}"/>` +
        `<path fill="${escapeXml(ink)}" stroke="none" d="${lobePath(cx, cy, 0.55, hillSeed)}"/>`
      );
    })
    .join("");

  const safeInk = escapeXml(ink);
  const safePaper = escapeXml(paper);
  const labelsMarkup = labels
    .map(
      (label) =>
        `<g transform="translate(${f(label.x)} ${f(label.y)}) rotate(${f(label.angle)})">` +
        `<rect x="-1.1" y="-.4" width="2.2" height=".8" fill="${safePaper}" stroke="none"/>` +
        `<text x="0" y=".28" text-anchor="middle" font-size=".78" fill="${safeInk}" ${PLATE_FONT}>${Math.round(1000 + label.level * 20)}</text>` +
        `</g>`,
    )
    .join("");
  const topsMarkup = tops
    .map((top, index) => {
      const marker =
        index === 0
          ? `<path fill="${safeInk}" stroke="none" d="M${f(top.x)} ${f(top.y - 0.42)}l.44 .76h-.88Z"/>`
          : `<path stroke-width=".12" d="M${f(top.x - 0.22)} ${f(top.y - 0.22)}l.44 .44m0-.44l-.44 .44"/>`;
      return (
        marker +
        `<text x="${f(top.x + 0.65)}" y="${f(top.y + 0.3)}" font-size=".78" fill="${safeInk}" ${PLATE_FONT}>${top.elevation}</text>`
      );
    })
    .join("");

  const labelX = (() => {
    const steps: string[] = [];
    let column = 41;
    const startX = (viewWidth / 2) % 6;
    for (let x = startX; x < viewWidth; x += 6, column += 1) {
      if (x <= 1 || x >= viewWidth - 1) continue;
      steps.push(
        `<path d="M${f(x)} 0v-.4" stroke-width=".07"/>` +
          `<text x="${f(x)}" y="-.65" font-size=".62" text-anchor="middle">${column}</text>`,
      );
    }
    let row = 78;
    const startY = (viewHeight / 2) % 6;
    for (let y = startY; y < viewHeight; y += 6, row -= 1) {
      if (y <= 1 || y >= viewHeight - 1) continue;
      steps.push(
        `<path d="M0 ${f(y)}h-.4M${f(viewWidth)} ${f(y)}h.4" stroke-width=".07"/>` +
          `<text x="-.62" y="${f(y + 0.2)}" font-size=".62" text-anchor="end">${row}</text>` +
          `<text x="${f(viewWidth + 0.62)}" y="${f(y + 0.2)}" font-size=".62">${row}</text>`,
      );
    }
    return steps.join("");
  })();

  const legend = (() => {
    const columns = [0, viewWidth * 0.23, viewWidth * 0.64, viewWidth * 0.89, viewWidth];
    const hostMatch = /^https?:\/\/([^/?#]+)/i.exec(text);
    const host = (hostMatch?.[1] ?? "").toLowerCase().replace(/^www\./, "");
    const rawTitle = (host || "QR CODE").toUpperCase();
    const title = rawTitle.length > 24 ? `${rawTitle.slice(0, 22)}…` : rawTitle;
    const room = columns[1] - 1.2;
    const titleSize = Math.min(1.05, room / Math.max(8, title.length * 0.62));
    const say = text.replace(/^(https?):\/\/([^/?#]+)/i, (_match, _scheme, hostname) =>
      hostname.toLowerCase(),
    );
    const wrapChars = Math.max(12, Math.floor((columns[3] - columns[2] - 1.2) / 0.34));
    const scanLines = wrapText(`Scan this sheet to visit ${say}`, wrapChars, 6);
    const cx = (columns[3] + columns[4]) / 2;
    const cy = LEGEND_HEIGHT / 2 + 0.15;
    const star = (count: number, outer: number, inner: number, offset: number) => {
      let markup = "";
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count + offset) * Math.PI * 2;
        const point = (theta: number, radius: number) =>
          `${f(cx + Math.sin(theta) * radius)} ${f(cy - Math.cos(theta) * radius)}`;
        markup += `<path stroke-width=".05" fill="${safePaper}" d="M${point(angle, outer)}L${point(angle + Math.PI / 4, inner)}L${f(cx)} ${f(cy)}Z"/>`;
        markup += `<path stroke-width=".05" fill="${safeInk}" d="M${point(angle, outer)}L${point(angle - Math.PI / 4, inner)}L${f(cx)} ${f(cy)}Z"/>`;
      }
      return markup;
    };
    const legendBorder = `M0 0H${f(viewWidth)}V${f(LEGEND_HEIGHT)}H0ZM${f(columns[1])} 0V${f(LEGEND_HEIGHT)}M${f(columns[2])} 0V${f(LEGEND_HEIGHT)}M${f(columns[3])} 0V${f(LEGEND_HEIGHT)}`;
    const left = `<text x=".5" y="1.4" font-size=".95">TOPOGRAPHIC MAP</text>` +
      `<text x=".5" y="2.75" font-size="${f(titleSize)}" font-weight="700">${escapeXml(title)}</text>` +
      `<text x=".5" y="4.75" font-size=".6">CONTOUR INTERVAL 20 METERS</text>` +
      `<text x=".5" y="5.6" font-size=".85">SCALE 1:24 000</text>`;
    const bars =
      scaleBar(columns[1] + 1.2, 1.75, columns[2] - columns[1] - 2.8, 4, [[0, "1"], [0.125, "0.5"], [0.25, "0"], [0.625, "1"], [1, "2"]], "KILOMETERS", safeInk) +
      scaleBar(columns[1] + 1.2, 4.35, columns[2] - columns[1] - 2.4, 4, [[0, "1"], [0.25, "0.5"], [0.5, "0"], [1, "1"]], "MILES", safeInk);
    const notes = scanLines
      .map(
        (line, index) =>
          `<text x="${f(columns[2] + 0.6)}" y="${f(1.25 + index * 0.86)}" font-size=".66">${escapeXml(line)}</text>`,
      )
      .join("");
    const compassLines =
      `<circle cx="${f(cx)}" cy="${f(cy)}" r="1.5" stroke-width=".06"/>` +
      `<circle cx="${f(cx)}" cy="${f(cy)}" r="1.72" stroke-width=".22" stroke-dasharray=".05 .13"/>` +
      star(4, 1.35, 0.42, 0.125) +
      star(4, 1.95, 0.45, 0);
    const compassLabels =
      `<g font-size=".6" text-anchor="middle">` +
      `<text x="${f(cx)}" y="${f(cy - 2.25)}">N</text>` +
      `<text x="${f(cx)}" y="${f(cy + 2.75)}">S</text>` +
      `<text x="${f(cx + 2.35)}" y="${f(cy + 0.2)}">E</text>` +
      `<text x="${f(cx - 2.35)}" y="${f(cy + 0.2)}">W</text>` +
      `</g>`;
    return (
      `<g transform="translate(0 ${f(viewHeight + LEGEND_GAP)})" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" stroke-linejoin="miter" stroke-linecap="butt">` +
      `<path stroke-width=".14" d="${legendBorder}" fill="none"/>` +
      `<g fill="${safeInk}" stroke="none">${left}${bars}${notes}</g>` +
      `<g fill="none" stroke="${safeInk}">${compassLines}</g>` +
      `<g fill="${safeInk}" stroke="none">${compassLabels}</g>` +
      `</g>`
    );
  })();

  const clipId = `topo-${(((seed >>> 0) ^ hashText(text)) >>> 0).toString(36)}`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${svgHeight}" viewBox="0 0 ${f(sheetWidth)} ${f(sheetHeight)}" role="img" aria-label="Topographic map QR code">` +
    `<title>Topographic map QR code</title>` +
    `<defs><clipPath id="${clipId}"><rect width="${viewWidth}" height="${viewHeight}"/></clipPath><clipPath id="${clipId}-code"><rect x="${PADDING_X}" y="${PADDING_Y}" width="${n}" height="${n}"/></clipPath></defs>` +
    `<rect width="${f(sheetWidth)}" height="${f(sheetHeight)}" fill="${safePaper}"/>` +
    `<g transform="translate(${BORDER} ${BORDER})" stroke="${safeInk}" stroke-linecap="round" stroke-linejoin="round" fill="none">` +
    `<g clip-path="url(#${clipId})"><g transform="translate(-${TRIM} -${TRIM})">` +
    `<path d="${grid}" stroke-width=".05" stroke-opacity=".28"/>` +
    `<path d="${thinPath}" stroke-width="${f(THIN * 2)}"/>` +
    `<path d="${thickPath}" stroke-width="${f(THICK * 2)}"/>` +
    `<g clip-path="url(#${clipId}-code)"><path d="${thinPath}" stroke-width="${f(CODE_THIN * 2)}"/><path d="${thickPath}" stroke-width="${f(CODE_THICK * 2)}"/></g>` +
    (QUIET_CLEAR > 0
      ? (() => {
          const left = PADDING_X;
          const top = PADDING_Y;
          const clear = QUIET_CLEAR;
          return (
            `<rect x="${f(left - clear)}" y="${f(top - clear)}" width="${f(n + clear * 2)}" height="${clear}" fill="${safePaper}" stroke="none"/>` +
            `<rect x="${f(left - clear)}" y="${f(top + n)}" width="${f(n + clear * 2)}" height="${clear}" fill="${safePaper}" stroke="none"/>` +
            `<rect x="${f(left - clear)}" y="${f(top)}" width="${clear}" height="${f(n)}" fill="${safePaper}" stroke="none"/>` +
            `<rect x="${f(left + n)}" y="${f(top)}" width="${clear}" height="${f(n)}" fill="${safePaper}" stroke="none"/>`
          );
        })()
      : "") +
    `<g font-family="Helvetica Neue, Helvetica, Arial, sans-serif" stroke="none" fill="${safeInk}">${labelsMarkup}${topsMarkup}</g>` +
    `<g fill="${safePaper}" stroke="none">${clears.map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r=".36"/>`).join("")}</g>` +
    `<g fill="${safeInk}" stroke="none">${spots.map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r=".4"/>`).join("")}</g>` +
    hills +
    `</g></g>` +
    `<rect width="${viewWidth}" height="${viewHeight}" stroke-width=".14"/>` +
    `<g font-family="Helvetica Neue, Helvetica, Arial, sans-serif" fill="${safeInk}" stroke="none">${labelX}</g>` +
    legend +
    `</g>` +
    `</svg>`;

  return {
    svg,
    text,
    modules: Math.round(sheetWidth),
    codeModules: n,
    aspect,
    seed: (seed >>> 0) || 1,
    version,
  };
}

const PLATE_FONT = `font-family="Helvetica Neue, Helvetica, Arial, sans-serif"`;
