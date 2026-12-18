// Pure-logic tests. Run from the project root:  node --test tests/
// Uses only Node's built-in test runner; no dependencies.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createStaircase } from '../js/lib/staircase.js';
import { resolveSettings, coerceField, defaultSettings } from '../js/lib/settings.js';
import sceneChange, { generateScene, applyChanges, maxObjects, COLOR_COUNT } from '../js/games/sceneChange.js';
import { scoreMarks, meanScore } from '../js/lib/marks.js';
import { hiLoValue, sumValue, countCards, deal, cardsAtLevel, RANKS } from '../js/games/cardCount.js';
import { makeCase, DETAILS, FORMATS } from '../js/games/witness.js';
import { makePhotoLineup, PHOTOS, likeness } from '../js/lib/photos.js';
import { existsSync } from 'node:fs';
import { makeSequence, orderLabels } from '../js/games/gridSequence.js';
import { games } from '../js/games/index.js';

// ---- Staircase ----

test('staircase: +1 on correct, -1 on miss, not below min', () => {
  const s = createStaircase({ start: 3, min: 3, max: 10, maxFailures: 3 });
  assert.equal(s.length, 3);
  s.record(true);
  assert.equal(s.length, 4);
  s.record(true);
  assert.equal(s.length, 5);
  s.record(false);
  assert.equal(s.length, 4);
  s.record(false);
  assert.equal(s.length, 3);
  assert.equal(s.done, false);
  assert.equal(s.best, 4);
  assert.equal(s.trials, 4);
  assert.equal(s.misses, 2);
});

test('staircase: never drops below start', () => {
  const s = createStaircase({ start: 3, min: 3, max: 10, maxFailures: 5 });
  s.record(false);
  s.record(false);
  assert.equal(s.length, 3);
});

test('staircase: ends after maxFailures misses', () => {
  const s = createStaircase({ start: 2, min: 2, max: 10, maxFailures: 2 });
  s.record(false);
  assert.equal(s.done, false);
  s.record(true);
  s.record(false);
  assert.equal(s.done, true);
  assert.equal(s.best, 2);
  s.record(true); // ignored once done
  assert.equal(s.trials, 3);
});

test('staircase: ends when passing max', () => {
  const s = createStaircase({ start: 4, min: 4, max: 5, maxFailures: 2 });
  s.record(true);
  assert.equal(s.length, 5);
  assert.equal(s.done, false);
  s.record(true);
  assert.equal(s.done, true);
  assert.equal(s.best, 5);
});

test('staircase: best is 0 with no correct answers', () => {
  const s = createStaircase({ start: 3, max: 8, maxFailures: 1 });
  s.record(false);
  assert.equal(s.done, true);
  assert.equal(s.best, 0);
});

// ---- Settings clamping ----

const schema = [
  { key: 'len', type: 'number', default: 3, min: 1, max: 20, step: 1 },
  { key: 'ratio', type: 'number', default: 0.5, min: 0, max: 1, step: 0.1 },
  { key: 'back', type: 'toggle', default: false },
  {
    key: 'set',
    type: 'select',
    default: '0-9',
    options: [
      { value: '0-9', label: 'a' },
      { value: '0-1', label: 'b' },
    ],
  },
];

test('settings: defaults when nothing stored', () => {
  assert.deepEqual(resolveSettings(schema, {}), { len: 3, ratio: 0.5, back: false, set: '0-9' });
  assert.deepEqual(resolveSettings(schema, null), { len: 3, ratio: 0.5, back: false, set: '0-9' });
});

test('settings: numbers are coerced and clamped', () => {
  const f = schema[0];
  assert.equal(coerceField(f, '7'), 7);
  assert.equal(coerceField(f, 99), 20);
  assert.equal(coerceField(f, -5), 1);
  assert.equal(coerceField(f, 'abc'), 3);
  assert.equal(coerceField(f, ''), 3);
  assert.equal(coerceField(f, null), 3);
  assert.equal(coerceField(f, 4.6), 5); // integer step rounds
  assert.equal(coerceField(schema[1], 0.25), 0.25); // fractional step does not
});

