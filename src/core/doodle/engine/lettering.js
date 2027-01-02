// The lettering mechanism: a loud hand-lettered page with editable phrases, underlines and
// line-art doodles, fitted to a QR code with the same solver as the marker page. No DOM.

import { solve, settled, fits } from './qr.js';
import { rng, moved } from './common.js';
import { parse } from './ink.js';
import { DOODLES, MINIS } from './doodle-art.js';
import { Q, ART, shapeOf } from './shape.js';
import { makePage, writeLine, fillSpot } from './place.js';
import { survey, wishes, settle, lift } from './fit.js';
import { measure, writable, sizesFor } from './words.js';
import { PEN } from './doodle-svg.js';

const SPEND = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 6 };
const BLANK_SPOT = 1.55;
const LETTER_PEN = 0.56;
const WAVE_PEN = 0.46;

const box = (x, y, bx, by, w) => x >= bx && y >= by && x < bx + w && y < by + w;
const inFinder = (x, y, n) => box(x, y, 0, 0, 8) || box(x, y, n - 8, 0, 8) || box(x, y, 0, n - 8, 8);
const inRing = (x, y, n) => n > 21 && box(x, y, n - 9, n - 9, 5);
const corner = (n) => (x, y) => inFinder(x, y, n) || inRing(x, y, n);

const BIG_POOL = Object.entries(DOODLES).flatMap(([name, entry]) =>
  entry.looks.map((look, i) => ({ id: `${name}${i}`, name, look, taste: entry.say ? 0.5 : 0.2 })),
);
const SMALL_POOL = Object.entries(MINIS).flatMap(([name, looks]) =>
  looks.map((look, i) => ({ id: `${name}${i}m`, name, look, taste: 0.1 })),
);

const zoneLimits = (n) => ({
  top: { x0: 8.05, x1: n - 8.05, y0: 0.45, y1: 7.55 },
  mid: { x0: 0.45, x1: n - 0.45, y0: 8.05, y1: n - 8.15 },
  bot: { x0: 8.05, x1: n > 21 ? n - 9.45 : n - 0.45, y0: n - 7.85, y1: n - 0.45 },
});

