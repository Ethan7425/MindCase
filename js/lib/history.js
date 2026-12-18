// How a new score stands against your own past runs of the same file:
// rank, average, best, and the recent trend for the result page; and a
// summary of past runs for the brief and the Record page.
// Pure: it gets the sessions saved *before* this run, and an optional
// `same(session)` test so runs only compare with runs played the same way
// (see conditionsOf in presets.js).

const RECENT = 12; // runs drawn in the trend line, this one included
const AVERAGE_OF = 10; // recent runs the average is taken over

/**
 * { runs, rank, best, average, delta, recent } for `score` on `gameId`.
 *   runs     how many runs on file, this one included
 *   rank     1 = best ever (ties share the better rank)
 *   best     best score before this run (null on a first run)
 *   average  mean of up to the last 10 runs before this one (null on a first run)
 *   delta    score − average (null on a first run)
 *   recent   up to 12 scores, oldest first, ending with this one
 */
export function standing(previous, gameId, score, same = () => true) {
  const past = previous.filter((s) => s.gameId === gameId && typeof s.score === 'number' && same(s)).sort((a, b) => a.at - b.at);
  const scores = past.map((s) => s.score);
  const lastFew = scores.slice(-AVERAGE_OF);
  const average = lastFew.length ? lastFew.reduce((a, b) => a + b, 0) / lastFew.length : null;
  return {
    runs: scores.length + 1,
    rank: 1 + scores.filter((s) => s > score).length,
    best: scores.length ? Math.max(...scores) : null,
    average,
    delta: average === null ? null : score - average,
    recent: [...scores.slice(-(RECENT - 1)), score],
  };
}

/** "1st", "2nd", "3rd", "11th", "22nd" … */
export function ordinal(n) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
}

/** Whole numbers as they are, others to one decimal: 5, 5.5. */
export const round1 = (n) => (Number.isInteger(n) ? String(n) : (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, ''));

/**
 * One line comparing this run with your average, in the game's unit:
 * "3 % above your average", "1.5 tiles below your average", "Right on your average".
 */
export function trendLine(delta, unit) {
  if (delta === null) return null;
  const size = Math.abs(delta);
  if (size < 0.05) return 'Right on your average';
  const amount = unit === '%' ? `${round1(size)} %` : `${round1(size)} ${size === 1 ? unit.replace(/s$/, '') : unit}`;
  return `${amount} ${delta > 0 ? 'above' : 'below'} your average`;
}

/**
 * Past runs of one file, for the brief and the Record page:
 * { runs, average (of up to the last 10), best, last, delta (last − the
 * average of the runs before it) }, or null with no runs.
 */
export function summary(sessions, gameId, same = () => true) {
  const scores = sessions
    .filter((s) => s.gameId === gameId && typeof s.score === 'number' && same(s))
    .sort((a, b) => a.at - b.at)
    .map((s) => s.score);
  if (!scores.length) return null;
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const before = scores.slice(0, -1).slice(-AVERAGE_OF);
  const last = scores.at(-1);
  return {
    runs: scores.length,
    average: mean(scores.slice(-AVERAGE_OF)),
    averageOf: Math.min(scores.length, AVERAGE_OF),
    best: Math.max(...scores),
    last,
    delta: before.length ? last - mean(before) : null,
  };
}

/**
 * Where a score sits against a published range { low, high }:
 * 'below' | 'within' | 'above'.
 */
export const againstRange = (score, { low, high }) => (score < low ? 'below' : score > high ? 'above' : 'within');
