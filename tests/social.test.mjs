// Seeded randomness, the daily case, and share/challenge helpers.
// Run from the project root:  node --test tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { useSeed, seeded, hashString } from '../js/lib/random.js';
import { dayKey, dayNumber, previousDay, dailyGameIds, dailySeed, dailyResults, currentStreak, longestStreak, msUntilNextDay } from '../js/lib/daily.js';
import { points, bar, formatScore, dailyText, resultText, encodeChallenge, decodeChallenge, isLocalAddress, BAR_CELLS } from '../js/lib/share.js';
import { generateScene } from '../js/games/sceneChange.js';
import { makeCase } from '../js/games/witness.js';
import { makePhotoLineup } from '../js/lib/photos.js';
import { deal } from '../js/games/cardCount.js';
import { games, getGame } from '../js/games/index.js';

const ids = games.map((g) => g.id);

// ---- Seeds ----

test('seeded: same seed, same stream; different seed, different stream', () => {
  const a = seeded(42);
  const b = seeded(42);
  const c = seeded(43);
  const sa = Array.from({ length: 5 }, a);
  assert.deepEqual(sa, Array.from({ length: 5 }, b));
  assert.notDeepEqual(sa, Array.from({ length: 5 }, c));
  sa.forEach((x) => assert.ok(x >= 0 && x < 1));
});

test('useSeed makes every game generator repeatable', () => {
  const draw = () => ({
    scene: generateScene(16, 6),
    witness: makeCase(5, 4),
    lineup: makePhotoLineup(2, 6, 'close').lineup.map((p) => p.id),
    cards: deal(10),
  });
  useSeed(1234);
  const first = draw();
  useSeed(1234);
  const second = draw();
  useSeed(99);
  const other = draw();
  useSeed(null);
  assert.deepEqual(first, second);
  assert.notDeepEqual(first, other);
});

test('hashString is stable', () => {
  assert.equal(hashString('2026-12-13:lineup'), hashString('2026-12-13:lineup'));
  assert.notEqual(hashString('a'), hashString('b'));
});

// ---- Daily case ----

test('day keys and numbers are UTC', () => {
  assert.equal(dayKey(Date.UTC(2026, 11, 13, 23, 59)), '2026-12-13');
  assert.equal(dayKey(Date.UTC(2026, 11, 14, 0, 0)), '2026-12-14');
  assert.equal(dayNumber('2026-12-01'), 1);
  assert.equal(dayNumber('2026-12-13'), 13);
  assert.equal(dayNumber('2027-01-01'), 32);
  assert.equal(previousDay('2027-01-01'), '2026-12-31');
  assert.equal(msUntilNextDay(Date.UTC(2026, 11, 13, 23, 0)), 3_600_000);
});

test('daily files: three distinct games, the same for everyone that day', () => {
  for (const key of ['2026-12-13', '2026-12-14', '2027-03-01']) {
    const pickA = dailyGameIds(key, ids);
    assert.deepEqual(pickA, dailyGameIds(key, ids));
    assert.equal(pickA.length, 3);
    assert.equal(new Set(pickA).size, 3);
    pickA.forEach((id) => assert.ok(ids.includes(id)));
  }
  // Over a month every game should come up.
  const seen = new Set();
  for (let d = 1; d <= 30; d++) dailyGameIds(`2027-01-${String(d).padStart(2, '0')}`, ids).forEach((id) => seen.add(id));
  assert.equal(seen.size, ids.length);
  assert.notEqual(dailySeed('2026-12-13', 'lineup'), dailySeed('2026-12-14', 'lineup'));
});

const closeDay = (key, score = 50) => dailyGameIds(key, ids).map((gameId) => ({ gameId, mode: 'daily', day: key, score }));

test('daily results: first attempt wins, practice does not count', () => {
  const key = '2026-12-13';
  const [first] = dailyGameIds(key, ids);
  const sessions = [
    { gameId: first, mode: 'practice', score: 99 },
    { gameId: first, mode: 'daily', day: key, score: 3 },
    { gameId: first, mode: 'daily', day: key, score: 9 },
  ];
  assert.equal(dailyResults(sessions, key)[first].score, 3);
  assert.equal(Object.keys(dailyResults(sessions, '2026-12-12')).length, 0);
});

