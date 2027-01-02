// Public API of the doodle engine, for the browser worker and the renderer.
// Adapted from Doodle QR (https://qr.arman.wtf/) by @codingwitharman.
import { toSVG as doodleSVG } from './doodle-svg.js';
import { toSVG as iconSVG } from './icon-svg.js';

export { search } from './search.js';
export { QUIET, lettering } from './doodle-svg.js';
export { FILLS } from './icon-svg.js';
export { writable } from './words.js';
export { fits, solve, resetSolveCache } from './qr.js';
export { versionFor } from './icon-page.js';

export const toSVG = (art, ink, fill) =>
  art.style === 'icons' ? iconSVG(art, ink, fill) : doodleSVG(art, ink);
