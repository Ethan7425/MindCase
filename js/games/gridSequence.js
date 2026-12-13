// Grid Sequence: tiles light up in order; tap them back in the same order.

import { el, mount, sleep, range, shuffle } from '../lib/ui.js';
import { createHud } from '../lib/hud.js';
import { createStaircase } from '../lib/staircase.js';

const FEEDBACK_MS = 1200;

export default {
  id: 'grid-sequence',
  name: 'Grid Sequence',
  category: 'Memory',
  description: 'Tiles light up one by one. Tap them back in the same order.',
  instructions: [
    'Watch the tiles light up, then tap them in the same order.',
    'The answer is checked as soon as you have tapped enough tiles.',
    'Each correct sequence is one tile longer.',
  ],
  scoreUnit: 'tiles',
  topScore: 12, // fills the share bar; most people land around 6
  settings: [
    { key: 'gridSize', label: 'Grid size (n×n)', type: 'number', default: 4, min: 3, max: 6, step: 1 },
    { key: 'startLength', label: 'Start length', type: 'number', default: 2, min: 1, max: 20, step: 1 },
    { key: 'maxLength', label: 'Max length', type: 'number', default: 16, min: 2, max: 60, step: 1 },
    { key: 'flashMs', label: 'Flash time (ms)', type: 'number', default: 600, min: 150, max: 2000, step: 50 },
    { key: 'gapMs', label: 'Gap between flashes (ms)', type: 'number', default: 300, min: 0, max: 2000, step: 50 },
    { key: 'maxFailures', label: 'Misses allowed', type: 'number', default: 2, min: 1, max: 10, step: 1 },
  ],

  async run(settings, host) {
    const n = settings.gridSize;
    const tileCount = n * n;
    // A sequence uses distinct tiles, so it can never be longer than the grid.
    const max = Math.min(settings.maxLength, tileCount);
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

    while (!stairs.done) {
      const length = stairs.length;
      const sequence = shuffle(range(tileCount)).slice(0, length);

      reset();
      hud.level(`${length} tiles`);
      hud.misses(stairs.misses, settings.maxFailures);
      hud.say('Watch', 'Remember the order the tiles light up in.');
      grid.classList.add('watching');
      await sleep(600);
      for (const idx of sequence) {
        if (gone()) return result(stairs);
        tiles[idx].classList.add('lit');
        await sleep(settings.flashMs);
        tiles[idx].classList.remove('lit');
        await sleep(settings.gapMs);
      }
      grid.classList.remove('watching');
      if (gone()) return result(stairs);

      hud.say('Your turn', `Tap the ${length} tiles in the same order.`);
      const taps = await collectTaps(tiles, length);

      // Colour each tap by whether it was right for its position; on a miss,
      // number the tiles that should have been tapped.
      let correct = true;
      taps.forEach((idx, pos) => {
        const ok = idx === sequence[pos];
        if (!ok) correct = false;
        tiles[idx].classList.remove('tapped');
        tiles[idx].classList.add(ok ? 'right' : 'wrong');
      });
      if (!correct) {
        sequence.forEach((idx, pos) => {
          if (taps[pos] === idx) return;
          tiles[idx].classList.add('answer');
          tiles[idx].textContent = String(pos + 1);
        });
      }
      stairs.record(correct);
      if (correct) hud.say('Correct', stairs.done ? 'That’s the longest run.' : `Next: ${stairs.length} tiles.`, 'ok');
      else hud.say('Missed', 'The outlined tiles show the right order.', 'bad');
      hud.misses(stairs.misses, settings.maxFailures);
      await sleep(correct ? FEEDBACK_MS : FEEDBACK_MS * 2);
      if (gone()) return result(stairs);
    }
    return result(stairs);
  },
};

function result(stairs) {
  return { score: stairs.best, metrics: { trials: stairs.trials, misses: stairs.misses } };
}

// Enable the tiles and resolve once `count` taps have been made.
function collectTaps(tiles, count) {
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
        tile.classList.add('tapped');
        tile.textContent = String(taps.length);
        if (taps.length >= count) finish();
      };
      tile.addEventListener('click', handlers[i]);
      tile.disabled = false;
    });
  });
}
