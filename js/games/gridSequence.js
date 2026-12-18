// Grid Sequence: tiles light up in order; tap them back in the same order.

import { el, mount, sleep, range, randInt } from '../lib/ui.js';
import { createHud, previewFrame } from '../lib/hud.js';
import { sfx } from '../lib/sound.js';
import { createStaircase } from '../lib/staircase.js';

const FEEDBACK_MS = 1200;

/**
 * A random sequence of tile indexes. Tiles may come back later in the same
 * sequence, but never twice in a row (that would look like one long flash).
 */
export function makeSequence(length, tileCount) {
  const sequence = [];
  while (sequence.length < length) {
    const prev = sequence.at(-1);
    let next = randInt(0, tileCount - 1);
    if (tileCount > 1) while (next === prev) next = randInt(0, tileCount - 1);
    sequence.push(next);
  }
  return sequence;
}

/** Labels for the answer board: each tile's positions in the sequence, e.g. "2 · 5". */
export function orderLabels(sequence) {
  const labels = new Map();
  sequence.forEach((idx, pos) => labels.set(idx, [...(labels.get(idx) ?? []), pos + 1]));
  return new Map([...labels].map(([idx, list]) => [idx, list.join(' · ')]));
}

export default {
  id: 'grid-sequence',
  tag: 'GS', // two letters in challenge codes; never change it
  name: 'Grid Sequence',
  category: 'Memory',
  description: 'Tiles light up one by one. Tap them back in the same order.',
  // Plain facts on where the skill shows up outside the game.
  realLife: [
    'This is a version of the Corsi block-tapping test (Corsi, 1972), the spatial counterpart of digit span. Typical adult spans are 5 to 6 positions.',
    'Spatial and verbal memory are partly separate systems: people can hold a sequence of places while also holding words (Baddeley & Hitch, 1974).',
    'Where it is used: retracing a route through a building, an unlock pattern, positions on a board, the order of steps in an assembly.',
  ],
  instructions: [
    'Watch the tiles light up, then tap them in the same order.',
    'A tile can come back later in the sequence: tap it again when its turn comes.',
    'Your taps leave no mark, so keep your place in your head. Each correct sequence is one tile longer.',
  ],
  scoreUnit: 'tiles',
  topScore: 12, // fills the share bar; most people land around 6
  // Easy and Hard, as changes to the defaults (Standard). See lib/presets.js.
  presets: {
    easy: { gridSize: 3, flashMs: 800, gapMs: 400, showTaps: true, maxFailures: 3 },
    hard: { gridSize: 5, flashMs: 450, gapMs: 200 },
  },
  // The closest published test is the Corsi block-tapping test: a rough guide.
  reference() {
    return {
      low: 5,
      high: 6,
      text: 'On the Corsi block test, the closest published task, most adults reach 5 to 6.',
      source: 'Corsi block-tapping norms (e.g. Kessels et al., 2000). Corsi uses 9 scattered blocks and never repeats one, so compare loosely.',
    };
  },
  settings: [
    { key: 'gridSize', label: 'Grid size (n×n)', type: 'number', default: 4, min: 3, max: 6, step: 1 },
    { key: 'startLength', label: 'Start length', type: 'number', default: 2, min: 1, max: 20, step: 1 },
    { key: 'maxLength', label: 'Max length', type: 'number', default: 16, min: 2, max: 60, step: 1 },
    { key: 'flashMs', label: 'Flash time (ms)', type: 'number', default: 600, min: 150, max: 2000, step: 50 },
    { key: 'gapMs', label: 'Gap between flashes (ms)', type: 'number', default: 300, min: 0, max: 2000, step: 50 },
    { key: 'maxFailures', label: 'Misses allowed', type: 'number', default: 2, min: 1, max: 10, step: 1 },
    { key: 'showTaps', label: 'Number the tiles I tap (easier)', type: 'toggle', default: false },
  ],

  // Frozen sample for the rules pages: one tile lit mid-sequence.
  preview() {
    const marks = { 6: ['lit', ''] };
    return previewFrame(
      'Watch',
      'Remember the order the tiles light up in.',
      el('div', { class: 'grid tiles', style: { '--n': 4 } }, range(16).map((i) => el('span', { class: `tile ${marks[i]?.[0] ?? ''}` }, marks[i]?.[1] ?? '')))
    );
  },

  async run(settings, host) {
    const n = settings.gridSize;
    const tileCount = n * n;
    const max = settings.maxLength;
    const start = Math.min(settings.startLength, max);
    const stairs = createStaircase({ start, min: start, max, maxFailures: settings.maxFailures });

    const hud = createHud();
    const tiles = range(tileCount).map((i) =>
      el('button', {
        class: 'tile',
        type: 'button',
        disabled: true,
        'aria-label': `Tile ${Math.floor(i / n) + 1}-${(i % n) + 1}`,
      })
    );
    const grid = el('div', { class: 'grid tiles', style: { '--n': n } }, tiles);
    mount(host, el('div', { class: 'game grid-sequence' }, hud.node, el('div', { class: 'board' }, grid)));

    const gone = () => !host.isConnected;
    const reset = () =>
      tiles.forEach((t) => {
        t.className = 'tile';
        t.textContent = '';
        t.disabled = true;
      });

    const review = [];
    while (!stairs.done) {
      const length = stairs.length;
      const sequence = makeSequence(length, tileCount);

      reset();
      hud.level(`${length} tiles`);
      hud.misses(stairs.misses, settings.maxFailures);
      hud.say('Watch', 'Remember the order the tiles light up in.');
      grid.classList.add('watching');
      await sleep(600);
      for (const idx of sequence) {
        if (gone()) return result(stairs, review);
        tiles[idx].classList.add('lit');
        sfx('tile');
        await sleep(settings.flashMs);
        tiles[idx].classList.remove('lit');
        await sleep(settings.gapMs);
      }
      grid.classList.remove('watching');
      if (gone()) return result(stairs, review);

      hud.say('Your turn', `Tap the ${length} tiles in the same order.`);
      const count = (done) => hud.level(`Tapped ${done} of ${length}`);
      count(0);
      const taps = await collectTaps(tiles, length, { showTaps: settings.showTaps, onTap: count });
      hud.level(`${length} tiles`);

      // Right: the sequence's tiles turn green. Wrong: every tile shows its
      // place(s) in the sequence, and the first wrong tap is red.
      reset();
      const firstWrong = taps.findIndex((idx, pos) => idx !== sequence[pos]);
      const correct = firstWrong === -1;
      if (correct) {
        sequence.forEach((idx) => tiles[idx].classList.add('right'));
      } else {
        for (const [idx, label] of orderLabels(sequence)) {
          tiles[idx].classList.add('answer');
          tiles[idx].classList.toggle('multi', label.length > 2);
          tiles[idx].textContent = label;
        }
        tiles[taps[firstWrong]].classList.add('wrong');
      }
      stairs.record(correct);
      if (!correct) {
        review.push({ kind: 'grid', label: `${length} tiles`, note: `Tap ${firstWrong + 1} went wrong (red). The numbers are the right order.`, n, labels: [...orderLabels(sequence)], wrong: taps[firstWrong] });
      }
      if (correct) hud.say('Correct', stairs.done ? 'That’s the longest run.' : `Next: ${stairs.length} tiles.`, 'ok');
      else hud.say('Missed', `Tap ${firstWrong + 1} went wrong (red). The numbers show the right order.`, 'bad');
      hud.misses(stairs.misses, settings.maxFailures);
      await sleep(correct ? FEEDBACK_MS : FEEDBACK_MS * 2);
      if (gone()) return result(stairs, review);
    }
    return result(stairs, review);
  },
};