test('settings: selects fall back to default on unknown values', () => {
  assert.equal(coerceField(schema[3], '0-1'), '0-1');
  assert.equal(coerceField(schema[3], 'hex'), '0-9');
});

test('settings: toggles become booleans', () => {
  assert.equal(coerceField(schema[2], 1), true);
  assert.equal(coerceField(schema[2], 0), false);
  assert.equal(coerceField(schema[2], 'false'), false);
  assert.equal(coerceField(schema[2], 'yes'), true);
});

test('settings: stored values overlay defaults; unknown keys dropped', () => {
  const out = resolveSettings(schema, { len: 50, back: true, junk: 1 });
  assert.deepEqual(out, { len: 20, ratio: 0.5, back: true, set: '0-9' });
});

test('every registered game follows the contract', () => {
  const ids = new Set();
  for (const game of games) {
    assert.ok(!ids.has(game.id), `duplicate id ${game.id}`);
    ids.add(game.id);
    assert.equal(typeof game.run, 'function');
    for (const key of ['id', 'name', 'description', 'scoreUnit']) assert.equal(typeof game[key], 'string', `${game.id}.${key}`);
    assert.match(game.id, /^[a-z0-9-]+$/);
    for (const f of game.settings) {
      if (f.type === 'number') assert.ok(f.min <= f.default && f.default <= f.max, `${game.id}.${f.key} default in range`);
      if (f.type === 'select') assert.ok(f.options.some((o) => o.value === f.default), `${game.id}.${f.key} default is an option`);
    }
    assert.deepEqual(resolveSettings(game.settings, {}), defaultSettings(game));
  }
});

// ---- Scene Change ----

test('scene: generateScene places objects on distinct cells', () => {
  for (let i = 0; i < 50; i++) {
    const scene = generateScene(25, 12);
    assert.equal(scene.length, 12);
    assert.equal(new Set(scene.map((o) => o.cell)).size, 12);
    scene.forEach((o) => assert.ok(o.cell >= 0 && o.cell < 25));
  }
});

test('scene: applyChanges never touches a cell twice and matches expected cells', () => {
  for (let i = 0; i < 300; i++) {
    const cells = 25;
    const changes = 1 + (i % 6);
    const before = generateScene(cells, Math.min(8, maxObjects(cells, changes)));
    const { scene: after, changes: list, expected } = applyChanges(before, cells, changes);
    assert.equal(list.length, changes);
    const touched = list.flatMap((c) => c.cells);
    assert.equal(new Set(touched).size, touched.length, 'a cell was changed twice');
    assert.deepEqual(new Set(touched), expected);
    assert.equal(new Set(after.map((o) => o.cell)).size, after.length, 'two objects share a cell');
    assert.equal(before.length, Math.min(8, maxObjects(cells, changes)), 'input scene mutated');

    for (const c of list) {
      const was = before.find((o) => o.cell === c.cells[0]);
      const now = after.find((o) => o.cell === c.cells[0]);
      if (c.type === 'added') assert.ok(!was && now);
      if (c.type === 'removed') assert.ok(was && !now);
      if (c.type === 'recolored') assert.ok(was && now && was.color !== now.color && was.shape === now.shape);
      if (c.type === 'moved') {
        assert.ok(was && !now);
        const dest = after.find((o) => o.cell === c.cells[1]);
        assert.ok(dest && dest.color === was.color && dest.shape === was.shape);
        assert.ok(!before.find((o) => o.cell === c.cells[1]));
      }
    }
  }
});

test('scene: only enabled change types are used', () => {
  for (let i = 0; i < 100; i++) {
    const before = generateScene(25, 8);
    const { changes } = applyChanges(before, 25, 3, ['recolored']);
    assert.ok(changes.every((c) => c.type === 'recolored'));
  }
});

