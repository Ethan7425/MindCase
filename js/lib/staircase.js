// Adaptive span tracker shared by the span games.
//
//   const s = createStaircase({ start: 3, min: 3, max: 12, maxFailures: 2 });
//   while (!s.done) { const ok = await trial(s.length); s.record(ok); }
//   s.best  // longest length answered correctly (0 if none)
//
// Rules: correct -> length + 1, miss -> length - 1 (never below `min`).
// Ends after `maxFailures` misses in total, or when a correct answer at
// `max` is recorded (the player has passed the maximum length).

export function createStaircase({ start, min = start, max, maxFailures }) {
  let length = Math.min(Math.max(start, min), max);
  let best = 0;
  let trials = 0;
  let misses = 0;
  let done = false;

  return {
    get length() {
      return length;
    },
    get best() {
      return best;
    },
    get trials() {
      return trials;
    },
    get misses() {
      return misses;
    },
    get done() {
      return done;
    },
    record(correct) {
      if (done) return;
      trials++;
      if (correct) {
        best = Math.max(best, length);
        if (length >= max) done = true;
        else length++;
      } else {
        misses++;
        if (misses >= maxFailures) done = true;
        else length = Math.max(min, length - 1);
      }
    },
  };
}