function result(stairs, review) {
  return { score: stairs.best, metrics: { trials: stairs.trials, misses: stairs.misses }, review };
}

// Enable the tiles and resolve once `count` taps have been made. A tap only
// flashes, unless showTaps numbers it, and a tile can be tapped again.
function collectTaps(tiles, count, { showTaps = false, onTap = () => {} } = {}) {
  return new Promise((resolve) => {
    const taps = [];
    const handlers = [];
    const finish = () => {
      tiles.forEach((t, i) => {
        t.removeEventListener('click', handlers[i]);
        t.disabled = true;
      });
      resolve(taps);
    };
    tiles.forEach((tile, i) => {
      handlers[i] = () => {
        taps.push(i);
        // A short flash that fades; a quick second tap restarts it.
        clearTimeout(tile.pressTimer);
        tile.classList.add('press');
        tile.pressTimer = setTimeout(() => tile.classList.remove('press'), 170);
        if (showTaps) {
          tile.classList.add('tapped');
          tile.textContent = tile.textContent ? `${tile.textContent} · ${taps.length}` : String(taps.length);
          tile.classList.toggle('multi', tile.textContent.length > 2);
        }
        onTap(taps.length);
        if (taps.length >= count) finish();
      };
      tile.addEventListener('click', handlers[i]);
      tile.disabled = false;
    });
  });
}
