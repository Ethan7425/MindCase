// Plates: a stakeout. Cars drive past one at a time; then you're asked about
// their number plates: which plate the blue van had, which plate went past
// second, which car carried a given plate.
//
// Pure helpers (plates, near-miss plates, a round's cars and questions) come
// first and are exported for tests.

import { el, svg, mount, sleep, pick, shuffle, randInt, range } from '../lib/ui.js';
import { createHud, previewFrame, waitForNext } from '../lib/hud.js';
import { askQuestion } from '../lib/quiz.js';
import { sfx } from '../lib/sound.js';

const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'; // no I or O: they read as 1 and 0
const GAP_MS = 450; // empty street between two cars

// L = letter, 9 = digit, 1 = digit but not zero, anything else is literal.
export const PLATE_STYLES = {
  classic: { label: 'Classic (7ABC 123)', pattern: '1LLL 999' },
  euro: { label: 'European (AB-123-CD)', pattern: 'LL-999-LL' },
  short: { label: 'Short (ABC 123)', pattern: 'LLL 999' },
};

export const COLOURS = [
  { name: 'red', hex: '#a8322a' },
  { name: 'blue', hex: '#2e5a96' },
  { name: 'green', hex: '#3d6b47' },
  { name: 'white', hex: '#e8e4da' },
  { name: 'black', hex: '#202022' },
  { name: 'silver', hex: '#a3a9b0' },
  { name: 'yellow', hex: '#d4ab36' },
  { name: 'orange', hex: '#c4652b' },
];
export const BODIES = ['sedan', 'hatchback', 'van', 'pickup', 'estate', 'coupe'];

// ---------------------------------------------------------------------------
// Pure logic
// ---------------------------------------------------------------------------

const charFor = (kind) =>
  kind === 'L' ? LETTERS[randInt(0, LETTERS.length - 1)] : kind === '1' ? String(randInt(1, 9)) : kind === '9' ? String(randInt(0, 9)) : kind;

/** A random plate in the given style. */
export function makePlate(style = 'classic') {
  return [...(PLATE_STYLES[style] ?? PLATE_STYLES.classic).pattern].map(charFor).join('');
}

/** The same plate with one or two characters changed (letters stay letters, digits digits). */
export function nearPlate(plate, style = 'classic') {
  const pattern = (PLATE_STYLES[style] ?? PLATE_STYLES.classic).pattern;
  const slots = range(pattern.length).filter((i) => 'L91'.includes(pattern[i]));
  for (let tries = 0; tries < 20; tries++) {
    const chars = [...plate];
    for (const i of shuffle(slots).slice(0, randInt(1, 2))) chars[i] = charFor(pattern[i]);
    const out = chars.join('');
    if (out !== plate) return out;
  }
  return makePlate(style);
}

