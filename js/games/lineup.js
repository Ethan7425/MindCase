// Lineup: study the suspects, then pick them out of a lineup.
// The photos and the choice of decoys live in lib/photos.js; scoring in lib/marks.js.

import { el, mount, sleep, collectMarks, untilReadyOr } from '../lib/ui.js';
import { createHud, waitForNext, previewFrame } from '../lib/hud.js';
import { sfx } from '../lib/sound.js';
import { makePhotoLineup, PHOTOS } from '../lib/photos.js';
import { scoreMarks, meanScore } from '../lib/marks.js';

const LETTERS = 'ABCDEFGH';

export default {
  id: 'lineup',
  tag: 'LU', // two letters in challenge codes; never change it
  name: 'Lineup',
  category: 'Faces',
  description: 'Study the suspects. Later, pick every one of them out of the lineup.',
  // Plain facts on where the skill shows up outside the game.
  realLife: [
    'Mistaken eyewitness identification played a part in about 69% of the US wrongful convictions later overturned by DNA evidence (Innocence Project).',
    'People are less accurate at recognising faces from groups they have had less contact with: the other-race effect (Meissner & Brigham, 2001).',
    'Face recognition varies widely between people. London’s Metropolitan Police has used “super-recognisers” to identify suspects in CCTV footage.',
  ],
  instructions: [
    'Memorise the faces before the time runs out, or press I’m ready.',
    'The lineup shows everyone in black and white, flipped and closer up: recognise the face, not the photo.',
    'Mark everyone you saw, then press Done. Wrong picks cancel out right ones.',
  ],
  scoreUnit: '%',
  // Easy and Hard, as changes to the defaults (Standard). See lib/presets.js.
  presets: {
    easy: { suspects: 1, lineupSize: 4, studyMs: 7000 },
    hard: { suspects: 3, lineupSize: 8, studyMs: 4000, delayMs: 4000, similarity: 'close' },
  },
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

  // Frozen sample for the rules pages: three of the lineup, one picked.
  preview() {
    return previewFrame(
      'Pick them out',
      'Tap the people you saw.',
      el(
        'div',
        { class: 'lineup-row', style: { '--per-row': 3 } },
        PHOTOS.slice(0, 3).map((photo, i) =>
          el('span', { class: `lineup-card${i === 1 ? ' marked' : ''}` }, el('span', { class: 'photo-frame' }, photoEl(photo, '')), el('span', { class: 'placard' }, String(i + 1)))
        )
      )
    );
  },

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
    const review = [];
    const result = () => ({
      score: meanScore(scores),
      metrics: { rounds: scores.length, hits, falsePositives },
      review,
    });

    for (let round = 1; round <= settings.rounds; round++) {
      const { suspects, lineup, targets } = makePhotoLineup(settings.suspects, size, settings.similarity);
      const who = suspects.length === 1 ? 'the suspect' : `all ${suspects.length} suspects`;
      hud.round(round, settings.rounds, 'Lineup');

      // Study (the player can move on early)
      const studyPhotos = suspects.map((photo, i) => photoEl(photo, `Suspect ${LETTERS[i]}`));
      await loaded(studyPhotos); // the clock starts once the faces are on screen
      if (gone()) return result();
      hud.say('Study', `Memorise ${who}.`);
      mount(
        stage,
        el(
          'div',
          { class: 'mugshots', style: { '--cols': Math.min(suspects.length, 3), '--cols-sm': Math.min(suspects.length, 2) } },
          studyPhotos.map((img, i) => el('figure', { class: 'mugshot' }, img, el('figcaption', {}, `Suspect ${LETTERS[i]}`)))
        )
      );
      sfx('shutter');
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
      const lineupPhotos = lineup.map((photo, i) => photoEl(photo, `Person ${i + 1}`));
      await loaded(lineupPhotos);
      if (gone()) return result();
      const cards = lineupPhotos.map((img, i) =>
        el(
          'button',
          { class: 'lineup-card', type: 'button', disabled: true, 'aria-label': `Person ${i + 1}` },
          el('span', { class: 'photo-frame' }, img),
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
      const missedFaces = [...targets].filter((i) => !marked.has(i)).map((i) => ({ src: lineup[i].src, caption: 'Missed', tone: 'ok' }));
      const wrongFaces = [...marked].filter((i) => !targets.has(i)).map((i) => ({ src: lineup[i].src, caption: 'Wrong pick', tone: 'bad' }));
      if (missedFaces.length || wrongFaces.length) {
        review.push({ kind: 'faces', label: `Lineup ${round}`, faces: [...missedFaces, ...wrongFaces] });
      }

      cards.forEach((card, i) => {
        const verdict =
          marked.has(i) && targets.has(i) ? ['fb-hit', 'Suspect'] : targets.has(i) ? ['fb-miss', 'Missed'] : marked.has(i) ? ['fb-false', 'Wrong'] : null;
        if (!verdict) return;
        card.classList.add(verdict[0]);
        card.append(el('span', { class: 'verdict-tag' }, verdict[1]));
      });
      const wrong = r.falsePositives ? ` · ${r.falsePositives} wrong ${r.falsePositives === 1 ? 'pick' : 'picks'}` : '';
      hud.say(`Picked out ${r.hits} of ${targets.size}`, `Round score ${Math.round(r.score)}%${wrong}.`, r.score === 100 ? 'ok' : r.score === 0 ? 'bad' : null);
      await waitForNext(next, round < settings.rounds ? 'Next lineup' : 'See result');
      if (gone()) return result();
    }
    return result();
  },
};

function photoEl(photo, label) {
  const img = el('img', { class: 'photo', src: photo.src, alt: label, width: 288, height: 288, decoding: 'async', draggable: 'false' });
  // One retry that skips the cache, then give up visibly (and say which file).
  img.addEventListener('error', () => {
    if (!img.dataset.retried) {
      img.dataset.retried = '1';
      img.src = `${photo.src}?retry=${Date.now()}`;
      return;
    }
    img.classList.add('missing');
    img.dispatchEvent(new Event('gaveup'));
    console.warn(`Mindcase: could not load the photo ${photo.src}`);
  });
  return img;
}

// Wait until the images are ready (or gave up, or 4 s passed), so the study
// clock only starts once the faces are on screen.
function loaded(images) {
  const ready = (img) =>
    (img.complete && img.naturalWidth) || img.classList.contains('missing')
      ? null
      : new Promise((done) => {
          img.addEventListener('load', done, { once: true });
          img.addEventListener('gaveup', done, { once: true });
          setTimeout(done, 4000);
        });
  return Promise.all(images.map(ready));
}
