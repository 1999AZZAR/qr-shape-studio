/** Advance widths in thousandths of an em for ASCII 32-126 in Arial/Helvetica Bold. */
const WIDTHS = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833,
  722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611,
  556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389,
  280, 389, 584,
];
/** Common typographic characters outside ASCII, same faces. */
const EXTRA_WIDTHS: Record<string, number> = {
  "\u00a0": 278, "‘": 278, "’": 278, "“": 500, "”": 500, "–": 556, "—": 1000, "…": 1000, "•": 350, "·": 278,
  "«": 556, "»": 556, "°": 400, "×": 584, "€": 556, "£": 556, "©": 737, "®": 737, "™": 1000,
  ß: 611, ø: 611, Ø: 778, æ: 889, Æ: 1000, œ: 944,
};
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u30ff\uff00-\uffef]/u;
const WIDE_GLYPHS: Record<string, number> = {
  "\u2e3a": 2000, // two-em dash
  "\u2e3b": 3000, // three-em dash
};
// Deliberately generous fallback for unmeasured scripts and fallback fonts.
const WIDEST_LETTER = 1400;
const FULL_WIDTH = 1300;
const SAFETY = 0.96;
const SHRINK_STEP = 0.94;

const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter() : null;

export function graphemes(text: string): string[] {
  return segmenter ? Array.from(segmenter.segment(text), (part) => part.segment) : Array.from(text);
}

/** The real advance when the faces' metrics are known, otherwise undefined. */
function knownWidth(grapheme: string): number | undefined {
  if (EMOJI.test(grapheme)) {
    return undefined;
  }
  // Accented Latin letters share the advance of their base letter.
  return EXTRA_WIDTHS[grapheme] ?? WIDTHS[grapheme.normalize("NFD").charCodeAt(0) - 32];
}

function glyphWidth(grapheme: string): number {
  const known = knownWidth(grapheme);
  if (known !== undefined) {
    return known;
  }
  if (WIDE_GLYPHS[grapheme]) {
    return WIDE_GLYPHS[grapheme];
  }
  if (EMOJI.test(grapheme)) {
    return FULL_WIDTH;
  }
  if (CJK.test(grapheme)) {
    return 1000;
  }
  return WIDEST_LETTER;
}

/** Whether a line's width is measured rather than a deliberately generous guess. */
export function isMeasured(text: string): boolean {
  return graphemes(text).every((grapheme) => knownWidth(grapheme) !== undefined);
}

export function textWidth(text: string, fontSize: number): number {
  return (graphemes(text).reduce((sum, grapheme) => sum + glyphWidth(grapheme), 0) * fontSize) / 1000;
}

function splitWord(word: string, fontSize: number, maxWidth: number): string[] {
  const pieces: string[] = [];
  let current = "";
  for (const grapheme of graphemes(word)) {
    if (current && textWidth(current + grapheme, fontSize) > maxWidth) {
      pieces.push(current);
      current = "";
    }
    current += grapheme;
  }
  pieces.push(current);
  return pieces;
}

function wrap(words: string[], fontSize: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    for (const [index, piece] of splitWord(word, fontSize, maxWidth).entries()) {
      const joined = current ? `${current} ${piece}` : piece;
      if (index === 0 && textWidth(joined, fontSize) <= maxWidth) {
        current = joined;
      } else {
        if (current) {
          lines.push(current);
        }
        current = piece;
      }
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

export type FitStatus = "ok" | "reduced" | "overflow";

export interface FittedText {
  lines: string[];
  fontSize: number;
  status: FitStatus;
}

/**
 * Wraps text into at most `maxLines` lines no wider than `maxWidth`, shrinking the type before breaking a word.
 * Nothing is ever ellipsised: text that cannot fit reports "overflow" so the caller can refuse to export it.
 */
export function fitText(
  text: string,
  { fontSize, minFontSize, maxWidth, maxLines }: { fontSize: number; minFontSize: number; maxWidth: number; maxLines: number },
): FittedText {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const limit = maxWidth * SAFETY;
  let size = fontSize;
  for (;;) {
    const lines = wrap(words, size, limit);
    const smallest = size <= minFontSize;
    const wholeWords = words.every((word) => textWidth(word, size) <= limit);
    if (lines.length <= maxLines && (wholeWords || smallest)) {
      return { lines, fontSize: size, status: size === fontSize && wholeWords ? "ok" : "reduced" };
    }
    if (smallest) {
      return { lines: lines.slice(0, maxLines), fontSize: size, status: "overflow" };
    }
    size = Math.max(minFontSize, size * SHRINK_STEP);
  }
}