function phraseLines(phrase, width) {
  const out = [];
  for (const raw of (phrase ?? '').split(/\n+/)) {
    const text = writable(raw).trim();
    if (!text) continue;
    const limit = Math.max(4, Math.floor(width / 0.72));
    if (text.length <= limit) {
      out.push(text);
      continue;
    }
    let line = '';
    for (const word of text.split(/\s+/)) {
      if (!word) continue;
      if (line && `${line} ${word}`.length > limit) {
        out.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) out.push(line);
  }
  return out.slice(0, 4);
}

function placePhrase(page, phrase, zone, r, lineStart) {
  const lines = phraseLines(phrase, zone.x1 - zone.x0);
  if (!lines.length) return { count: 0, nextLine: lineStart, boxes: [] };
  const measured = lines.map((text) => ({ text, m: measure(text) }));
  const width = zone.x1 - zone.x0;
  const height = zone.y1 - zone.y0;
  let scale = 1.5;
  let naturalHeight = 0;
  for (const { m } of measured) {
    scale = Math.min(scale, width / Math.max(1, m.w));
    naturalHeight += m.up + m.down;
  }
  naturalHeight += 0.42 * (measured.length - 1);
  scale = Math.min(scale, (height * 0.95) / Math.max(0.6, naturalHeight));
  if (!(scale > 0)) return null;

  let top = zone.y0;
  let left = height - naturalHeight * scale;
  const boxes = [];
  for (let lineIndex = 0; lineIndex < measured.length; lineIndex += 1) {
    const { text, m } = measured[lineIndex];
    let s = scale;
    let done = null;
    for (let attempt = 0; attempt < 4 && !done; attempt += 1) {
      const base = top + m.up * s;
      const give = Math.max(0.8, Math.min(Math.max(left, 0), 2.4));
      done = writeLine(page, text, s, [zone.x0, zone.x1, base, base + give], r, { rough: true });
      if (!done) {
        s *= 0.9;
      }
    }
    if (!done) return null;
    const lineNumber = lineStart + lineIndex;
    const put = done.put.map((o) => ({ ...o, line: lineNumber }));
    page.add(put);
    let minX = Infinity;
    let maxX = -Infinity;
    for (const item of put) {
      const x0 = item.X / Q + item.s.b.x0;
      const x1 = x0 + item.s.b.w;
      if (x0 < minX) minX = x0;
      if (x1 > maxX) maxX = x1;
    }
    boxes.push({ line: lineNumber, left: minX, right: maxX, bottom: done.low + m.down * s });
    top = done.low + m.down * s + 0.32;
    left = zone.y1 - top;
  }
  return { count: measured.length, nextLine: lineStart + measured.length, boxes };
}

function underlinePath(box) {
  const y = box.bottom + 0.52;
  const x0 = Math.max(0.35, box.left - 0.12);
  const x1 = box.right + 0.12;
  const knots = [];
  for (let x = x0; x <= x1; x += 0.38) {
    knots.push(`${x.toFixed(2)},${(y + 0.1 * Math.sin(x * 2.7 + box.line)).toFixed(2)}`);
  }
  if (knots.length < 2) return null;
  return shapeOf(parse(knots.join(' ')), ART);
}

function widestSpot(page, skip, r) {
  let best = null;
  for (let j = 2; j < page.side - 2; j += 2) {
    for (let i = 2; i < page.side - 2; i += 2) {
      const room = page.room[j * page.side + i];
      if (room < BLANK_SPOT || (best && room + 0.5 < best.room)) continue;
      const x = i / Q;
      const y = j / Q;
      const value = room + r.next() * 0.5;
      if (best && value < best.value) continue;
      if (skip.some(([u, v]) => Math.hypot(u - x, v - y) < 0.8)) continue;
      best = { x, y, room, value };
    }
  }
  return best;
}

function addDoodles(page, r) {
  const skip = [];
  let placed = 0;
  for (let attempt = 0; attempt < 80 && placed < 18; attempt += 1) {
    const spot = widestSpot(page, skip, r);
    if (!spot) break;
    const big =
      spot.room > 2.1 ? fillSpot(page, BIG_POOL, [spot.x, spot.y], r, { looks: 36, reward: 0.16 }) : null;
    const small =
      (!big || spot.room < 3.1) &&
      fillSpot(page, SMALL_POOL, [spot.x, spot.y], r, { looks: 28, floor: -1 });
    const best = big && (!small || big.value >= small.value) ? big : small;
    if (best) {
      page.add([best]);
      placed += 1;
    } else {
      skip.push([spot.x, spot.y]);
    }
  }
  return placed;
}

function buildPage({ text, version, seed, lettering }) {
  const r = rng(seed);
  const n = 17 + 4 * version;
  const solid = corner(n);
  const mask = Math.floor(r.next() * 8);
  const { known } = settled(text, version, mask);
  const page = makePage(n, known, solid);
  const zones = zoneLimits(n);
  const boxes = [];
  let line = 0;
  for (const key of ['top', 'mid', 'bot']) {
    const result = placePhrase(page, lettering[key], zones[key], r, line);
    if (!result) return null;
    line = result.nextLine;
    boxes.push(...result.boxes);
  }
  if (lettering.underline) {
    for (const box of boxes) {
      const shape = underlinePath(box);
      if (shape) page.add([{ kind: 'wave', name: 'underline', s: shape, X: 0, Y: 0 }]);
    }
  }
  if (lettering.doodles) {
    addDoodles(page, r);
  }

  const goal = wishes(page);
  let matrix = solve({
    text,
    version,
    mask,
    spend: SPEND[version],
    rand: r.next,
    target: goal.target,
    weight: goal.weight,
    passes: 10,
  }).matrix;

  const rawStrokes = page.drawings.flatMap((drawing, group) =>
    moved(drawing.s.strokes, drawing.X / Q, drawing.Y / Q).map((stroke) => ({
      ...stroke,
      kind: drawing.kind,
      group,
      name: drawing.name,
      pen: drawing.kind === 'text' ? LETTER_PEN : drawing.kind === 'wave' ? WAVE_PEN : PEN,
    })),
  );
  const nudged = settle(rawStrokes, matrix, solid);
  const inked = lift(nudged, matrix, solid);

  // Solve once more now that the lines sit where they will really be drawn.
  const near = survey(inked.strokes, n);
  const dots = [];
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (solid(x, y) || !matrix[y][x]) continue;
      if (near[y * n + x].d > 0.09) dots.push([x + 0.5, y + 0.5]);
    }
  }
  const doodles = page.drawings
    .filter((drawing) => drawing.kind === 'art')
    .map((drawing) => ({ name: drawing.name }));
  return {
    size: n,
    matrix,
    strokes: inked.strokes,
    bites: inked.bites,
    dots,
    doodles,
    score: dots.length * 0.35 + inked.bites.length * 0.15 - doodles.length * 0.5,
  };
}

function cleanLettering(raw) {
  const pick = (value) => (typeof value === 'string' ? value.trim().slice(0, 80) : '');
  return {
    top: pick(raw?.top),
    mid: pick(raw?.mid),
    bot: pick(raw?.bot),
    underline: raw?.underline !== false,
    doodles: raw?.doodles !== false,
  };
}

async function searchLettering({ text, lettering, tried = 2 }, wanted, hurried, seed) {
  const options = cleanLettering(lettering);
  const phraseArea = [options.top, options.mid, options.bot]
    .flatMap((phrase) => phrase.split(/\n+/).map((line) => writable(line).trim()))
    .filter(Boolean)
    .join(' ');
  if (!phraseArea) return [];
  let versions = sizesFor(text, phraseArea);
  if (!versions.length) {
    versions = [2, 3, 4, 5].filter((version) => fits(text, version)).slice(-1);
  }
  if (!versions.length) return [];
  const pages = [];
  const limit = Math.max(1, Math.min(4, tried));
  for (let attempt = 0; attempt < limit && wanted(); attempt += 1) {
    const version = versions[attempt % versions.length];
    const page = buildPage({
      text,
      version,
      seed: seed() ^ Math.imul(attempt + 1, 7919),
      lettering: options,
    });
    if (page) pages.push(page);
    if (hurried() && pages.length) break;
  }
  return pages;
}

export { searchLettering, cleanLettering };
