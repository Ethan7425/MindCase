// Seeded randomness, the daily case, and share/challenge helpers.
// Run from the project root:  node --test tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { useSeed, seeded, hashString } from '../js/lib/random.js';
import { dayKey, dayNumber, previousDay, dailyGameIds, dailySeed, dailyResults, currentStreak, longestStreak, msUntilNextDay } from '../js/lib/daily.js';
import { points, bar, formatScore, dailyText, resultText, encodeChallenge, decodeChallenge, challengeParts, challengeLink, codeFromText, isLocalAddress, BAR_CELLS } from '../js/lib/share.js';
import { qrMatrix, qrPath } from '../js/lib/qr.js';
import { generateScene } from '../js/games/sceneChange.js';
import { makeCase } from '../js/games/witness.js';
import { makePhotoLineup } from '../js/lib/photos.js';
import { deal } from '../js/games/cardCount.js';
import { games, getGame, challengeGame } from '../js/games/index.js';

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
  const vs = resultText({ game: getGame('lineup'), score: 80, name: 'Sam', rival: { name: 'Jo', score: 60 }, link: 'http://x/#/c/c' });
  assert.match(vs, /Jo · 60%\n.*Sam · 80%\nSame case, your turn: http:\/\/x\/#\/c\/c$/);
});

test('challenge codes round-trip and reject junk', () => {
  const c = { tag: 'DS', seed: 4294967295, score: 9, name: 'Ana María' };
  const code = encodeChallenge(c);
  assert.equal(code, 'DS-3ZZZ-ZZZ-9-Ana_María');
  assert.deepEqual(decodeChallenge(code), c);
  assert.deepEqual(challengeParts(c), ['DS', '3ZZZ', 'ZZZ', '9']);
  // Read aloud or typed: any case, look-alikes (O→0, I/L→1), percent-encoded links.
  const seed = decodeChallenge('DS-0001-0A1-12').seed;
  assert.equal(decodeChallenge('ds-ooo1-oai-12').seed, seed);
  assert.equal(decodeChallenge('DS-000L-0A1-12').seed, seed);
  assert.equal(decodeChallenge('DS-3ZZZ-ZZZ-9-Ana_Mar%C3%ADa').name, 'Ana María');
  assert.equal(decodeChallenge(encodeChallenge({ tag: 'CC', seed: 0, score: 3, name: '' })).name, 'A friend');
  assert.equal(encodeChallenge({ tag: 'CC', seed: 0, score: 3, name: '' }), 'CC-0000-000-3');
  // Names can't break the format; dashes in names survive.
  assert.equal(decodeChallenge(encodeChallenge({ ...c, name: 'a~b  c#d' })).name, 'a b c d');
  assert.equal(decodeChallenge(encodeChallenge({ ...c, name: 'Jean-Luc' })).name, 'Jean-Luc');
  // Every seed survives the trip.
  for (const n of [0, 1, 31, 32, 123456789, 2 ** 31, 4294967295]) assert.equal(decodeChallenge(encodeChallenge({ ...c, seed: n })).seed, n);
  for (const bad of ['', 'nope', 'D-0000-000-1', 'DS-000-0000-1', 'DS-0000-000-x', 'DS-4000-000-1', 'DS-00U0-000-1', 'DS-0000-000-12345', '%E0%A4%A']) {
    assert.equal(decodeChallenge(bad), null, bad);
  }
});

test('older challenge codes still open', () => {
  assert.deepEqual(decodeChallenge('digit-span~kf12az~9~Sam'), { gameId: 'digit-span', seed: parseInt('kf12az', 36), score: 9, name: 'Sam' });
  assert.equal(decodeChallenge('digit-span~kf12az~9~Ana_Mar%C3%ADa').name, 'Ana María');
  for (const bad of ['digit-span~zz~x~Sam', 'digit span~1~2~x', 'a~zzzzzzzz~1~x', 'a~1~2~x~y']) assert.equal(decodeChallenge(bad), null, bad);
  assert.equal(challengeGame(decodeChallenge('digit-span~kf12az~9~Sam')).id, 'digit-span');
});