test('scene: empty type list means all types', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    applyChanges(generateScene(25, 8), 25, 2, []).changes.forEach((c) => seen.add(c.type));
  }
  assert.deepEqual([...seen].sort(), ['added', 'moved', 'recolored', 'removed']);
});

test('scene: falls back to other types when one is impossible', () => {
  // One object, but two "removed" changes wanted: only one is possible.
  const { changes } = applyChanges([{ cell: 0, shape: 'circle', color: 0 }], 9, 2, ['removed']);
  assert.equal(changes.length, 1);
  // With added allowed too, both changes can happen.
  const r = applyChanges([{ cell: 0, shape: 'circle', color: 0 }], 9, 2, ['removed', 'added']);
  assert.equal(r.changes.length, 2);
});

test('scene: maxObjects leaves room for changes', () => {
  assert.equal(maxObjects(25, 2), 22);
  assert.equal(maxObjects(9, 6), 2);
  assert.equal(maxObjects(9, 10), 1);
});

test('marks: scoreMarks', () => {
  const expected = new Set([1, 2, 3, 4]);
  assert.deepEqual(scoreMarks(new Set([1, 2, 3, 4]), expected), { hits: 4, falsePositives: 0, score: 100 });
  assert.deepEqual(scoreMarks(new Set([1, 2]), expected), { hits: 2, falsePositives: 0, score: 50 });
  assert.deepEqual(scoreMarks(new Set([1, 2, 9]), expected), { hits: 2, falsePositives: 1, score: 25 });
  assert.deepEqual(scoreMarks(new Set([7, 8, 9]), expected), { hits: 0, falsePositives: 3, score: 0 });
  assert.deepEqual(scoreMarks(new Set(), expected), { hits: 0, falsePositives: 0, score: 0 });
});

test('marks: meanScore is the rounded mean', () => {
  assert.equal(meanScore([100, 50, 0]), 50);
  assert.equal(meanScore([100, 33.3333]), 67);
  assert.equal(meanScore([]), 0);
});

test('scene: colour count matches the game', () => {
  assert.equal(COLOR_COUNT, 6);
  assert.equal(sceneChange.id, 'scene-change');
});

// ---- Card Count ----

test('cards: Hi-Lo values', () => {
  assert.deepEqual(RANKS.map(hiLoValue), [-1, 1, 1, 1, 1, 1, 0, 0, 0, -1, -1, -1, -1]);
  // A full deck is balanced under Hi-Lo.
  assert.equal(countCards(deal(52), 'hilo'), 0);
});

test('cards: sum values', () => {
  assert.deepEqual(RANKS.map(sumValue), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10]);
  assert.equal(countCards(deal(52), 'sum'), 4 * 85);
});

test('cards: deal draws without replacement and adds decks as needed', () => {
  const hand = deal(52);
  assert.equal(new Set(hand.map((c) => c.rank + c.suit.name)).size, 52);
  assert.equal(deal(80).length, 80);
});

test('cards: level sizes', () => {
  assert.equal(cardsAtLevel(1, 6, 2), 6);
  assert.equal(cardsAtLevel(4, 6, 2), 12);
});

// ---- Witness ----

test('witness: each question has exactly one correct, distinct options', () => {
  for (let i = 0; i < 300; i++) {
    const details = 2 + (i % 10);
    const choices = 2 + (i % 5);
    const { facts, questions } = makeCase(details, choices);
    assert.equal(facts.length, details);
    assert.equal(questions.length, details);
    for (const q of questions) {
      assert.equal(q.options.length, choices, `${q.key} has ${q.options.length} options`);
      assert.equal(new Set(q.options).size, choices, `${q.key} options are distinct`);
      assert.equal(q.options.filter((o) => o === q.answer).length, 1);
      assert.ok(facts.some((f) => f.key === q.key && f.value === q.answer));
    }
  }
});

