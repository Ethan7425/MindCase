// Lineup: study the suspects, then pick them out of a lineup.
// Face generation lives in lib/faces.js; scoring in lib/marks.js.

import { el, mount, sleep, collectMarks, untilReadyOr } from '../lib/ui.js';
import { createHud, waitForNext } from '../lib/hud.js';
import { makeLineup, drawFace, LINEUP_SHIRT } from '../lib/faces.js';
import { scoreMarks, meanScore } from '../lib/marks.js';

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

    const hud = createHud();
    const stage = el('div', { class: 'lineup-stage' });
    const ready = el('button', { class: 'btn btn-ghost', type: 'button', hidden: true }, 'I’m ready');
    const done = el('button', { class: 'btn', type: 'button', hidden: true }, 'Done');
    const next = el('button', { class: 'btn', type: 'button', hidden: true });
    mount(host, el('div', { class: 'game lineup' }, hud.node, stage, el('div', { class: 'game-actions' }, ready, done, next)));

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
      const who = suspects.length === 1 ? 'the suspect' : `all ${suspects.length} suspects`;
      hud.round(round, settings.rounds, 'Lineup');

      // Study (the player can move on early)
      hud.say('Study', `Memorise ${who}. Look at the faces, not the shirts.`);
      mount(
        stage,
        el(
          'div',
          { class: 'mugshots', style: { '--cols': Math.min(suspects.length, 3), '--cols-sm': Math.min(suspects.length, 2) } },
          suspects.map((face, i) =>
            el('figure', { class: 'mugshot' }, drawFace(face, { label: `Suspect ${LETTERS[i]}` }), el('figcaption', {}, `Suspect ${LETTERS[i]}`))
          )
        )
      );
      hud.timer(settings.studyMs);
      await untilReadyOr(ready, settings.studyMs);
      hud.timer(0);
      if (gone()) return result();

      // Pause
      hud.say('Wait', 'Bringing in the lineup.');
      mount(stage, el('p', { class: 'gap-note' }, 'Lineup coming in'));
      await sleep(settings.delayMs);
      if (gone()) return result();

      // Lineup
      const many = suspects.length === 1 ? 'the one person' : `the ${suspects.length} people`;
      hud.say('Pick them out', `Tap ${many} you saw, then press Done.`);
      const cards = lineup.map((face, i) =>
        el(
          'button',
          { class: 'lineup-card', type: 'button', disabled: true, 'aria-label': `Person ${i + 1}` },
          drawFace(face, { shirt: LINEUP_SHIRT, label: `Person ${i + 1}` }),
          el('span', { class: 'placard' }, String(i + 1))
        )
      );
      // Balanced rows: 8 people line up as 4 + 4, not 6 + 2.
      const perRow = Math.ceil(size / Math.ceil(size / 6));
      mount(stage, el('div', { class: 'lineup-row', style: { '--per-row': perRow } }, cards));
      const marked = await collectMarks(cards, done);

      const r = scoreMarks(marked, targets);
      scores.push(r.score);
      hits += r.hits;
      falsePositives += r.falsePositives;

      cards.forEach((card, i) => {
        const verdict =
          marked.has(i) && targets.has(i) ? ['fb-hit', 'Suspect'] : targets.has(i) ? ['fb-miss', 'Missed'] : marked.has(i) ? ['fb-false', 'Wrong'] : null;
        if (!verdict) return;
        card.classList.add(verdict[0]);
        card.append(el('span', { class: 'verdict-tag' }, verdict[1]));
      });
      const wrong = r.falsePositives ? ` · ${r.falsePositives} wrong ${r.falsePositives === 1 ? 'pick' : 'picks'}` : '';
      hud.say(`Picked out ${r.hits} of ${targets.size}`, `Round score ${r.score}%${wrong}.`, r.score === 100 ? 'ok' : r.score === 0 ? 'bad' : null);
      await waitForNext(next, round < settings.rounds ? 'Next lineup' : 'See result');
      if (gone()) return result();
    }
    return result();
  },
};

