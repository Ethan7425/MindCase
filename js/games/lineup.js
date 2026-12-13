// Lineup: study the suspects, then pick them out of a lineup.
// Face generation lives in lib/faces.js; scoring in lib/marks.js.

import { el, sleep, collectMarks } from '../lib/ui.js';
import { makeLineup, drawFace, LINEUP_SHIRT } from '../lib/faces.js';
import { scoreMarks, meanScore } from '../lib/marks.js';

const FEEDBACK_MS = 1800;
const LETTERS = 'ABCDEFGH';

export default {
  id: 'lineup',
  name: 'Lineup',
  category: 'Faces',
  description: 'Study the suspects. Later, pick every one of them out of the lineup.',
  instructions: [
    'Memorise the faces before the time runs out.',
    'In the lineup, everyone wears the same grey shirt. Clothes change; faces don’t.',
    'Mark everyone you saw, then press Done. Wrong picks cancel out right ones.',
  ],
  scoreUnit: '%',
  settings: [
    { key: 'rounds', label: 'Lineups', type: 'number', default: 3, min: 1, max: 10, step: 1 },
    { key: 'suspects', label: 'Suspects to memorise', type: 'number', default: 2, min: 1, max: 6, step: 1 },
    { key: 'lineupSize', label: 'People in the lineup', type: 'number', default: 6, min: 2, max: 12, step: 1 },
    { key: 'studyMs', label: 'Study time (ms)', type: 'number', default: 5000, min: 1000, max: 30000, step: 500 },
    { key: 'delayMs', label: 'Pause before lineup (ms)', type: 'number', default: 1500, min: 0, max: 10000, step: 500 },
    {
      key: 'similarity',
      label: 'Decoys',
      type: 'select',
      default: 'distinct',
      options: [
        { value: 'distinct', label: 'Strangers' },
        { value: 'close', label: 'Look-alikes' },
      ],
    },
  ],

  async run(settings, host) {
    // The lineup must hold every suspect plus at least one decoy.
    const size = Math.max(settings.lineupSize, settings.suspects + 1);

    const status = el('p', { class: 'game-status', 'aria-live': 'polite' });
    const stage = el('div', { class: 'lineup-stage' });
    const done = el('button', { class: 'btn', type: 'button', hidden: true }, 'Done');
    host.replaceChildren(el('div', { class: 'game lineup' }, status, stage, el('div', { class: 'actions' }, done)));

    const gone = () => !host.isConnected;
    const scores = [];
    let hits = 0;
    let falsePositives = 0;
    const result = () => ({
      score: meanScore(scores),
      metrics: { rounds: scores.length, hits, falsePositives },
    });

    for (let round = 1; round <= settings.rounds; round++) {
      const { suspects, lineup, targets } = makeLineup(settings.suspects, size, settings.similarity);

      // Study
      status.textContent = `Lineup ${round} of ${settings.rounds}. Memorise ${suspects.length === 1 ? 'the suspect' : `all ${suspects.length} suspects`}.`;
      stage.replaceChildren(
        el(
          'div',
          { class: 'mugshots' },
          suspects.map((face, i) =>
            el('figure', { class: 'mugshot' }, drawFace(face, { label: `Suspect ${LETTERS[i]}` }), el('figcaption', { class: 'mono' }, `Suspect ${LETTERS[i]}`))
          )
        )
      );
      await sleep(settings.studyMs);
      if (gone()) return result();

      // Pause
      stage.replaceChildren(el('p', { class: 'witness-gap' }, 'Bring them in.'));
      status.textContent = '';
      await sleep(settings.delayMs);
      if (gone()) return result();

      // Lineup
      status.textContent = 'Mark everyone you saw, then press Done.';
      const cards = lineup.map((face, i) =>
        el(
          'button',
          { class: 'lineup-card', type: 'button', disabled: true, 'aria-label': `Person ${i + 1}` },
          drawFace(face, { shirt: LINEUP_SHIRT, label: `Person ${i + 1}` }),
          el('span', { class: 'placard mono' }, String(i + 1))
        )
      );
      // Balanced rows: 8 people line up as 4 + 4, not 6 + 2.
      const perRow = Math.ceil(size / Math.ceil(size / 6));
      stage.replaceChildren(el('div', { class: 'lineup-row', style: { '--per-row': perRow } }, cards));
      const marked = await collectMarks(cards, done);

      const r = scoreMarks(marked, targets);
      scores.push(r.score);
      hits += r.hits;
      falsePositives += r.falsePositives;

      cards.forEach((card, i) => {
        if (marked.has(i) && targets.has(i)) card.classList.add('fb-hit');
        else if (targets.has(i)) card.classList.add('fb-miss');
        else if (marked.has(i)) card.classList.add('fb-false');
      });
      status.textContent =
        `Picked out ${r.hits} of ${targets.size}` + (r.falsePositives ? `, ${r.falsePositives} wrong.` : '.');
      await sleep(FEEDBACK_MS);
      if (gone()) return result();
    }
    return result();
  },
};

