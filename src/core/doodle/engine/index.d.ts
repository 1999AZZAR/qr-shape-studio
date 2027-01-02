export type Look = 'doodle' | 'icons';
export type Point = [x: number, y: number];

export interface LetteringConfig {
  top: string;
  mid: string;
  bot: string;
  underline?: boolean;
  doodles?: boolean;
}

export interface SearchJob {
  text: string;
  message: string;
  look: Look;
  /** Second Doodle mechanism: hand-lettered phrases and line drawings instead of the marker page. */
  mechanism?: 'marker' | 'lettering';
  lettering?: LetteringConfig;
  /** Time budget in milliseconds. */
  ms: number;
  /** Budget that replaces `ms` once `hurried()` returns true. */
  rush: number;
}

export interface Stroke {
  pts: Point[];
  closed?: boolean;
  pen?: number;
  mark?: string;
  group?: number;
}

interface ArtBase {
  size: number;
  matrix: ArrayLike<ArrayLike<number | boolean>>;
  strokes: Stroke[];
  doodles: { name: string }[];
  score: number;
}

export interface DoodleArt extends ArtBase {
  style?: undefined;
  bites: Point[];
  dots: Point[];
}

export interface IconArt extends ArtBase {
  style: 'icons';
  /** Blank margin in modules; doodle pages use `QUIET` instead. */
  quiet: number;
  bites: [x: number, y: number, onColour?: boolean | number][];
  bumps: Point[];
  loose: Point[];
  links: Point[][];
}

export type Art = DoodleArt | IconArt;

export function search(
  job: SearchJob,
  wanted: () => boolean,
  hurried: () => boolean,
  seed?: () => number,
): Promise<Art[]>;

/** `ink` is a 6-digit hex colour for icon pages; `fill` overrides the icons' flat fill colour. */
export function toSVG(art: Art, ink?: string, fill?: string): string;

/** Blank margin around a doodle page, in modules. */
export const QUIET: number;
/** Flat fill colour that goes with each ink, keyed by the ink's hex value. */
export const FILLS: Record<string, string>;
/** SVG of a word in the engine's handwriting. Expects only characters `writable` keeps. */
export function lettering(word: string): string;
/** The message reduced to characters the pen can write. */
export function writable(message: string): string;
export function fits(text: string, version: number, level?: 'L' | 'M' | 'H'): boolean;

export interface SolveOptions {
  text: string;
  version: number;
  target: number[][];
  weight: number[][];
  spend?: number;
  worth?: number;
  mask?: number;
  passes?: number;
  heat?: number;
  rand?: () => number;
  /** Error correction level. The Doodle/Icons engine uses L; Topography uses H. */
  level?: 'L' | 'M' | 'H';
}

export interface SolveResult {
  matrix: number[][];
  mask: number;
  cost: number;
  freeBits: number;
}

export function solve(options: SolveOptions): SolveResult;
/** Clears cached solver forms between independent art jobs. */
export function resetSolveCache(): void;
/** QR version for an icons page, or null if the text is too long. */
export function versionFor(text: string): number | null;
