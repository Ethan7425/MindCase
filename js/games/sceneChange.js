// Scene Change: study a scene, then spot what changed after a blank screen.
//
// The file has two halves:
//   1. Pure helpers (no DOM): scene generation, applying changes, scoring.
//      They are exported so tests can import them directly.
//   2. The game object, which only draws and collects input.

import { el, svg, mount, sleep, pick, range, shuffle, collectMarks } from '../lib/ui.js';
import { createHud, waitForNext, previewFrame } from '../lib/hud.js';
import { sfx } from '../lib/sound.js';
import { scoreMarks, meanScore } from '../lib/marks.js';
import { random } from '../lib/random.js';

export const SHAPES = ['circle', 'square', 'triangle'];
export const COLOR_COUNT = 6; // colours are CSS variables --shape-0 … --shape-5
export const CHANGE_TYPES = ['added', 'removed', 'moved', 'recolored'];

// ---------------------------------------------------------------------------
// 1. Pure logic
// ---------------------------------------------------------------------------

const randomColor = () => Math.floor(random() * COLOR_COUNT);

export const COLOR_NAMES = ['red', 'blue', 'green', 'yellow', 'purple', 'white'];

/** "row 2, column 3" for a cell on an n×n grid. */
export const cellName = (cell, n) => `row ${Math.floor(cell / n) + 1}, column ${(cell % n) + 1}`;

/**
 * One change in words, from the scenes before and after:
 * "A blue square appeared at row 2, column 3." Used by the mistake review.
 */
export function describeChange(change, before, after, n) {
  const at = (scene, cell) => scene.find((o) => o.cell === cell);
  const what = (o) => `${COLOR_NAMES[o.color]} ${o.shape}`;
  const [a, b] = change.cells;
  if (change.type === 'added') return `A ${what(at(after, a))} appeared at ${cellName(a, n)}.`;
  if (change.type === 'removed') return `The ${what(at(before, a))} at ${cellName(a, n)} disappeared.`;
  if (change.type === 'moved') return `The ${what(at(before, a))} moved from ${cellName(a, n)} to ${cellName(b, n)}.`;
  return `The ${what(at(before, a))} at ${cellName(a, n)} turned ${COLOR_NAMES[at(after, a).color]}.`;
}

/** Largest object count that still leaves room for every change. */
export function maxObjects(cellCount, changes) {
  return Math.max(1, cellCount - changes - 1);
}

/** A scene is an array of { cell, shape, color } on distinct cells. */
export function generateScene(cellCount, objectCount) {
  const count = Math.min(objectCount, cellCount);
  return shuffle(range(cellCount))
    .slice(0, count)
    .map((cell) => ({ cell, shape: pick(SHAPES), color: randomColor() }));
}

/**
 * Apply up to `changeCount` random changes of the allowed `types`.
 * No cell is touched by more than one change.
 * Returns { scene, changes: [{ type, cells }], expected: Set<cell> }.
 * The input scene is not modified.
 */
export function applyChanges(scene, cellCount, changeCount, types = CHANGE_TYPES) {
  const allowed = types.length ? types : CHANGE_TYPES;
  const objects = scene.map((o) => ({ ...o }));
  const used = new Set(); // cells already involved in a change
  const changes = [];

  const occupied = () => new Set(objects.map((o) => o.cell));
  const freeEmptyCells = () => {
    const occ = occupied();
    return range(cellCount).filter((c) => !occ.has(c) && !used.has(c));
  };
  // Only objects that were in the original scene and not yet changed.
  const freeObjects = () => objects.filter((o) => !used.has(o.cell));

  for (let i = 0; i < changeCount; i++) {
    // Try the allowed types in random order; skip ones that aren't possible.
    let applied = false;
    for (const type of shuffle(allowed)) {
      const empty = freeEmptyCells();
      const movable = freeObjects();
      if (type === 'added' && empty.length) {
        const cell = pick(empty);
        objects.push({ cell, shape: pick(SHAPES), color: randomColor() });
        used.add(cell);
        changes.push({ type, cells: [cell] });
      } else if (type === 'removed' && movable.length) {
        const obj = pick(movable);
        objects.splice(objects.indexOf(obj), 1);
        used.add(obj.cell);
        changes.push({ type, cells: [obj.cell] });
      } else if (type === 'moved' && movable.length && empty.length) {
        const obj = pick(movable);
        const from = obj.cell;
        const to = pick(empty);
        obj.cell = to;
        used.add(from).add(to);
        changes.push({ type, cells: [from, to] });
      } else if (type === 'recolored' && movable.length) {
        const obj = pick(movable);
        // Always a different colour: shift by 1..COLOR_COUNT-1.
        obj.color = (obj.color + 1 + Math.floor(random() * (COLOR_COUNT - 1))) % COLOR_COUNT;
        used.add(obj.cell);
        changes.push({ type, cells: [obj.cell] });
      } else {
        continue;
      }
      applied = true;
      break;
    }
    if (!applied) break; // no room for any further change
  }

  const expected = new Set(changes.flatMap((c) => c.cells));
  return { scene: objects, changes, expected };
}