test('streaks count consecutive fully closed days', () => {
  const sessions = [...closeDay('2026-12-10'), ...closeDay('2026-12-11'), ...closeDay('2026-12-12'), ...closeDay('2026-12-08')];
  // Today (13th) still open: the streak runs to yesterday.
  assert.equal(currentStreak(sessions, ids, '2026-12-13'), 3);
  assert.equal(currentStreak([...sessions, ...closeDay('2026-12-13')], ids, '2026-12-13'), 4);
  // A partly played day doesn't count.
  const partial = closeDay('2026-12-13').slice(0, 2);
  assert.equal(currentStreak([...sessions, ...partial], ids, '2026-12-13'), 3);
  assert.equal(currentStreak(sessions, ids, '2026-12-15'), 0);
  assert.equal(longestStreak(sessions, ids), 3);
  assert.equal(longestStreak([], ids), 0);
});

// ---- Points, text, challenge codes ----

test('points: percent as is, spans against topScore, clamped to 0–100', () => {
  const pct = getGame('witness');
  const digits = getGame('digit-span');
  assert.equal(points(pct, 73), 73);
  assert.equal(points(digits, 6), 50);
  assert.equal(points(digits, 30), 100);
  assert.equal(points(digits, 0), 0);
  assert.equal(bar(70), '▰▰▰▰▰▰▰▱▱▱');
  assert.equal(bar(0).length, BAR_CELLS);
  assert.equal(formatScore(pct, 80), '80%');
  assert.equal(formatScore(digits, 8), '8 digits');
  assert.equal(formatScore(digits, null), '—');
});

test('share text reads well in a chat', () => {
  const rows = [
    { game: getGame('digit-span'), score: 9 },
    { game: getGame('lineup'), score: 50 },
    { game: getGame('witness'), score: null },
  ];
  const text = dailyText({ number: 13, rows, streak: 4 });
  assert.equal(
    text,
    ['Mindcase · Daily Case No. 13', '▰▰▰▰▰▰▰▰▱▱ Digit Span · 9 digits', '▰▰▰▰▰▱▱▱▱▱ Lineup · 50%', '▱▱▱▱▱▱▱▱▱▱ Witness Statement · not played', '125 / 300 points · 4-day streak'].join('\n')
  );
  const vs = resultText({ game: getGame('lineup'), score: 80, name: 'Sam', rival: { name: 'Jo', score: 60 }, link: 'http://x/#/challenge/c' });
  assert.match(vs, /Jo · 60%\n.*Sam · 80%\nSame case, your turn: http:\/\/x\/#\/challenge\/c$/);
});

test('challenge codes round-trip and reject junk', () => {
  const c = { gameId: 'digit-span', seed: 4294967295, score: 9, name: 'Ana María' };
  assert.equal(encodeChallenge(c).split('~')[3], 'Ana_Mar%C3%ADa');
  const code = encodeChallenge(c);
  assert.match(code, /^digit-span~[0-9a-z]+~9~/);
  assert.deepEqual(decodeChallenge(code), c);
  // Names can't break the format.
  assert.equal(decodeChallenge(encodeChallenge({ ...c, name: 'a~b  c' })).name, 'a b c');
  assert.equal(decodeChallenge(encodeChallenge({ ...c, name: '' })).name, 'A friend');
  for (const bad of ['', 'nope', 'digit-span~zz~x~Sam', 'digit span~1~2~x', 'a~1~2~%E0%A4%A', 'a~zzzzzzzz~1~x', 'a~1~2~x~y']) {
    assert.equal(decodeChallenge(bad), null, bad);
  }
});

test('local addresses are recognised', () => {
  for (const h of ['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '']) assert.ok(isLocalAddress(h), h);
  for (const h of ['mindcase.example.com', 'user.github.io']) assert.ok(!isLocalAddress(h), h);
});

test('a finished stale run cannot reset a newer run’s seed', () => {
  const draw = () => generateScene(16, 6);
  const releaseOld = useSeed(1);
  const releaseNew = useSeed(77);
  const a = draw();
  releaseOld(); // the quit run finally returns
  const b = draw();
  releaseNew();
  useSeed(77);
  const a2 = draw();
  const b2 = draw();
  useSeed(null);
  assert.deepEqual([a, b], [a2, b2]);
});
