// Scoring for "mark everything that applies" rounds (Scene Change, Lineup).
// Pure functions: no DOM, easy to test.

/**
 * marked, expected: Sets of ids.
 * Score = max(0, hits − falsePositives) / expected × 100, so guessing
 * everything is never better than guessing nothing.
 */
export function scoreMarks(marked, expected) {
  let hits = 0;
  let falsePositives = 0;
  for (const id of marked) {
    if (expected.has(id)) hits++;
    else falsePositives++;
  }
  const score = expected.size ? (Math.max(0, hits - falsePositives) / expected.size) * 100 : 0;
  return { hits, falsePositives, score };
}

/** Mean of round scores, rounded to a whole number (0 when empty). */
export function meanScore(scores) {
  if (!scores.length) return 0;
  return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
}