/** n distinct values from make(), none in `exclude`. */
function distinct(n, make, exclude = []) {
  const seen = new Set(exclude);
  const out = [];
  for (let tries = 0; out.length < n && tries < 400; tries++) {
    const v = make();
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

/** `count` cars, each a different colour, with distinct plates. */
export function makeCars(count, style = 'classic') {
  const colours = shuffle(COLOURS).slice(0, Math.min(count, COLOURS.length));
  const plates = distinct(colours.length, () => makePlate(style));
  return colours.map((colour, i) => ({ colour, body: pick(BODIES), plate: plates[i] }));
}

export const describeCar = (car) => `${car.colour.name} ${car.body}`;

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const nth = (i, count) => (i === count - 1 && count > 2 ? 'last' : ORDINALS[i]);

/**
 * Questions about a round, each { kind, prompt, answer, options }.
 *   plateOf  "What plate was on the blue van?"        options: plates
 *   order    "Which plate went past second?"           options: plates
 *   whichCar "Which car had the plate 4KTR 218?"       options: car descriptions
 * Wrong plates are the other cars' plates and near misses of the right one;
 * wrong cars are the other cars, then made-up ones.
 */
export function makeQuestions(cars, count, choices = 4, style = 'classic') {
  const kinds = cars.length > 1 ? ['plateOf', 'order', 'whichCar'] : ['plateOf'];
  const order = shuffle(kinds); // the first questions use different kinds
  const targets = [];
  // Every car is asked about once before any is asked about again.
  while (targets.length < count) targets.push(...shuffle(range(cars.length)));
  return targets.slice(0, count).map((index, n) => {
    const car = cars[index];
    const kind = n < order.length ? order[n] : pick(kinds);
    if (kind === 'whichCar') {
      const others = shuffle(cars.filter((c) => c !== car).map(describeCar));
      const madeUp = distinct(choices, () => `${pick(COLOURS).name} ${pick(BODIES)}`, [describeCar(car), ...others]);
      const wrong = [...others, ...madeUp].slice(0, choices - 1);
      return {
        kind,
        prompt: pick([`Which car had the plate ${car.plate}?`, `${car.plate}: which car was that?`]),
        answer: describeCar(car),
        options: shuffle([describeCar(car), ...wrong]),
      };
    }
    const prompt =
      kind === 'order'
        ? pick([`Which plate went past ${nth(index, cars.length)}?`, `The ${nth(index, cars.length)} car: what was its plate?`])
        : pick([`What plate was on the ${describeCar(car)}?`, `The ${describeCar(car)}: which plate?`]);
    // One look-alike of the truth, then the other cars' plates, then more look-alikes.
    const near = distinct(choices, () => nearPlate(car.plate, style), cars.map((c) => c.plate));
    const others = shuffle(cars.filter((c) => c !== car).map((c) => c.plate));
    const wrong = [near[0], ...others, ...near.slice(1)].filter(Boolean).slice(0, choices - 1);
    return { kind, prompt, answer: car.plate, options: shuffle([car.plate, ...wrong]) };
  });
}

// ---------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------

export default {
  id: 'plates',
  tag: 'PL', // two letters in challenge codes; never change it
  name: 'Plates',
  category: 'Observation',
  description: 'A stakeout. Cars drive past one by one: read their plates, then answer for each car.',
  // Plain facts on where the skill shows up outside the game.
  realLife: [
    'Witnesses to hit-and-runs often recall only part of a plate. Police can search a partial plate combined with the colour and type of car.',
    'A plate is easier to hold as two chunks (7KTR · 218) than as seven separate characters. Saying it under your breath in the same rhythm helps it stick.',
    'Plate formats avoid look-alike characters: UK plates do not use I or Q among the random letters, and this game leaves out I and O for the same reason.',
  ],
  instructions: [
    'Watch the street. Each car slows down in front of you, then drives on.',
    'Read the plate, and tie it to the car: its colour, its shape, and when it passed.',
    'Answer the questions. A wrong plate is often only one character off.',
  ],
  scoreUnit: '%',
  // Easy and Hard, as changes to the defaults (Standard). See lib/presets.js.
  presets: {
    easy: { cars: 3, passMs: 3600, choices: 3 },
    hard: { cars: 6, passMs: 2000, questions: 5, choices: 5, style: 'euro' },
  },
  settings: [
    { key: 'rounds', label: 'Stakeouts', type: 'number', default: 3, min: 1, max: 10, step: 1 },
    { key: 'cars', label: 'Cars per stakeout', type: 'number', default: 4, min: 1, max: 8, step: 1 },
    { key: 'passMs', label: 'Time each car is in view (ms)', type: 'number', default: 2800, min: 1000, max: 8000, step: 100 },
    { key: 'questions', label: 'Questions per stakeout', type: 'number', default: 3, min: 1, max: 8, step: 1 },
    { key: 'choices', label: 'Answers to choose from', type: 'number', default: 4, min: 2, max: 6, step: 1 },
    {
      key: 'style',
      label: 'Plate style',
      type: 'select',
      default: 'classic',
      options: Object.entries(PLATE_STYLES).map(([value, s]) => ({ value, label: s.label })),
    },
  ],

  // Frozen sample for the rules pages: a car in front of the window.
  preview() {
    const car = { colour: COLOURS[1], body: 'sedan', plate: '7KTR 218' };
    return previewFrame('Watch', 'Read the plate of every car.', el('div', { class: 'street' }, el('div', { class: 'car-slot still' }, carEl(car, 'classic'))));
  },

  async run(settings, host) {
    const style = PLATE_STYLES[settings.style] ? settings.style : 'classic';
    const hud = createHud();
    const board = el('div', { class: 'board plates-board' });
    const next = el('button', { class: 'btn', type: 'button', hidden: true });
    mount(host, el('div', { class: 'game plates' }, hud.node, board, el('div', { class: 'game-actions' }, next)));

    const gone = () => !host.isConnected;
    let asked = 0;
    let correct = 0;
    const review = [];
    const done = () => ({ score: asked ? Math.round((correct / asked) * 100) : 0, metrics: { questions: asked, correct }, review });

    for (let round = 1; round <= settings.rounds; round++) {
      const cars = makeCars(settings.cars, style);
      const questions = makeQuestions(cars, settings.questions, settings.choices, style);
      hud.round(round, settings.rounds, 'Stakeout');

      // The street
      const street = el('div', { class: 'street' });
      const tally = el('p', { class: 'deal-progress' });
      mount(board, street, tally);
      hud.say('Watch', `${cars.length} ${cars.length === 1 ? 'car' : 'cars'} coming. Read every plate.`);
      await sleep(900);
      for (const [i, car] of cars.entries()) {
        if (gone()) return done();
        tally.textContent = `Car ${i + 1} of ${cars.length}`;
        await driveBy(street, carEl(car, style), settings.passMs);
        await sleep(GAP_MS);
      }
      if (gone()) return done();

      // Questions
      for (const [i, q] of questions.entries()) {
        hud.say(`Question ${i + 1} of ${questions.length}`, 'From what you saw on the street.');
        const right = await askQuestion(board, q, (option) => (q.kind === 'whichCar' ? carLabel(option) : plateChip(option, style)));
        asked++;
        if (right) correct++;
        else review.push({ label: `Stakeout ${round}`, prompt: q.prompt, yours: q.chosen, answer: q.answer, mono: q.kind !== 'whichCar' });
        if (right) hud.say('Correct', '', 'ok');
        else hud.say('Wrong', `It was ${q.answer}.`, 'bad');
        if (gone()) return done();
        await waitForNext(next, i < questions.length - 1 ? 'Next question' : round < settings.rounds ? 'Next stakeout' : 'See result');
        if (gone()) return done();
      }
    }
    return done();
  },
};

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

// Side views, driving to the right, in a 280 × 104 box. Each: body outline,
// windows, and the centres of the two wheels.
const SHAPES = {
  sedan: {
    body: 'M4,88 L4,58 Q4,52 12,51 L84,48 L112,28 Q118,24 128,24 L186,24 Q196,24 204,30 L230,48 L262,52 Q276,55 276,66 L276,86 Q276,92 270,92 L10,92 Q4,92 4,88 Z',
    windows: ['M118,46 L130,30 L156,30 L156,46 Z', 'M162,46 L162,30 L188,30 Q194,30 198,34 L212,46 Z'],
    wheels: [102, 228],
  },
  hatchback: {
    body: 'M4,88 L4,40 Q4,30 14,28 L70,22 Q78,20 88,20 L166,20 Q176,20 184,28 L210,48 L250,52 Q266,55 266,66 L266,86 Q266,92 260,92 L10,92 Q4,92 4,88 Z',
    windows: ['M24,44 L26,32 L84,25 L84,44 Z', 'M90,44 L90,25 L148,25 L148,44 Z', 'M154,44 L154,25 L168,25 Q174,25 180,31 L192,44 Z'],
    wheels: [102, 218],
  },
  van: {
    body: 'M4,88 L4,18 Q4,10 12,10 L196,10 Q208,10 214,18 L238,48 L262,54 Q276,57 276,68 L276,86 Q276,92 270,92 L10,92 Q4,92 4,88 Z',
    windows: ['M200,20 L226,48 L200,48 Z', 'M140,22 L190,22 L190,46 L140,46 Z'],
    wheels: [102, 232],
  },
  pickup: {
    body: 'M4,88 L4,50 L130,50 L130,26 Q130,20 138,20 L184,20 Q194,20 200,28 L222,48 L258,52 Q276,55 276,66 L276,86 Q276,92 270,92 L10,92 Q4,92 4,88 Z',
    windows: ['M140,46 L140,28 L184,28 Q190,28 194,32 L208,46 Z'],
    wheels: [102, 230],
  },
  estate: {
    body: 'M4,88 L4,38 Q4,28 16,26 L190,24 Q200,24 208,30 L232,48 L262,52 Q276,55 276,66 L276,86 Q276,92 270,92 L10,92 Q4,92 4,88 Z',
    windows: ['M20,46 L22,34 L100,31 L100,46 Z', 'M106,46 L106,31 L156,30 L156,46 Z', 'M162,46 L162,30 L192,30 Q198,30 202,34 L216,46 Z'],
    wheels: [102, 228],
  },
  coupe: {
    body: 'M4,88 L4,62 Q4,56 14,55 L96,52 L128,32 Q136,28 146,28 L180,28 Q192,28 202,36 L228,52 L262,56 Q276,59 276,70 L276,86 Q276,92 270,92 L10,92 Q4,92 4,88 Z',
    windows: ['M134,50 L148,34 L196,34 Q200,34 204,38 L216,50 Z'],
    wheels: [102, 228],
  },
};

/** A car with its plate on the back, as an SVG. */
function carEl(car, style) {
  const shape = SHAPES[car.body] ?? SHAPES.sedan;
  const front = car.body === 'hatchback' ? 266 : 276;
  const euro = style === 'euro';
  return svg(
    'svg',
    { class: 'car', viewBox: '0 0 280 104', role: 'img', 'aria-label': `A ${describeCar(car)}, plate ${car.plate}` },
    svg('ellipse', { class: 'car-shadow', cx: 142, cy: 100, rx: 136, ry: 5 }),
    svg('path', { class: 'car-body', d: shape.body, fill: car.colour.hex }),
    svg('path', { class: 'car-sheen', d: 'M14,60 L262,60' }),
    shape.windows.map((d) => svg('path', { class: 'car-glass', d })),
    svg('rect', { class: 'car-tail', x: 4, y: 52, width: 5, height: 8, rx: 1 }),
    svg('rect', { class: 'car-head', x: front - 6, y: 60, width: 6, height: 7, rx: 1.5 }),
    shape.wheels.map((cx) =>
      svg(
        'g',
        { class: 'wheel' },
        svg('circle', { class: 'tyre', cx, cy: 88, r: 16 }),
        svg('circle', { class: 'hub', cx, cy: 88, r: 7 }),
        svg('path', { class: 'spoke', d: `M${cx - 6},88 L${cx + 6},88 M${cx},82 L${cx},94` })
      )
    ),
    svg(
      'g',
      { class: `plate${euro ? ' euro' : ''}` },
      svg('rect', { x: 8, y: 62, width: 78, height: 21, rx: 2.5 }),
      euro ? svg('rect', { class: 'plate-band', x: 8, y: 62, width: 8, height: 21, rx: 2.5 }) : null,
      svg('text', { x: euro ? 51 : 47, y: 73.5 }, car.plate)
    )
  );
}

// Drive one car past: in from the left, slowing in front of the window,
// out to the right. With reduced motion it simply appears, then goes.
function driveBy(street, car, ms) {
  const slot = el('div', { class: 'car-slot' }, car);
  street.append(slot);
  sfx('car', { ms });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = street.clientWidth;
  const w = slot.offsetWidth;
  const mid = (W - w) / 2;
  const frames = calm
    ? [{ opacity: 0, transform: `translateX(${mid}px)` }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.9 }, { opacity: 0, transform: `translateX(${mid}px)` }]
    : [
        { transform: `translateX(${-w - 20}px)` },
        { transform: `translateX(${mid - W * 0.07}px)`, offset: 0.3 },
        { transform: `translateX(${mid + W * 0.07}px)`, offset: 0.7 },
        { transform: `translateX(${W + 20}px)` },
      ];
  const anim = slot.animate(frames, { duration: ms, easing: 'linear', fill: 'forwards' });
  return anim.finished.catch(() => {}).then(() => slot.remove());
}

function plateChip(plate, style) {
  return el('span', { class: `plate-chip${style === 'euro' ? ' euro' : ''}` }, plate);
}

function carLabel(text) {
  const [colour] = text.split(' ');
  const hex = COLOURS.find((c) => c.name === colour)?.hex ?? '#888';
  return el('span', { class: 'car-label' }, el('span', { class: 'swatch', style: { '--swatch': hex } }), text[0].toUpperCase() + text.slice(1));
}