test('witness: the mirrored mark is always offered', () => {
  for (let i = 0; i < 50; i++) {
    const truth = DETAILS.mark.make();
    const decoys = DETAILS.mark.decoys(truth, 3);
    const other = truth.side === 'left' ? 'right' : 'left';
    assert.ok(decoys.includes(truth.template.replace('{side}', other)));
  }
});

test('witness: plate decoys are near misses in the same format', () => {
  for (let i = 0; i < 100; i++) {
    const truth = DETAILS.plate.make();
    for (const d of DETAILS.plate.decoys(truth, 3)) {
      assert.match(d, /^[1-9][A-Z]{3} \d{3}$/);
      const diff = [...d].filter((ch, j) => ch !== truth.value[j]).length;
      assert.ok(diff >= 1 && diff <= 2, `${truth.value} vs ${d}`);
    }
  }
});

// ---- Lineup ----

test('photos: every listed photo exists, tags are valid, ids unique', () => {
  assert.ok(PHOTOS.length >= 18, 'enough faces for the largest lineup');
  assert.equal(new Set(PHOTOS.map((p) => p.id)).size, PHOTOS.length);
  for (const p of PHOTOS) {
    assert.ok(existsSync(new URL(p.src)), p.src);
    assert.ok(['f', 'm'].includes(p.gender) && ['y', 'm', 'o'].includes(p.age) && ['l', 'm', 'd'].includes(p.tone), p.id);
  }
});

test('photos: lineup holds every suspect once, nobody twice', () => {
  for (const similarity of ['distinct', 'close']) {
    for (let i = 0; i < 200; i++) {
      const suspects = 1 + (i % 6);
      const size = suspects + 1 + (i % 6);
      const { suspects: s, lineup, targets } = makePhotoLineup(suspects, size, similarity);
      assert.equal(lineup.length, size);
      assert.equal(targets.size, suspects);
      assert.equal(new Set(lineup.map((p) => p.id)).size, size);
      for (const t of targets) assert.ok(s.includes(lineup[t]));
    }
  }
});

test('photos: look-alike decoys share gender with a suspect', () => {
  for (let i = 0; i < 200; i++) {
    const { suspects, lineup, targets } = makePhotoLineup(1, 6, 'close');
    const decoys = lineup.filter((_, j) => !targets.has(j));
    for (const d of decoys) assert.ok(likeness(suspects[0], d) >= 1, `${suspects[0].id} vs ${d.id}`);
  }
});

test('witness: every format mentions every fact word for word, with clean punctuation', () => {
  for (const format of FORMATS) {
    for (let i = 0; i < 150; i++) {
      const { facts, doc, questions } = makeCase(2 + (i % 10), 4, format);
      assert.equal(doc.format, format);
      const text = doc.lines.map((l) => (Array.isArray(l) ? l.join(' ') : l)).join(' ');
      for (const f of facts) assert.ok(text.toLowerCase().includes(f.value.toLowerCase()), `${format}: "${f.value}" missing from: ${text}`);
      assert.ok(!/\.\./.test(text), `${format}: double stop in: ${text}`);
      for (const q of questions) assert.ok(DETAILS[q.key].ask.includes(q.prompt));
    }
  }
});

test('witness: mixed format varies, and order varies between cases', () => {
  const kinds = new Set();
  const openings = new Set();
  for (let i = 0; i < 200; i++) {
    const c = makeCase(6, 4, 'mixed');
    kinds.add(c.doc.format);
    if (c.doc.format === 'statement') openings.add(c.doc.lines[0]);
  }
  assert.deepEqual([...kinds].sort(), [...FORMATS].sort());
  assert.ok(openings.size > 10, 'statements open in many different ways');
});