// ---------------------------------------------------------------------------
// 2. The game (DOM)
// ---------------------------------------------------------------------------

export default {
  id: 'scene-change',
  tag: 'SC', // two letters in challenge codes; never change it
  name: 'Scene Change',
  category: 'Observation',
  description: 'Study a scene, wait through the blank, then mark every cell that changed.',
  // Plain facts on where the skill shows up outside the game.
  realLife: [
    'Change blindness: large changes go unnoticed when a brief blank interrupts the view (Rensink, O’Regan & Clark, 1997). Without the blank, the change would draw the eye on its own.',
    'Visual working memory keeps about 4 objects from one view to the next (Luck & Vogel, 1997), so sweeping the scene region by region finds more than looking at it as a whole.',
    'Where it is used: comparing two versions of a layout or photo, checking a room or a shelf for what has moved, reviewing security footage.',
  ],
  instructions: [
    'Study the board. It goes dark, then comes back with a few changes.',
    'Objects can appear, vanish, move or change colour. A move changes two cells.',
    'Mark every changed cell and press Done. False alarms cost you.',
  ],
  scoreUnit: '%',
  // Easy and Hard, as changes to the defaults (Standard). See lib/presets.js.
  presets: {
    easy: { gridSize: 4, objects: 5, changes: 1, displayMs: 6000, blankMs: 1000 },
    hard: { gridSize: 6, objects: 14, changes: 3, displayMs: 3000, blankMs: 3000 },
  },
  settings: [
    { key: 'rounds', label: 'Rounds', type: 'number', default: 5, min: 1, max: 20, step: 1 },
    { key: 'gridSize', label: 'Grid size (n×n)', type: 'number', default: 5, min: 3, max: 8, step: 1 },
    { key: 'objects', label: 'Objects', type: 'number', default: 8, min: 1, max: 60, step: 1 },
    { key: 'changes', label: 'Changes per round', type: 'number', default: 2, min: 1, max: 6, step: 1 },
    { key: 'displayMs', label: 'Study time (ms)', type: 'number', default: 4000, min: 500, max: 20000, step: 100 },
    { key: 'blankMs', label: 'Blank time (ms)', type: 'number', default: 2000, min: 0, max: 10000, step: 100 },
    { key: 'allowAdded', label: 'Allow added objects', type: 'toggle', default: true },
    { key: 'allowRemoved', label: 'Allow removed objects', type: 'toggle', default: true },
    { key: 'allowMoved', label: 'Allow moved objects', type: 'toggle', default: true },
    { key: 'allowRecolored', label: 'Allow recoloured objects', type: 'toggle', default: true },
  ],

  // Frozen sample for the rules pages: a scene with one cell marked.
  preview() {
    const scene = [
      { cell: 1, shape: 'circle', color: 0 }, { cell: 4, shape: 'square', color: 1 }, { cell: 7, shape: 'triangle', color: 3 },
      { cell: 11, shape: 'circle', color: 2 }, { cell: 13, shape: 'square', color: 4 }, { cell: 17, shape: 'triangle', color: 5 },
      { cell: 20, shape: 'square', color: 0 }, { cell: 23, shape: 'circle', color: 1 },
    ];
    const cells = range(25).map((i) => el('span', { class: `cell${i === 13 ? ' marked' : ''}` }));
    for (const obj of scene) cells[obj.cell].append(shapeSvg(obj));
    return previewFrame('Spot 2 changes', 'Tap every cell that changed.', el('div', { class: 'grid scene', style: { '--n': 5 } }, cells));
  },

  async run(settings, host) {
    const n = settings.gridSize;
    const cellCount = n * n;
    const objectCount = Math.min(settings.objects, maxObjects(cellCount, settings.changes));
    const types = [
      settings.allowAdded && 'added',
      settings.allowRemoved && 'removed',
      settings.allowMoved && 'moved',
      settings.allowRecolored && 'recolored',
    ].filter(Boolean);

    const hud = createHud();
    const cells = range(cellCount).map((i) =>
      el('button', {
        class: 'cell',
        type: 'button',
        disabled: true,
        'aria-label': `Cell ${Math.floor(i / n) + 1}-${(i % n) + 1}`,
      })
    );
    const grid = el('div', { class: 'grid scene', style: { '--n': n } }, cells);
    const done = el('button', { class: 'btn', type: 'button', hidden: true }, 'Done');
    const next = el('button', { class: 'btn', type: 'button', hidden: true });
    const legend = el(
      'ul',
      { class: 'mark-legend', hidden: true },
      el('li', { class: 'fb-hit' }, 'Found'),
      el('li', { class: 'fb-miss' }, 'Missed'),
      el('li', { class: 'fb-false' }, 'False alarm')
    );
    mount(host, el('div', { class: 'game scene-change' }, hud.node, el('div', { class: 'board' }, grid), legend, el('div', { class: 'game-actions' }, done, next)));

    const gone = () => !host.isConnected;
    const roundScores = [];
    const review = [];
    let totalHits = 0;
    let totalFalse = 0;
    const changeWord = settings.changes === 1 ? 'one change' : `${settings.changes} changes`;

    for (let round = 1; round <= settings.rounds; round++) {
      const before = generateScene(cellCount, objectCount);
      const { scene: after, changes, expected } = applyChanges(before, cellCount, settings.changes, types);
      hud.round(round, settings.rounds);
      legend.hidden = true;

      // Study
      grid.classList.remove('blank');
      drawScene(cells, before);
      hud.say('Study', 'Remember what is where.');
      hud.timer(settings.displayMs);
      await sleep(settings.displayMs);
      if (gone()) break;

      // Blank
      grid.classList.add('blank');
      sfx('shutter');
      drawScene(cells, []);
      hud.say('Wait', `The scene comes back with ${changeWord}.`);
      hud.timer(settings.blankMs);
      await sleep(settings.blankMs);
      hud.timer(0);
      if (gone()) break;

      // Mark changes
      grid.classList.remove('blank');
      drawScene(cells, after);
      hud.say(`Spot ${changeWord}`, 'Tap every cell that changed, then press Done. A move counts as two cells.');
      const marked = await collectMarks(cells, done);

      const r = scoreMarks(marked, expected);
      roundScores.push(r.score);
      totalHits += r.hits;
      totalFalse += r.falsePositives;
      // Review: each change not fully caught, and any false alarms.
      for (const change of changes) {
        const caught = change.cells.filter((c) => marked.has(c)).length;
        if (caught === change.cells.length) continue;
        review.push({
          label: `Round ${round}`,
          prompt: describeChange(change, before, after, n),
          note: change.type === 'moved' && caught ? 'You marked one end of the move; both cells count.' : null,
        });
      }
      if (r.falsePositives) {
        const cells = [...marked].filter((c) => !expected.has(c)).map((c) => cellName(c, n));
        review.push({ label: `Round ${round}`, prompt: `Marked but unchanged: ${cells.join('; ')}.`, note: 'A false alarm cancels out a find.' });
      }

      showFeedback(cells, marked, expected);
      legend.hidden = false;
      const alarms = r.falsePositives ? ` · ${r.falsePositives} false ${r.falsePositives === 1 ? 'alarm' : 'alarms'}` : '';
      hud.say(`Caught ${r.hits} of ${expected.size}`, `Round score ${Math.round(r.score)}%${alarms}.`, r.score === 100 ? 'ok' : r.score === 0 ? 'bad' : null);
      await waitForNext(next, round < settings.rounds ? 'Next round' : 'See result');
      if (gone()) break;
    }

    return {
      score: meanScore(roundScores),
      metrics: { rounds: roundScores.length, hits: totalHits, falsePositives: totalFalse },
      review,
    };
  },
};

function drawScene(cells, scene) {
  cells.forEach((c) => {
    c.className = 'cell';
    c.replaceChildren();
  });
  for (const obj of scene) cells[obj.cell].append(shapeSvg(obj));
}

const SHAPE_PARTS = {
  circle: () => svg('circle', { cx: 50, cy: 50, r: 36 }),
  square: () => svg('rect', { x: 16, y: 16, width: 68, height: 68 }),
  triangle: () => svg('polygon', { points: '50,12 88,84 12,84' }),
};

function shapeSvg({ shape, color }) {
  return svg(
    'svg',
    { viewBox: '0 0 100 100', class: `shape shape-${color}`, 'aria-hidden': 'true' },
    SHAPE_PARTS[shape]()
  );
}

function showFeedback(cells, marked, expected) {
  cells.forEach((c, i) => {
    if (marked.has(i) && expected.has(i)) c.classList.add('fb-hit');
    else if (expected.has(i)) c.classList.add('fb-miss');
    else if (marked.has(i)) c.classList.add('fb-false');
  });
}