test('links and pasted text', () => {
  const link = challengeLink('CC-1KQM-2XD-18-Ana_María', 'https://x.github.io/mindcase/');
  assert.equal(link, 'https://x.github.io/mindcase/#/c/CC-1KQM-2XD-18-Ana_Mar%C3%ADa');
  assert.equal(codeFromText(link), 'CC-1KQM-2XD-18-Ana_Mar%C3%ADa');
  assert.equal(decodeChallenge(codeFromText(link)).name, 'Ana María');
  assert.equal(codeFromText('http://x/#/challenge/digit-span~a~1~B'), 'digit-span~a~1~B');
  assert.equal(codeFromText('  CC-0000-000-3 '), 'CC-0000-000-3');
  assert.equal(challengeGame(decodeChallenge('cc-0000-000-3')).id, 'card-count');
  assert.equal(challengeGame(decodeChallenge('ZZ-0000-000-3')), null);
  // Without a link (app not online yet) the text says where to enter the code.
  assert.match(resultText({ game: getGame('lineup'), score: 80, name: 'Sam', code: 'LU-0000-000-80-Sam' }), /enter LU-0000-000-80-Sam$/);
});

test('every game has a unique two-letter tag and real-life notes', () => {
  const tags = games.map((g) => g.tag);
  assert.ok(tags.every((t) => /^[A-Z]{2}$/.test(t)), tags.join());
  assert.equal(new Set(tags).size, games.length);
  for (const g of games) {
    assert.ok(g.realLife?.length >= 2, g.id);
    for (const line of g.realLife) assert.ok(typeof line === 'string' && line.length > 30 && line.length < 260, `${g.id}: ${line}`);
  }
});