test('grid sequences may revisit tiles but never twice in a row', () => {
  let revisits = 0;
  for (let i = 0; i < 300; i++) {
    const seq = makeSequence(12, 9); // longer than the grid is fine now
    assert.equal(seq.length, 12);
    seq.forEach((t, k) => {
      assert.ok(Number.isInteger(t) && t >= 0 && t < 9);
      if (k) assert.notEqual(t, seq[k - 1]);
    });
    if (new Set(seq).size < seq.length) revisits++;
  }
  assert.equal(revisits, 300);
  assert.deepEqual(makeSequence(3, 1), [0, 0, 0]); // a 1-tile grid cannot avoid it
});

test('grid answer labels list every place a tile appears', () => {
  const labels = orderLabels([4, 1, 4, 7, 1]);
  assert.equal(labels.get(4), '1 · 3');
  assert.equal(labels.get(1), '2 · 5');
  assert.equal(labels.get(7), '4');
  assert.equal(labels.size, 3);
});


// ---- Plates ----
import { makePlate, nearPlate, makeCars, makeQuestions, describeCar, PLATE_STYLES } from '../js/games/plates.js';

test('plates follow their style; near misses keep the shape and differ', () => {
  const shapes = { classic: /^[1-9][A-Z]{3} \d{3}$/, euro: /^[A-Z]{2}-\d{3}-[A-Z]{2}$/, short: /^[A-Z]{3} \d{3}$/ };
  for (const style of Object.keys(PLATE_STYLES)) {
    for (let i = 0; i < 200; i++) {
      const p = makePlate(style);
      assert.match(p, shapes[style]);
      assert.doesNotMatch(p, /[IO]/);
      const n = nearPlate(p, style);
      assert.match(n, shapes[style]);
      assert.notEqual(n, p);
      const changed = [...p].filter((ch, k) => ch !== n[k]).length;
      assert.ok(changed >= 1 && changed <= 2, `${p} → ${n}`);
    }
  }
});

test('a stakeout has distinct colours and plates; every question has one right answer', () => {
  for (let i = 0; i < 300; i++) {
    const count = 1 + (i % 8);
    const cars = makeCars(count, 'euro');
    assert.equal(cars.length, count);
    assert.equal(new Set(cars.map((c) => c.colour.name)).size, count);
    assert.equal(new Set(cars.map((c) => c.plate)).size, count);
    const qs = makeQuestions(cars, 5, 4, 'euro');
    assert.equal(qs.length, 5);
    for (const q of qs) {
      assert.equal(q.options.length, 4, JSON.stringify(q));
      assert.equal(new Set(q.options).size, 4);
      assert.equal(q.options.filter((o) => o === q.answer).length, 1);
      if (q.kind === 'whichCar') {
        assert.ok(cars.some((c) => describeCar(c) === q.answer && q.prompt.includes(c.plate)));
      } else {
        assert.ok(cars.some((c) => c.plate === q.answer));
      }
    }
    if (count > 1) assert.equal(new Set(qs.slice(0, 3).map((q) => q.kind)).size, 3, 'the first three questions differ in kind');
  }
});

// ---- Your record ----
import { standing, ordinal, trendLine } from '../js/lib/history.js';

test('standing compares a run with your earlier runs of the same file', () => {
  const s = (gameId, score, at) => ({ gameId, score, at });
  const first = standing([s('other', 50, 1)], 'plates', 70);
  assert.deepEqual(first, { runs: 1, rank: 1, best: null, average: null, delta: null, recent: [70] });

  const past = [s('plates', 60, 1), s('plates', 80, 2), s('other', 99, 3), s('plates', 70, 4)];
  const now = standing(past, 'plates', 75);
  assert.equal(now.runs, 4);
  assert.equal(now.rank, 2);
  assert.equal(now.best, 80);
  assert.equal(now.average, 70);
  assert.equal(now.delta, 5);
  assert.deepEqual(now.recent, [60, 80, 70, 75]);

  const many = Array.from({ length: 30 }, (_, i) => s('g', i, i));
  const later = standing(many, 'g', 100);
  assert.equal(later.recent.length, 12);
  assert.equal(later.average, 24.5); // the last ten: 20…29
  assert.equal(later.rank, 1);
});

