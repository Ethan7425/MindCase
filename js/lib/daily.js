// The daily case: the same few files for everyone on a given day.
//
// Days are counted in UTC so friends in different time zones share a case;
// a new one opens at 00:00 UTC. Daily and challenge runs always use each
// game's default settings, so scores are comparable.
// Everything here is pure (dates are passed in), which keeps it testable.

import { hashString, seeded } from './random.js';

export const FILES_PER_DAY = 3;
const DAY_ONE = Date.UTC(2026, 11, 1); // Daily Case No. 1
const DAY_MS = 86_400_000;

/** "2026-12-13" for the UTC day containing `now`. */
export const dayKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

/** Case number of a day: 1 on DAY_ONE, counting up. */
export const dayNumber = (key) => Math.floor((Date.parse(`${key}T00:00:00Z`) - DAY_ONE) / DAY_MS) + 1;

/** The key of the day before `key`. */
export const previousDay = (key) => dayKey(Date.parse(`${key}T00:00:00Z`) - DAY_MS);

/** Milliseconds until the next case opens. */
export const msUntilNextDay = (now = Date.now()) => DAY_MS - (now % DAY_MS);

/**
 * The games in the draw on a given day. Entries are ids, or games with an
 * optional `since` day key: a game added later stays out of earlier days,
 * so adding one never rewrites past cases (or the streaks built on them).
 */
export const rosterOn = (key, games) =>
  games.filter((g) => typeof g === 'string' || !g.since || g.since <= key).map((g) => (typeof g === 'string' ? g : g.id));

/** The ids of the day's files, in play order. Depends only on the day and the registry. */
export function dailyGameIds(key, games, count = FILES_PER_DAY) {
  const rand = seeded(hashString(`mindcase:${key}`));
  const ids = rosterOn(key, games);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, Math.min(count, ids.length));
}

/** Seed for one file of one day. */
export const dailySeed = (key, gameId) => hashString(`${key}:${gameId}`);

/** Daily sessions of one day, keyed by game id (first attempt wins). */
export function dailyResults(sessions, key) {
  const out = {};
  for (const s of sessions) {
    if (s.mode === 'daily' && s.day === key && !(s.gameId in out)) out[s.gameId] = s;
  }
  return out;
}

/** True when every file of that day was closed. */
export function dayComplete(sessions, key, gameIds) {
  const done = dailyResults(sessions, key);
  return dailyGameIds(key, gameIds).every((id) => id in done);
}

/**
 * Consecutive completed days ending today, or ending yesterday if today's
 * case is still open (so the streak doesn't look broken in the morning).
 */
export function currentStreak(sessions, gameIds, today) {
  let key = dayComplete(sessions, today, gameIds) ? today : previousDay(today);
  let streak = 0;
  while (dayComplete(sessions, key, gameIds)) {
    streak++;
    key = previousDay(key);
  }
  return streak;
}

/** Longest run of completed days on record. */
export function longestStreak(sessions, gameIds) {
  const days = [...new Set(sessions.filter((s) => s.mode === 'daily').map((s) => s.day))]
    .filter((key) => dayComplete(sessions, key, gameIds))
    .sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const key of days) {
    run = prev && previousDay(key) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = key;
  }
  return best;
}

/** "Sunday 13 December" for a UTC day key; without the weekday if asked. */
export const longDate = (key, weekday = true) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: weekday ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

/** "5 h 12 min" until the next daily case. */
export function countdown(now = Date.now()) {
  const mins = Math.ceil(msUntilNextDay(now) / 60_000);
  const h = Math.floor(mins / 60);
  return h ? `${h} h ${mins % 60} min` : `${mins} min`;
}

/** [hours, minutes, seconds] until the next case, for a ticking clock. */
export function clockParts(now = Date.now()) {
  const total = Math.ceil(msUntilNextDay(now) / 1000) % 86_400;
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
}
