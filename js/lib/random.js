// One source of randomness for every game.
//
// Normally it is Math.random. Before each run the play page calls
// useSeed(seed), so the same seed deals the same digits, cards, faces and
// statements on every device. Only one game runs at a time, so a single
// module-level source is enough, with one catch: a quit run can finish
// later, while the next one is playing. Its release() must not touch the
// newer run's source, so release only resets the source it installed.

let source = Math.random;

/** Mulberry32: a small, fast, well-distributed 32-bit generator. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Make the following draws repeatable (null: true randomness again).
 * Returns release(), which goes back to Math.random only if this seed's
 * source is still the active one.
 */
export function useSeed(seed) {
  const mine = seed == null ? Math.random : seeded(seed);
  source = mine;
  return () => {
    if (source === mine) source = Math.random;
  };
}

/** A float in [0, 1) from the current source. */
export const random = () => source();

/** Stable 32-bit hash of a string (FNV-1a), for turning "2026-12-13:lineup" into a seed. */
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A fresh random seed, for challenges started from practice. */
export const newSeed = () => Math.floor(Math.random() * 0xffffffff) >>> 0;
