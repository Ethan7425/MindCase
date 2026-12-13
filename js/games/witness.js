// Witness Statement: read a statement, then answer questions about its details.
//
// Each "detail" knows how to make a true value, near-miss decoys, the sentence
// a witness would say, and the question that asks for it. The generation is
// pure and exported for tests; the DOM code below only displays and collects.

import { el, mount, sleep, pick, randInt, shuffle, untilReadyOr } from '../lib/ui.js';
import { createHud } from '../lib/hud.js';
import { random } from '../lib/random.js';

const FEEDBACK_MS = 1100;

// ---------------------------------------------------------------------------
// Pure logic
// ---------------------------------------------------------------------------

const FIRST = ['Walter', 'Lorelei', 'Owen', 'Rosalind', 'Elliot', 'Marta', 'Gideon', 'Ines', 'Calvin', 'Delia', 'Hugo', 'Nadia', 'Russell', 'Vera', 'Simon', 'Joanna'];
const LAST = ['Mashburn', 'Hale', 'Brennan', 'Okafor', 'Lindqvist', 'Varga', 'Pruitt', 'Castellan', 'Doyle', 'Ferrante', 'Whitlock', 'Abernathy', 'Soto', 'Kramer'];
const JOBS = ['a pharmacist', 'a hotel night porter', 'a vineyard manager', 'a piano tuner', 'a court stenographer', 'a marina mechanic', 'a florist', 'a tax accountant', 'a stage magician', 'a locksmith', 'a dental hygienist', 'a crop-duster pilot'];
const COLOURS = ['grey', 'navy', 'mustard', 'olive', 'burgundy', 'cream', 'black', 'tan', 'teal', 'brown'];
const GARMENTS = ['trench coat', 'windbreaker', 'cardigan', 'leather jacket', 'raincoat', 'hooded sweatshirt', 'linen suit', 'waistcoat'];
const MARKS = ['a scar through the {side} eyebrow', 'a bandage on the {side} hand', 'a limp in the {side} leg', 'a tattooed swallow on the {side} wrist', 'a ring on the {side} thumb', 'a cast on the {side} arm'];
const VEHICLES = ['sedan', 'pickup', 'station wagon', 'hatchback', 'panel van', 'convertible', 'jeep'];
const PLACES = ['the marina', 'a motel off Route 9', 'the bus depot', 'an all-night diner', 'the vineyard gates', 'a gas station on the county road', 'the courthouse steps', 'the hospital car park', 'a laundromat', 'the pier'];
const ITEMS = ['a leather briefcase', 'a yellow umbrella', 'a cardboard box', 'a bunch of white lilies', 'a violin case', 'a sports bag', 'a birdcage', 'a stack of newspapers'];
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'; // no I or O: they read as 1 and 0