test('ordinals and trend lines read naturally', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 103].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '103rd']);
  assert.equal(trendLine(null, '%'), null);
  assert.equal(trendLine(12, '%'), '12 % above your average');
  assert.equal(trendLine(-1.5, 'tiles'), '1.5 tiles below your average');
  assert.equal(trendLine(1, 'tiles'), '1 tile above your average');
  assert.equal(trendLine(0.01, 'cards'), 'Right on your average');
});

// ---- Names & Faces ----

import * as party from '../js/games/names.js';

test('names: lists are unique and complete', () => {
  for (const g of ['f', 'm']) {
    const names = party.FIRST_NAMES[g].map(([n]) => n);
    assert.equal(new Set(names).size, names.length, `${g} names unique`);
    assert.ok(names.length >= 16, 'enough names for 8 guests plus decoys');
    for (const [, meaning] of party.FIRST_NAMES[g]) assert.ok(meaning.length > 2);
  }
  const all = [...party.FIRST_NAMES.f, ...party.FIRST_NAMES.m].map(([n]) => n);
  assert.equal(new Set(all).size, all.length, 'no name in both lists');
  assert.equal(new Set(party.SURNAMES.map(([n]) => n)).size, party.SURNAMES.length);
  assert.equal(new Set(party.JOBS).size, party.JOBS.length);
  assert.equal(party.withArticle('Architect'), 'an architect');
  assert.equal(party.withArticle('Vet'), 'a vet');
});

test('names: a party has distinct faces, names, jobs and details; strangers are look-alikes', () => {
  for (let i = 0; i < 200; i++) {
    const count = 2 + (i % 7);
    const p = party.makeParty(count, i % 4);
    assert.equal(p.guests.length, count);
    for (const key of ['first', 'last', 'job', 'told']) assert.equal(new Set(p.guests.map((g) => g[key])).size, count, key);
    assert.equal(new Set(p.guests.map((g) => g.photo.id)).size, count);
    for (const g of p.guests) {
      const list = party.FIRST_NAMES[g.photo.gender].map(([n]) => n);
      assert.ok(list.includes(g.first), 'name matches the face’s gender');
    }
    assert.equal(p.strangers.length, Math.min(i % 4, count));
    const ids = new Set(p.guests.map((g) => g.photo.id));
    for (const s of p.strangers) {
      assert.ok(!ids.has(s.photo.id), 'a stranger is not a guest');
      assert.equal(s.photo.gender, s.like.photo.gender);
      ids.add(s.photo.id);
    }
    assert.equal(ids.size, count + p.strangers.length, 'strangers are all different');
  }
});

test('names: every question has one right answer among distinct options', () => {
  for (let i = 0; i < 300; i++) {
    const full = i % 2 === 0;
    const choices = 2 + (i % 5);
    const p = party.makeParty(2 + (i % 7), i % 4);
    const qs = party.makeQuestions(p, { questions: 2 + (i % 15), choices, full });
    const guestIds = new Set(p.guests.map((g) => g.photo.id));
    for (const q of qs) {
      assert.equal(new Set(q.options).size, q.options.length, `${q.kind}: options distinct`);
      assert.equal(q.options.filter((o) => o === q.answer).length, 1, `${q.kind}: one right answer`);
      if (q.kind === 'name' || q.kind === 'stranger') {
        assert.equal(q.options.at(-1), party.NOT_MET, 'We haven’t met comes last');
        assert.equal(q.options.length, choices + 1, 'guests and strangers get the same number of names');
      } else {
        assert.ok(q.options.length <= choices);
      }
      if (q.kind === 'stranger') {
        assert.equal(q.answer, party.NOT_MET);
        assert.ok(!guestIds.has(q.photo.id));
        assert.ok(q.options.includes(party.displayName(p.strangers.find((s) => s.photo === q.photo).like, full)), 'the look-alike’s name is offered');
      }
      if (q.kind === 'name') assert.ok(q.options.every((o) => o === party.NOT_MET || o.split(' ').length === (full ? 2 : 1)));
      if (q.kind === 'detail') assert.ok(q.options.every((id) => guestIds.has(id)), 'only guests said anything');
    }
  }
});

