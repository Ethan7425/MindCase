// Pure-logic tests. Run from the project root:  node --test tests/
// Uses only Node's built-in test runner; no dependencies.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createStaircase } from '../js/lib/staircase.js';
import { resolveSettings, coerceField, defaultSettings } from '../js/lib/settings.js';
import sceneChange, { generateScene, applyChanges, maxObjects, COLOR_COUNT } from '../js/games/sceneChange.js';
import { scoreMarks, meanScore } from '../js/lib/marks.js';
import { hiLoValue, sumValue, countCards, deal, cardsAtLevel, RANKS } from '../js/games/cardCount.js';
import { makeCase, DETAILS } from '../js/games/witness.js';
import { makeLineup, mutateFace, randomFace, faceKey, FEATURES } from '../js/lib/faces.js';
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

test('faces: look-alikes differ in exactly two features', () => {
  for (let i = 0; i < 100; i++) {
    const a = randomFace();
    const b = mutateFace(a, 2);
    const diff = Object.keys(FEATURES).filter((k) => a[k] !== b[k]);
    assert.equal(diff.length, 2);
  }
});

test('faces: lineup contains every suspect once, all faces unique', () => {
  for (const similarity of ['distinct', 'close']) {
    for (let i = 0; i < 100; i++) {
      const suspects = 1 + (i % 6);
      const size = suspects + 1 + (i % 6);
      const { suspects: s, lineup, targets } = makeLineup(suspects, size, similarity);
      assert.equal(lineup.length, size);
      assert.equal(targets.size, suspects);
      assert.equal(new Set(lineup.map(faceKey)).size, size);
      for (const face of s) assert.equal(lineup.filter((f) => faceKey(f) === faceKey(face)).length, 1);
      for (const t of targets) assert.ok(s.some((f) => faceKey(f) === faceKey(lineup[t])));
    }
  }
});

test('witness: spoken sentences never end in a double full stop', () => {
  for (let i = 0; i < 200; i++) {
    for (const fact of makeCase(11, 4).facts) {
      const line = DETAILS[fact.key].say(fact.value);
      assert.ok(!/\.\.$/.test(line) && /[.”]$/.test(line), line);
    }
  }
});