test('QR codes: structure, size and fixed patterns', () => {
  for (const [text, version] of [['A', 1], ['x'.repeat(14), 1], ['x'.repeat(15), 2], ['https://x.github.io/mindcase/#/c/CC-1KQM-2XD-18-Sam', 4], ['x'.repeat(213), 10]]) {
    const m = qrMatrix(text);
    assert.equal(m.length, 17 + 4 * version, text.length + ' chars');
    assert.ok(m.every((row) => row.length === m.length));
    // Finder patterns in three corners: dark ring, light ring, dark core.
    for (const [cx, cy] of [[3, 3], [m.length - 4, 3], [3, m.length - 4]]) {
      assert.equal(m[cy][cx], true);
      assert.equal(m[cy - 3][cx], true);
      assert.equal(m[cy - 2][cx], false);
    }
    // Timing line alternates.
    for (let i = 8; i < m.length - 8; i++) assert.equal(m[6][i], i % 2 === 0);
    assert.equal(m[m.length - 8][8], true, 'dark module');
  }
  assert.deepEqual(qrMatrix('same'), qrMatrix('same'));
  assert.throws(() => qrMatrix('x'.repeat(214)), RangeError);
  assert.match(qrPath([[true, true], [false, true]], 1), /^M1 1h2v1h-2zM2 2h1v1h-1z$/);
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

// ---- Daily roster and themes ----

import { rosterOn } from '../js/lib/daily.js';
import { THEMES, resolveTheme, PREFS_SCHEMA } from '../js/lib/prefs.js';
import { readFileSync } from 'node:fs';

test('a game added later never changes earlier daily cases', () => {
  const before = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const after = [...before.map((id) => ({ id })), { id: 'h', since: '2026-12-18' }];
  for (const day of ['2026-12-01', '2026-12-10', '2026-12-17']) {
    assert.deepEqual(rosterOn(day, after), before);
    assert.deepEqual(dailyGameIds(day, after), dailyGameIds(day, before));
  }
  assert.deepEqual(rosterOn('2026-12-18', after), [...before, 'h']);
  for (const g of games) if (g.since) assert.match(g.since, /^\d{4}-\d{2}-\d{2}$/);
});

test('every theme has a CSS block, and the early script in index.html knows them all', () => {
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const early = html.match(/\/\^\((.*?)\)\$\//)[1].split('|').sort();
  const real = THEMES.map((t) => t.value).filter((v) => v !== 'auto');
  assert.deepEqual(early, [...real].sort());
  for (const theme of real) assert.ok(css.includes(`[data-theme='${theme}']`), theme);
  assert.deepEqual(PREFS_SCHEMA[0].options.map((o) => o.value), THEMES.map((t) => t.value));
  assert.equal(resolveTheme('auto', true), 'day');
  assert.equal(resolveTheme('auto', false), 'night');
  assert.equal(resolveTheme('lab', true), 'lab');
});

// ---- Backups ----

import { makeBackup, checkBackup, mergeBackup, backupToText, readBackup } from '../js/lib/backup.js';

const run = (gameId, at, score = 50, extra = {}) => ({ gameId, at, score, mode: 'practice', seed: 1, settings: {}, metrics: {}, ...extra });

test('backup: merging adds new runs, keeps one copy of shared runs, never removes', () => {
  const local = { profile: { name: 'Sam' }, sessions: [run('lineup', 1), run('plates', 5)], settings: { lineup: { rounds: 5 } }, prefs: { theme: 'lab' } };
  const backup = checkBackup(
    makeBackup({ profile: { name: 'Other' }, sessions: [run('lineup', 1), run('names', 3), run('names', 9)], settings: { lineup: { rounds: 1 }, plates: { cars: 2 } }, prefs: { theme: 'day' } })
  );
  const m = mergeBackup(local, backup);
  assert.equal(m.added, 2);
  assert.equal(m.already, 1);
  assert.deepEqual(m.sessions.map((s) => s.at), [1, 3, 5, 9], 'oldest first, no duplicate');
  assert.equal(m.profile.name, 'Sam', 'local name wins');
  assert.equal(m.settings.lineup.rounds, 5, 'local settings win');
  assert.equal(m.settings.plates.cars, 2, 'backup fills in what is missing');
  assert.equal(m.prefs.theme, 'lab');
  const empty = mergeBackup({ profile: {}, sessions: [], settings: {}, prefs: {} }, backup);
  assert.equal(empty.profile.name, 'Other');
  assert.equal(empty.prefs.theme, 'day');
});

test('backup: text form round-trips, survives line breaks, rejects junk', async () => {
  const sessions = Array.from({ length: 300 }, (_, i) => run(games[i % games.length].id, 1_700_000_000_000 + i * 1000, i % 100, { day: '2026-12-01' }));
  const backup = makeBackup({ profile: { name: 'Ana' }, sessions, settings: {}, prefs: {} });
  const text = await backupToText(backup);
  assert.match(text, /^MINDCASE1\.[A-Za-z0-9_-]+$/);
  assert.ok(text.length < JSON.stringify(backup).length / 3, 'compressed');
  const wrapped = text.replace(/(.{70})/g, '$1\n'); // pasted through a mail app
  const back = await readBackup(wrapped);
  assert.equal(back.sessions.length, 300);
  assert.equal(back.profile.name, 'Ana');
  assert.equal((await readBackup(JSON.stringify(backup))).sessions.length, 300, 'a backup file reads too');
  await assert.rejects(readBackup('hello'), /isn’t a complete backup/);
  await assert.rejects(readBackup(text.slice(0, -20)), /isn’t a complete backup/);
  await assert.rejects(readBackup('{"app":"other"}'), /not a Mindcase backup/);
  const junk = checkBackup({ app: 'mindcase', version: 1, sessions: [run('a', 1), { gameId: 'b' }, null, 'x'] });
  assert.equal(junk.sessions.length, 1, 'broken runs are dropped');
});

// ---- Mistake review ----

import { handReview } from '../js/games/cardCount.js';
import { describeChange, cellName } from '../js/games/sceneChange.js';

test('review: a missed hand lists the running count card by card', () => {
  const cards = [{ rank: '5', suit: { symbol: '♥', red: true } }, { rank: 'K', suit: { symbol: '♠', red: false } }, { rank: '2', suit: { symbol: '♦', red: true } }];
  const r = handReview(cards, 'hilo', null, 1);
  assert.deepEqual(r.cards.map((c) => c.running), ['+1', '0', '+1']);
  assert.equal(r.yours, 'Don’t know');
  assert.equal(r.answer, '+1');
  assert.equal(handReview(cards, 'sum', 20, 17).cards.at(-1).running, '17');
});

test('review: scene changes read as plain sentences', () => {
  const before = [{ cell: 0, shape: 'circle', color: 0 }, { cell: 6, shape: 'square', color: 1 }];
  const after = [{ cell: 2, shape: 'circle', color: 0 }, { cell: 6, shape: 'square', color: 3 }, { cell: 8, shape: 'triangle', color: 2 }];
  assert.equal(cellName(5, 3), 'row 2, column 3');
  assert.equal(describeChange({ type: 'moved', cells: [0, 2] }, before, after, 3), 'The red circle moved from row 1, column 1 to row 1, column 3.');
  assert.equal(describeChange({ type: 'recolored', cells: [6] }, before, after, 3), 'The blue square at row 3, column 1 turned yellow.');
  assert.equal(describeChange({ type: 'added', cells: [8] }, before, after, 3), 'A green triangle appeared at row 3, column 3.');
  assert.equal(describeChange({ type: 'removed', cells: [6] }, before, after, 3), 'The blue square at row 3, column 1 disappeared.');
});