test('names: questions cover guests evenly and never give the same link away twice', () => {
  for (let i = 0; i < 200; i++) {
    const p = party.makeParty(4, 1);
    const qs = party.makeQuestions(p, { questions: 8, choices: 4 });
    assert.equal(qs.length, 8);
    assert.equal(qs.filter((q) => q.kind === 'stranger').length, 1);
    const byGuest = new Map();
    for (const q of qs.filter((x) => x.guest)) byGuest.set(q.guest, [...(byGuest.get(q.guest) ?? []), q.cat]);
    assert.equal(byGuest.size, 4, 'every guest is asked about');
    for (const cats of byGuest.values()) assert.equal(new Set(cats).size, cats.length, 'one question per kind of fact per guest');
    assert.ok(qs.some((q) => q.cat === 'names') && qs.some((q) => q.cat === 'jobs'), 'names and jobs both asked');
  }
});

test('names: the review compares names with jobs and notes strangers', () => {
  const t = party.emptyTally();
  t.names = { right: 1, asked: 4 };
  t.jobs = { right: 3, asked: 4 };
  t.strangers = { right: 0, asked: 2 };
  const [gap, strangers] = party.reviewNotes(t);
  assert.match(gap, /^Jobs 75%, names 25%\. That is the usual gap/);
  assert.match(strangers, /twice/);
  assert.equal(party.reviewNotes(party.emptyTally()).length, 0);
});

import { createSmallTalk, FORMULAS } from '../js/games/smalltalk.js';