/** n distinct values from `make`, none equal to anything in `exclude`. */
function distinct(n, make, exclude = []) {
  const seen = new Set(exclude);
  const out = [];
  for (let tries = 0; out.length < n && tries < 500; tries++) {
    const v = make();
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

const withArticle = (v) => `${/^[aeiou]/i.test(v) ? 'an' : 'a'} ${v}`;
const otherSide = (s) => (s === 'left' ? 'right' : 'left');

function plate() {
  const L = () => LETTERS[randInt(0, LETTERS.length - 1)];
  return `${randInt(1, 9)}${L()}${L()}${L()} ${randInt(100, 999)}`;
}

// Change one or two characters, keeping the format (digit stays digit).
function nearPlate(p) {
  const chars = p.split('');
  const positions = shuffle([0, 1, 2, 3, 5, 6, 7]).slice(0, randInt(1, 2));
  for (const i of positions) {
    chars[i] = /\d/.test(chars[i]) ? String(randInt(i === 0 ? 1 : 0, 9)) : LETTERS[randInt(0, LETTERS.length - 1)];
  }
  return chars.join('');
}

function clock(minutes) {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'a.m.' : 'p.m.'}`;
}

/**
 * Detail definitions. Each has:
 *   make()            -> { value, ...state } the true answer (value is display text)
 *   decoys(truth, n)  -> n distinct wrong answers close to the truth
 *   say(value)        -> the witness's sentence
 *   ask               -> the question
 */
export const DETAILS = {
  name: {
    make: () => ({ value: `${pick(FIRST)} ${pick(LAST)}` }),
    // Mix shared first names and shared surnames so the guess is not trivial.
    decoys: (t, n) => {
      const [first, last] = t.value.split(' ');
      return distinct(n, () => (random() < 0.5 ? `${first} ${pick(LAST)}` : `${pick(FIRST)} ${last}`), [t.value]);
    },
    say: (v) => `They gave the name ${v}.`,
    ask: 'What name did they give?',
  },
  age: {
    make: () => {
      const n = randInt(22, 68);
      return { value: `${n}`, n };
    },
    decoys: (t, n) => distinct(n, () => `${t.n + pick([-1, 1]) * randInt(2, 9)}`, [t.value]),
    say: (v) => `I’d have put them at ${v} years old.`,
    ask: 'How old did the witness think they were?',
  },
  height: {
    make: () => {
      const n = randInt(158, 196);
      return { value: `${n} cm`, n };
    },
    decoys: (t, n) => distinct(n, () => `${t.n + pick([-1, 1]) * randInt(3, 12)} cm`, [t.value]),
    say: (v) => `About ${v} tall, give or take.`,
    ask: 'How tall were they?',
  },
  job: {
    make: () => ({ value: pick(JOBS) }),
    decoys: (t, n) => distinct(n, () => pick(JOBS), [t.value]),
    say: (v) => `They said they worked as ${v}.`,
    ask: 'What did they say they did for a living?',
  },
  clothing: {
    make: () => {
      const colour = pick(COLOURS);
      const garment = pick(GARMENTS);
      return { value: `${colour} ${garment}`, colour, garment };
    },
    // Half the decoys keep the garment, half keep the colour.
    decoys: (t, n) =>
      distinct(n, () => (random() < 0.5 ? `${pick(COLOURS)} ${t.garment}` : `${t.colour} ${pick(GARMENTS)}`), [t.value]),
    say: (v) => `They had on ${withArticle(v)}.`,
    ask: 'What were they wearing?',
  },
  mark: {
    make: () => {
      const template = pick(MARKS);
      const side = pick(['left', 'right']);
      return { value: template.replace('{side}', side), template, side };
    },
    // The mirror image is always offered: it's the classic witness mistake.
    decoys: (t, n) => {
      const mirrored = t.template.replace('{side}', otherSide(t.side));
      const rest = distinct(n - 1, () => pick(MARKS).replace('{side}', pick(['left', 'right'])), [t.value, mirrored]);
      return [mirrored, ...rest].slice(0, n);
    },
    say: (v) => `I noticed ${v}.`,
    ask: 'What did the witness notice about them?',
  },
  vehicle: {
    make: () => {
      const colour = pick(COLOURS);
      const kind = pick(VEHICLES);
      return { value: `${colour} ${kind}`, colour, kind };
    },
    decoys: (t, n) =>
      distinct(n, () => (random() < 0.5 ? `${pick(COLOURS)} ${t.kind}` : `${t.colour} ${pick(VEHICLES)}`), [t.value]),
    say: (v) => `They drove off in ${withArticle(v)}.`,
    ask: 'What were they driving?',
  },
  plate: {
    make: () => ({ value: plate() }),
    decoys: (t, n) => distinct(n, () => nearPlate(t.value), [t.value]),
    say: (v) => `The plate read ${v}.`,
    ask: 'What was the licence plate?',
  },
  time: {
    make: () => {
      const minutes = randInt(18 * 12, 23 * 12) * 5; // between 6 p.m. and 11:55 p.m.
      return { value: clock(minutes), minutes };
    },
    decoys: (t, n) => distinct(n, () => clock(t.minutes + pick([-1, 1]) * randInt(1, 8) * 5), [t.value]),
    say: (v) => `I checked my watch: it was ${v}`, // the time already ends in “p.m.”
    ask: 'What time did the witness give?',
  },
  place: {
    make: () => ({ value: pick(PLACES) }),
    decoys: (t, n) => distinct(n, () => pick(PLACES), [t.value]),
    say: (v) => `I first saw them at ${v}.`,
    ask: 'Where did the witness first see them?',
  },
  item: {
    make: () => ({ value: pick(ITEMS) }),
    decoys: (t, n) => distinct(n, () => pick(ITEMS), [t.value]),
    say: (v) => `They were carrying ${v}.`,
    ask: 'What were they carrying?',
  },
};

// The order a witness naturally tells it in.
const STORY_ORDER = ['place', 'time', 'name', 'age', 'height', 'clothing', 'mark', 'item', 'job', 'vehicle', 'plate'];

// Dossier field labels.
const LABELS = {
  place: 'First seen', time: 'Time', name: 'Name given', age: 'Apparent age', height: 'Height',
  clothing: 'Clothing', mark: 'Distinguishing', item: 'Carrying', job: 'Occupation', vehicle: 'Vehicle', plate: 'Plate',
};

/**
 * Build one case: `count` random details, in story order, each with a
 * multiple-choice question of `choices` options (one correct).
 */
export function makeCase(count, choices) {
  const keys = shuffle(STORY_ORDER).slice(0, Math.min(count, STORY_ORDER.length));
  const ordered = STORY_ORDER.filter((k) => keys.includes(k));
  const facts = ordered.map((key) => ({ key, ...DETAILS[key].make() }));
  const questions = shuffle(facts).map((fact) => {
    const decoys = DETAILS[fact.key].decoys(fact, choices - 1);
    return { key: fact.key, prompt: DETAILS[fact.key].ask, answer: fact.value, options: shuffle([fact.value, ...decoys]) };
  });
  return { facts, questions };
}

// ---------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------

export default {
  id: 'witness',
  name: 'Witness Statement',
  category: 'Recall',
  description: 'Read what the witness saw. Then the statement is taken away and the questions start.',
  instructions: [
    'Read the statement carefully. You get a fixed amount of time.',
    'Answer each question from memory. Number keys pick an option.',
    'The wrong answers are close: one character off, the other side, ten minutes out.',
  ],
  scoreUnit: '%',
  settings: [
    { key: 'rounds', label: 'Statements', type: 'number', default: 3, min: 1, max: 10, step: 1 },
    { key: 'details', label: 'Details per statement', type: 'number', default: 5, min: 2, max: 11, step: 1 },
    { key: 'choices', label: 'Options per question', type: 'number', default: 4, min: 2, max: 6, step: 1 },
    { key: 'studyMs', label: 'Reading time (ms)', type: 'number', default: 15000, min: 2000, max: 60000, step: 500 },
    { key: 'delayMs', label: 'Pause before questions (ms)', type: 'number', default: 1500, min: 0, max: 30000, step: 500 },
    {
      key: 'format',
      label: 'Format',
      type: 'select',
      default: 'statement',
      options: [
        { value: 'statement', label: 'Spoken statement' },
        { value: 'dossier', label: 'Typed dossier' },
      ],
    },
  ],

  async run(settings, host) {
    const hud = createHud();
    const board = el('div', { class: 'witness-board' });
    const ready = el('button', { class: 'btn btn-ghost', type: 'button', hidden: true }, 'I’m ready');
    mount(host, el('div', { class: 'game witness' }, hud.node, board, el('div', { class: 'game-actions' }, ready)));

    const gone = () => !host.isConnected;
    let asked = 0;
    let correct = 0;
    const done = () => ({
      score: asked ? Math.round((correct / asked) * 100) : 0,
      metrics: { questions: asked, correct },
    });

    for (let round = 1; round <= settings.rounds; round++) {
      const { facts, questions } = makeCase(settings.details, settings.choices);
      hud.round(round, settings.rounds, 'Statement');

      // Read (the player can move on early)
      hud.say('Read', `${facts.length} details to remember. The statement will be taken away.`);
      mount(board, settings.format === 'dossier' ? dossier(facts, round) : statement(facts, round));
      hud.timer(settings.studyMs);
      await untilReadyOr(ready, settings.studyMs);
      hud.timer(0);
      if (gone()) return done();

      // Pause
      hud.say('Wait', 'The statement has been filed. Questions next.');
      mount(board, el('p', { class: 'gap-note' }, 'Statement filed'));
      await sleep(settings.delayMs);
      if (gone()) return done();

      // Questions
      for (const [i, q] of questions.entries()) {
        hud.say(`Question ${i + 1} of ${questions.length}`, 'Pick what the witness said.');
        const right = await askQuestion(board, q);
        asked++;
        if (right) correct++;
        if (right) hud.say('Correct', '', 'ok');
        else hud.say('Wrong', `It was ${q.answer}.`, 'bad');
        await sleep(right ? FEEDBACK_MS : FEEDBACK_MS * 1.6);
        if (gone()) return done();
      }
    }
    return done();
  },
};

function statement(facts, round) {
  const text = facts.map((f) => DETAILS[f.key].say(f.value)).join(' ');
  return el(
    'article',
    { class: 'paper statement' },
    el('p', { class: 'paper-head mono' }, `Witness statement · ${String(round).padStart(2, '0')}`),
    el('p', { class: 'statement-text' }, `“${text}”`)
  );
}

function dossier(facts, round) {
  return el(
    'article',
    { class: 'paper dossier' },
    el('p', { class: 'paper-head mono' }, `Person of interest · ${String(round).padStart(2, '0')}`),
    el(
      'dl',
      {},
      facts.map((f) => [el('dt', {}, LABELS[f.key]), el('dd', { class: 'mono' }, f.value)])
    )
  );
}

// Show a question; resolve true/false once an option is chosen.
function askQuestion(board, q) {
  return new Promise((resolve) => {
    const buttons = q.options.map((option, i) =>
      el(
        'button',
        { class: 'option', type: 'button', onclick: () => choose(i) },
        el('span', { class: 'option-key', 'aria-hidden': 'true' }, String(i + 1)),
        el('span', { class: 'option-text' }, option)
      )
    );
    mount(board, el('div', { class: 'question' }, el('h2', {}, q.prompt), el('div', { class: 'options' }, buttons)));
    buttons[0].focus({ preventScroll: true });

    const onKey = (e) => {
      if (!board.isConnected) return document.removeEventListener('keydown', onKey); // player quit
      const i = Number(e.key) - 1;
      if (Number.isInteger(i) && i >= 0 && i < buttons.length) choose(i);
    };
    document.addEventListener('keydown', onKey);

    function choose(i) {
      document.removeEventListener('keydown', onKey);
      const right = q.options[i] === q.answer;
      buttons.forEach((b, j) => {
        b.disabled = true;
        if (q.options[j] === q.answer) b.classList.add('right');
        else if (j === i) b.classList.add('wrong');
      });
      resolve(right);
    }
  });
}
