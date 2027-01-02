// Looks for a good page for as long as it is given. Runs in workers, or in the page if they are unavailable.
import { breathe } from './common.js';
import { sizesFor } from './words.js';
import { begin, improve, finish } from './doodle-page.js';
import { search as searchIcons } from './icon-page.js';
import { searchLettering } from './lettering.js';

const DRAFTING = 0.3; // share of the time spent on first drafts; the rest goes into improving the best one
const HEAT = 9; // how much worse a page may get for a while, in points
const DUDS = 40; // layouts that may fail before a message counts as impossible
const MIN_STEPS = 90; // improvements a page gets even on a slow device
const PATIENCE = 2.5; // but never for longer than this many times the planned duration

/**
 * How far an improvement run has got, from 0 to 1. It needs both its planned time and its minimum number of
 * steps, so a slow or busy device works longer instead of returning a rough page.
 * @param {number} elapsed time spent, as a share of the planned duration
 * @param {number} steps improvements made so far
 */
function improvement(elapsed, steps) {
  return Math.max(Math.min(elapsed, steps / MIN_STEPS), elapsed / PATIENCE);
}

const randomSeed = () => Math.floor(Math.random() * 2 ** 32);

/**
 * @param {{text: string, message: string, look: 'doodle'|'icons', ms: number, rush: number}} job works for `ms`, or only `rush` if hurried
 * @param {() => boolean} wanted turns false once nobody is waiting for the answer
 * @param {() => boolean} hurried turns true once somebody is
 * @returns {Promise<object[]>} the best page found, if any
 */
async function search(job, wanted, hurried, seed = randomSeed) {
  if (job.look === 'icons') return searchIcons(job, wanted, hurried, seed);
  if (job.mechanism === 'lettering') return searchLettering(job, wanted, hurried, seed);
  return searchDoodles(job, wanted, hurried, seed);
}

async function searchDoodles({ text, message, ms, rush }, wanted, hurried, seed) {
  const sizes = sizesFor(text, message);
  if (!sizes.length) return [];
  const start = performance.now();
  const spent = () => (performance.now() - start) / (hurried() ? rush : ms);
  let pause = start;
  const rest = async () => {
    if (performance.now() - pause > 40) {
      await breathe();
      pause = performance.now();
    }
  };

  let draft = null;
  let duds = 0;
  for (
    let turn = Math.floor(Math.random() * sizes.length);
    wanted() && (spent() < DRAFTING || !draft) && duds < DUDS;
    turn++
  ) {
    const next = begin({ text, message, version: sizes[turn % sizes.length], seed: seed() });
    if (!next) duds++;
    else if (!draft || next.best.score < draft.best.score) draft = next;
    await rest();
  }
  let steps = 0;
  const progress = () => (hurried() ? spent() : improvement(spent(), steps));
  for (let done = progress(); draft && wanted() && done < 1; done = progress()) {
    improve(draft, done < 0.85 ? HEAT * (0.85 - done) : 0);
    steps++;
    await rest();
  }
  return draft && wanted() ? [finish(draft)] : [];
}

export { search, improvement, MIN_STEPS, PATIENCE };