test('small talk: many different lines, all well formed', () => {
  const says = new Set();
  for (let i = 0; i < 60000; i++) says.add(FORMULAS[i % FORMULAS.length].make().says);
  assert.ok(says.size > 1400, `only ${says.size} different lines`);
  for (const formula of FORMULAS) {
    for (let i = 0; i < 40; i++) {
      const line = formula.make();
      assert.match(line.says, /^[A-Z].*[.!]$/, line.says);
      assert.doesNotMatch(line.says, /\{|undefined/);
      assert.match(line.told, /^[a-z][^.?]*$/, line.told);
      assert.doesNotMatch(line.told, /\{|undefined|\bmy\b|\bI\b/, line.told);
      assert.ok(line.keys.length);
    }
  }
});

test('small talk: an evening never repeats a line or a filler, and spreads topics', () => {
  for (let i = 0; i < 100; i++) {
    const talk = createSmallTalk();
    const lines = [talk.party(8), talk.party(8), talk.party(8)].flat();
    assert.equal(new Set(lines.map((l) => l.told)).size, lines.length, 'no line twice');
    const keys = lines.flatMap((l) => l.keys);
    assert.equal(new Set(keys).size, keys.length, 'no place, pet or hobby twice');
  }
  const first = createSmallTalk().party(8);
  assert.equal(new Set(first.map((l) => l.topic)).size, 8, 'one topic per guest in a party');
});

test('names: an evening never brings back a face, name or job', () => {
  for (let i = 0; i < 60; i++) {
    const evening = party.createEvening();
    const parties = [1, 2, 3].map(() => party.makeParty(6, 2, undefined, evening));
    for (const p of parties) party.makeQuestions(p, { questions: 12, choices: 4 }); // face options draw look-alikes too
    const guests = parties.flatMap((p) => p.guests);
    for (const key of ['first', 'job']) assert.equal(new Set(guests.map((g) => g[key])).size, guests.length, key);
    const faces = parties.flatMap((p) => [...p.guests, ...p.strangers].map((x) => x.photo.id));
    assert.equal(new Set(faces).size, faces.length, 'faces');
    assert.equal(new Set(parties.map((p) => p.event)).size, 3, 'party types');
  }
});

import { LEVELS, presetSettings, currentLevel } from '../js/lib/presets.js';

test('presets: every game has Easy and Hard, with real, valid, distinct settings', () => {
  for (const game of games) {
    assert.ok(game.presets?.easy && game.presets?.hard, `${game.id} has presets`);
    const keys = new Set(game.settings.map((f) => f.key));
    for (const level of ['easy', 'hard']) {
      for (const [key, value] of Object.entries(game.presets[level])) {
        assert.ok(keys.has(key), `${game.id}.${level}.${key} is a setting`);
        const field = game.settings.find((f) => f.key === key);
        assert.equal(coerceField(field, value), value, `${game.id}.${level}.${key} is in range`);
      }
    }
    for (const l of LEVELS) assert.equal(currentLevel(game, presetSettings(game, l.id)), l.id, `${game.id} ${l.id} round-trips`);
    assert.equal(currentLevel(game, defaultSettings(game)), 'standard');
    const custom = { ...defaultSettings(game) };
    const f = game.settings.find((x) => x.type === 'number');
    custom[f.key] = f.default === f.min ? f.default + (f.step ?? 1) : f.min;
    if (!LEVELS.some((l) => presetSettings(game, l.id)[f.key] === custom[f.key])) assert.equal(currentLevel(game, custom), 'custom');
  }
});

import { summary, againstRange } from '../js/lib/history.js';
import { conditionsOf, runLevel } from '../js/lib/presets.js';

test('your average compares like with like', () => {
  const ds = games.find((g) => g.id === 'digit-span');
  const at = (i, score, extra) => ({ gameId: 'digit-span', at: i, score, mode: 'practice', settings: defaultSettings(ds), ...extra });
  const hard = presetSettings(ds, 'hard');
  const runs = [
    at(1, 6), at(2, 7), at(3, 9, { settings: presetSettings(ds, 'easy') }), at(4, 5, { settings: hard }), // old run, no level stored
    at(5, 8, { mode: 'daily', settings: defaultSettings(ds) }), at(6, 4, { level: 'hard', settings: hard }),
  ];
  assert.equal(runLevel(ds, runs[3]), 'hard', 'level read back from stored settings');
  const std = (s) => conditionsOf(ds, s) === 'standard';
  const m = summary(runs, 'digit-span', std);
  assert.deepEqual([m.runs, m.average, m.best, m.last, m.delta], [3, 7, 8, 8, 1.5]);
  const h = summary(runs, 'digit-span', (s) => conditionsOf(ds, s) === 'hard');
  assert.deepEqual([h.runs, h.average, h.last, h.delta], [2, 4.5, 4, -1]);
  assert.equal(summary(runs, 'plates'), null);
  const custom = { ...defaultSettings(ds), msPerDigit: 900 };
  assert.notEqual(conditionsOf(ds, at(7, 5, { settings: custom })), conditionsOf(ds, at(8, 5, { settings: { ...custom, msPerDigit: 950 } })), 'different custom settings never mix');
});

test('typical adult ranges exist only where there is published data', () => {
  const withRef = games.filter((g) => g.reference?.(defaultSettings(g)));
  assert.deepEqual(withRef.map((g) => g.id).sort(), ['digit-span', 'grid-sequence']);
  const ds = games.find((g) => g.id === 'digit-span');
  assert.equal(ds.reference({ ...defaultSettings(ds), backward: true }).high, 5);
  assert.equal(ds.reference({ ...defaultSettings(ds), digitSet: '0-1' }), null, 'no norms for binary digits');
  assert.equal(againstRange(8, { low: 6, high: 7 }), 'above');
  assert.equal(againstRange(6, { low: 6, high: 7 }), 'within');
  assert.equal(againstRange(5, { low: 6, high: 7 }), 'below');
});
