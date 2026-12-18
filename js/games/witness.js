// Witness Statement: read an account, then answer questions about its details.
//
// Each "detail" knows how to make a true value, near-miss decoys, several ways
// to say it in each kind of document, and several ways to ask for it. tell()
// arranges the details into a statement, interview, report, message thread
// or dossier, in a varied order with some harmless filler. The generation is
// pure and exported for tests; the DOM code below only displays and collects.

import { el, mount, sleep, pick, randInt, shuffle, untilReadyOr } from '../lib/ui.js';
import { createHud, previewFrame } from '../lib/hud.js';
import { askQuestion } from '../lib/quiz.js';
import { sfx } from '../lib/sound.js';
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

const cap = (v) => v.charAt(0).toUpperCase() + v.slice(1);
const a = withArticle;

/** End a sentence with a full stop unless it already ends in one (times end in “p.m.”). */
export const sentence = (t) => (/[.!?…]$/.test(t) ? t : `${t}.`);

/**
 * Detail definitions. Each has:
 *   make()            -> { value, ...state } the true answer (value is display text)
 *   decoys(truth, n)  -> n distinct wrong answers close to the truth
 *   said, report, text  ways a witness, a police report, or a text message puts it
 *   q, answer         an interviewer's question and the witness's reply
 *   ask               ways the quiz asks for it
 * Every phrasing contains the value word for word.
 */
export const DETAILS = {
  name: {
    make: () => ({ value: `${pick(FIRST)} ${pick(LAST)}` }),
    // Mix shared first names and shared surnames so the guess is not trivial.
    decoys: (t, n) => {
      const [first, last] = t.value.split(' ');
      return distinct(n, () => (random() < 0.5 ? `${first} ${pick(LAST)}` : `${pick(FIRST)} ${last}`), [t.value]);
    },
    said: [(v) => `They gave the name ${v}`, (v) => `Said their name was ${v}`, (v) => `The name they gave me was ${v}`],
    report: [(v) => `The subject identified themselves as ${v}`, (v) => `The subject gave the name ${v}`],
    text: [(v) => `they said their name was ${v}`, (v) => `name’s ${v} apparently`],
    q: ['Did they tell you their name?', 'Did you get a name?'],
    answer: [(v) => `${v}. That’s what they said`, (v) => `Yes, ${v}`],
    ask: ['What name did they give?', 'What was the person’s name?', 'Which name came up?'],
  },
  age: {
    make: () => {
      const n = randInt(22, 68);
      return { value: `${n}`, n };
    },
    decoys: (t, n) => distinct(n, () => `${t.n + pick([-1, 1]) * randInt(2, 9)}`, [t.value]),
    said: [(v) => `I’d have put them at ${v} years old`, (v) => `They looked about ${v}`, (v) => `${v}, maybe, not much older`],
    report: [(v) => `The witness estimated the subject’s age at ${v}`, (v) => `The subject appeared to be around ${v} years of age`],
    text: [(v) => `maybe ${v} years old?`, (v) => `looked like ${v} or so`],
    q: ['How old would you say?', 'Can you guess their age?'],
    answer: [(v) => `${v}, I’d say`, (v) => `Around ${v}`],
    ask: ['How old did they look?', 'What age did the witness give?', 'How old were they, roughly?'],
  },
  height: {
    make: () => {
      const n = randInt(158, 196);
      return { value: `${n} cm`, n };
    },
    decoys: (t, n) => distinct(n, () => `${t.n + pick([-1, 1]) * randInt(3, 12)} cm`, [t.value]),
    said: [(v) => `About ${v} tall, give or take`, (v) => `I’d guess ${v} in height`, (v) => `Tall-ish, ${v} maybe`],
    report: [(v) => `Height estimated at ${v}`, (v) => `The subject is described as approximately ${v} tall`],
    text: [(v) => `about ${v} tall`, (v) => `tall, like ${v}`],
    q: ['How tall were they?', 'What about their height?'],
    answer: [(v) => `About ${v}`, (v) => `${v}, roughly`],
    ask: ['How tall were they?', 'What height was given?'],
  },
  job: {
    make: () => ({ value: pick(JOBS) }),
    decoys: (t, n) => distinct(n, () => pick(JOBS), [t.value]),
    said: [(v) => `They said they worked as ${v}`, (v) => `Told me they were ${v}`, (v) => `Apparently they work as ${v}`],
    report: [(v) => `The subject claimed to be employed as ${v}`, (v) => `The subject described their occupation as ${v}`],
    text: [(v) => `says they’re ${v}`, (v) => `works as ${v} apparently`],
    q: ['Did they mention work?', 'Do you know what they do for a living?'],
    answer: [(v) => `They said they were ${v}`, (v) => `${cap(v)}, I think`],
    ask: ['What did they say they did for a living?', 'What was their job?', 'Which occupation did they claim?'],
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
    said: [(v) => `They had on ${a(v)}`, (v) => `They were wearing ${a(v)}`, (v) => `${cap(a(v))}, that’s what they had on`],
    report: [(v) => `The subject was wearing ${a(v)}`, (v) => `Clothing included ${a(v)}`],
    text: [(v) => `wearing ${a(v)}`, (v) => `${a(v)}, very memorable`],
    q: ['What were they wearing?', 'Anything about their clothes?'],
    answer: [(v) => cap(a(v)), (v) => `They had ${a(v)} on`],
    ask: ['What were they wearing?', 'What did they have on?', 'Which piece of clothing was mentioned?'],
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
    said: [(v) => `I noticed ${v}`, (v) => `They had ${v}`, (v) => `What stuck with me was ${v}`],
    report: [(v) => `Distinguishing features include ${v}`, (v) => `The witness noted ${v}`],
    text: [(v) => `oh and ${v}`, (v) => `they had ${v}!!`],
    q: ['Anything that stood out?', 'Any marks, injuries, anything like that?'],
    answer: [(v) => `Yes, ${v}`, (v) => cap(v)],
    ask: ['What stood out about them?', 'Which detail did the witness notice?', 'What distinguishing mark was mentioned?'],
  },
  vehicle: {
    make: () => {
      const colour = pick(COLOURS);
      const kind = pick(VEHICLES);
      return { value: `${colour} ${kind}`, colour, kind };
    },
    decoys: (t, n) =>
      distinct(n, () => (random() < 0.5 ? `${pick(COLOURS)} ${t.kind}` : `${t.colour} ${pick(VEHICLES)}`), [t.value]),
    said: [(v) => `They drove off in ${a(v)}`, (v) => `They got into ${a(v)} and left`, (v) => `Their car was ${a(v)}`],
    report: [(v) => `The subject left the scene in ${a(v)}`, (v) => `The subject departed in ${a(v)}`],
    text: [(v) => `then drove off in ${a(v)}`, (v) => `got in ${a(v)} and just left`],
    q: ['How did they leave?', 'Did they have a car?'],
    answer: [(v) => `They drove off in ${a(v)}`, (v) => cap(a(v))],
    ask: ['What were they driving?', 'What vehicle did they leave in?'],
  },
  plate: {
    make: () => ({ value: plate() }),
    decoys: (t, n) => distinct(n, () => nearPlate(t.value), [t.value]),
    said: [(v) => `The plate read ${v}`, (v) => `I got the plate: ${v}`, (v) => `The number plate was ${v}`],
    report: [(v) => `Registration recorded as ${v}`, (v) => `The witness recalled the registration ${v}`],
    text: [(v) => `plate was ${v}`, (v) => `i got the plate!! ${v}`],
    q: ['Did you see the plate?', 'Any registration number?'],
    answer: [(v) => `${v}. I wrote it down`, (v) => `It was ${v}`],
    ask: ['What was the licence plate?', 'Which registration did the witness give?'],
  },
  time: {
    make: () => {
      const minutes = randInt(18 * 12, 23 * 12) * 5; // between 6 p.m. and 11:55 p.m.
      return { value: clock(minutes), minutes };
    },
    decoys: (t, n) => distinct(n, () => clock(t.minutes + pick([-1, 1]) * randInt(1, 8) * 5), [t.value]),
    said: [(v) => `I checked my watch: it was ${v}`, (v) => `It was ${v}, near enough`, (v) => `This was at ${v}`],
    report: [(v) => `The incident occurred at approximately ${v}`, (v) => `The witness places the sighting at ${v}`],
    text: [(v) => `this was at ${v}`, (v) => `around ${v}`],
    q: ['What time was this?', 'When did this happen?'],
    answer: [(v) => `${v}, I checked`, (v) => `About ${v}`],
    ask: ['What time did the witness give?', 'When did it happen?', 'What time was it?'],
  },
  place: {
    make: () => ({ value: pick(PLACES) }),
    decoys: (t, n) => distinct(n, () => pick(PLACES), [t.value]),
    said: [(v) => `I first saw them at ${v}`, (v) => `I was near ${v} when I saw them`, (v) => `It happened by ${v}`],
    report: [(v) => `The subject was first observed near ${v}`, (v) => `The witness was at ${v} at the time`],
    text: [(v) => `i was at ${v}`, (v) => `saw this person near ${v}`],
    q: ['Where were you?', 'Where did you see them?'],
    answer: [(v) => `At ${v}`, (v) => `Near ${v}`],
    ask: ['Where did the witness first see them?', 'Where was this?'],
  },
  item: {
    make: () => ({ value: pick(ITEMS) }),
    decoys: (t, n) => distinct(n, () => pick(ITEMS), [t.value]),
    said: [(v) => `They were carrying ${v}`, (v) => `They had ${v} with them`, (v) => `Under one arm they had ${v}`],
    report: [(v) => `The subject was carrying ${v}`, (v) => `The subject had ${v} in their possession`],
    text: [(v) => `carrying ${v} for some reason`, (v) => `had ${v} with them`],
    q: ['Were they carrying anything?', 'Did they have anything with them?'],
    answer: [(v) => cap(v), (v) => `Yes, ${v}`],
    ask: ['What were they carrying?', 'What did they have with them?'],
  },
};

// ---- How a case is told ------------------------------------------------------

export const FORMATS = ['statement', 'interview', 'report', 'messages', 'dossier'];

const WITNESSES = ['a night-shift nurse', 'a bus driver', 'a retired teacher', 'a delivery rider', 'a bartender', 'a dog walker', 'a security guard', 'a taxi driver'];
const SENDERS = ['Sam', 'Robin', 'Alex', 'Kit', 'Jo', 'Max'];

// Colour that is never asked about. Kept free of anything that could be an answer.
const FILLER = {
  said: ['It had been raining most of the evening', 'I remember because I’d just missed my bus', 'Honestly, I didn’t think much of it at the time', 'There was music coming from one of the flats', 'My dog kept pulling at the lead', 'The streetlight there flickers, it always has'],
  report: ['Weather at the time was overcast', 'The witness appeared calm and cooperative', 'Street lighting in the area is poor', 'The witness had a clear line of sight'],
  // Whole exchanges, so a filler never splits a question from its answer.
  interview: [
    [['DET', 'Take your time.'], ['WIT', 'Sorry, it’s been a long night.']],
    [['DET', 'Anything else you can remember?'], ['WIT', 'Let me think a second.']],
    [['WIT', 'I keep going over it in my head.'], ['DET', 'That’s normal. Go on.']],
  ],
  openers: ['you won’t believe what i just saw', 'ok so something weird just happened', 'are you up? need to tell you something'],
  them: ['ok this is so weird', 'anyway', 'i’m not making this up', 'still shaking tbh'],
  me: ['wait what', 'go on', 'seriously??', 'ok and?'],
};

// Where details belong in a story: the scene, the person, the getaway.
const SCENE = ['place', 'time'];
const PERSON = ['name', 'age', 'height', 'clothing', 'mark', 'item', 'job'];
const EXIT = ['vehicle', 'plate'];
const STORY_ORDER = [...SCENE, ...PERSON, ...EXIT];

// Dossier field labels.
const LABELS = {
  place: 'First seen', time: 'Time', name: 'Name given', age: 'Apparent age', height: 'Height',
  clothing: 'Clothing', mark: 'Distinguishing', item: 'Carrying', job: 'Occupation', vehicle: 'Vehicle', plate: 'Plate',
};

/** Telling order: some witnesses start with where and when, others with the person; the car always comes last. */
function tellingOrder(keys) {
  const within = (group) => shuffle(group).filter((k) => keys.includes(k));
  const scene = within(SCENE);
  const person = within(PERSON);
  const exit = EXIT.filter((k) => keys.includes(k));
  return random() < 0.6 ? [...scene, ...person, ...exit] : [...person, ...scene, ...exit];
}

// Put a few filler items between the real ones (never first).
function sprinkle(items, fillers, count) {
  const out = items.slice();
  for (const f of shuffle(fillers).slice(0, count)) out.splice(randInt(1, out.length), 0, f);
  return out;
}

/**
 * Turn facts into a document of the given format:
 *   { format, by, lines }   lines depend on the format:
 *   statement, report: sentences   interview: [speaker, text]   messages: [from, text]   dossier: [label, value]
 */
export function tell(facts, format) {
  const byKey = Object.fromEntries(facts.map((f) => [f.key, f]));
  const order = format === 'dossier' ? STORY_ORDER.filter((k) => k in byKey) : tellingOrder(Object.keys(byKey));
  const fillers = randInt(1, 2);
  const lines = order.map((key) => {
    const d = DETAILS[key];
    const v = byKey[key].value;
    switch (format) {
      case 'report': return sentence(pick(d.report)(v));
      case 'interview': return [['DET', pick(d.q)], ['WIT', sentence(pick(d.answer)(v))]];
      case 'messages': return ['them', pick(d.text)(v)];
      case 'dossier': return [LABELS[key], v];
      default: return sentence(pick(d.said)(v));
    }
  });
  switch (format) {
    case 'report':
      return { format, by: pick(WITNESSES), lines: sprinkle(lines, FILLER.report.map(sentence), fillers) };
    case 'interview':
      return { format, by: pick(WITNESSES), lines: sprinkle(lines, FILLER.interview, fillers).flat() };
    case 'messages': {
      const chat = sprinkle(lines, FILLER.them.map((t) => ['them', t]), fillers);
      // An opener, and a couple of replies from you, keep it reading like a real thread.
      return { format, by: pick(SENDERS), lines: [['them', pick(FILLER.openers)], ...sprinkle(chat, FILLER.me.map((t) => ['me', t]), 2)] };
    }
    case 'dossier':
      return { format, by: null, lines };
    default:
      return { format: 'statement', by: pick(WITNESSES), lines: sprinkle(lines, FILLER.said.map(sentence), fillers) };
  }
}

/**
 * Build one case: `count` random details, told in `format` ('mixed' picks
 * one at random), each with a multiple-choice question of `choices` options.
 */
export function makeCase(count, choices, format = 'statement') {
  const kind = format === 'mixed' ? pick(FORMATS) : FORMATS.includes(format) ? format : 'statement';
  const keys = shuffle(STORY_ORDER).slice(0, Math.min(count, STORY_ORDER.length));
  const facts = STORY_ORDER.filter((k) => keys.includes(k)).map((key) => ({ key, ...DETAILS[key].make() }));
  const doc = tell(facts, kind);
  const questions = shuffle(facts).map((fact) => {
    const decoys = DETAILS[fact.key].decoys(fact, choices - 1);
    return { key: fact.key, prompt: pick(DETAILS[fact.key].ask), answer: fact.value, options: shuffle([fact.value, ...decoys]) };
  });
  return { facts, doc, questions };
}

// ---------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------

export default {
  id: 'witness',
  tag: 'WS', // two letters in challenge codes; never change it
  name: 'Witness Statement',
  category: 'Recall',
  description: 'Read a statement, an interview, a police report or a text thread. Then it’s taken away and the questions start.',
  // Plain facts on where the skill shows up outside the game.
  realLife: [
    'Memory for events is rebuilt each time it is recalled, and wording changes it: asked how fast cars “smashed” rather than “hit”, people gave higher speeds and some later reported broken glass that was never there (Loftus & Palmer, 1974).',
    'Forgetting is steepest in the first hours (Ebbinghaus, 1885). Notes written straight away keep details that notes written the next day lose.',
    'Where it is used: taking a message, a briefing or directions heard once, writing an incident report, giving a statement.',
  ],
  instructions: [
    'Read carefully before the time runs out, or press I’m ready. Not every sentence matters.',
    'Answer each question from memory. Number keys pick an option.',
    'The wrong answers are close: one character off, the other side, ten minutes out.',
  ],
  scoreUnit: '%',
  // Easy and Hard, as changes to the defaults (Standard). See lib/presets.js.
  presets: {
    easy: { details: 4, choices: 3, studyMs: 20000, delayMs: 0 },
    hard: { details: 8, choices: 5, studyMs: 12000, delayMs: 5000 },
  },
  settings: [
    { key: 'rounds', label: 'Accounts to read', type: 'number', default: 3, min: 1, max: 10, step: 1 },
    { key: 'details', label: 'Details per statement', type: 'number', default: 5, min: 2, max: 11, step: 1 },
    { key: 'choices', label: 'Options per question', type: 'number', default: 4, min: 2, max: 6, step: 1 },
    { key: 'studyMs', label: 'Reading time (ms)', type: 'number', default: 15000, min: 2000, max: 60000, step: 500 },
    { key: 'delayMs', label: 'Pause before questions (ms)', type: 'number', default: 1500, min: 0, max: 30000, step: 500 },
    {
      key: 'format',
      label: 'Format',
      type: 'select',
      default: 'mixed',
      options: [
        { value: 'mixed', label: 'Mixed (a different kind each time)' },
        { value: 'statement', label: 'Spoken statement' },
        { value: 'interview', label: 'Interview transcript' },
        { value: 'report', label: 'Police report' },
        { value: 'messages', label: 'Text messages' },
        { value: 'dossier', label: 'Typed dossier' },
      ],
    },
  ],

  // Frozen sample for the rules pages.
  preview() {
    const doc = {
      format: 'statement',
      by: 'a bus driver',
      lines: ['I first saw them at the marina.', 'They had on a navy raincoat.', 'It had been raining most of the evening.', 'The plate read 4KTR 218.'],
    };
    return previewFrame('Read', '4 details to remember.', documentEl(doc, 1));
  },

  async run(settings, host) {
    const hud = createHud();
    const board = el('div', { class: 'witness-board' });
    const ready = el('button', { class: 'btn btn-ghost', type: 'button', hidden: true }, 'I’m ready');
    mount(host, el('div', { class: 'game witness' }, hud.node, board, el('div', { class: 'game-actions' }, ready)));

    const gone = () => !host.isConnected;
    let asked = 0;
    let correct = 0;
    const review = [];
    const done = () => ({
      score: asked ? Math.round((correct / asked) * 100) : 0,
      metrics: { questions: asked, correct },
      review,
    });

    for (let round = 1; round <= settings.rounds; round++) {
      const { facts, doc, questions } = makeCase(settings.details, settings.choices, settings.format);
      const kind = KINDS[doc.format];
      hud.round(round, settings.rounds, 'File');

      // Read (the player can move on early)
      hud.say('Read', `${facts.length} details to remember. The ${kind.noun} will be taken away.`);
      mount(board, documentEl(doc, round));
      sfx('paper');
      hud.timer(settings.studyMs);
      await untilReadyOr(ready, settings.studyMs);
      hud.timer(0);
      if (gone()) return done();

      // Pause
      hud.say('Wait', `The ${kind.noun} has been filed. Questions next.`);
      mount(board, el('p', { class: 'gap-note' }, `${cap(kind.noun)} filed`));
      sfx('paper', { out: true });
      await sleep(settings.delayMs);
      if (gone()) return done();

      // Questions
      for (const [i, q] of questions.entries()) {
        hud.say(`Question ${i + 1} of ${questions.length}`, `Answer from the ${kind.noun}.`);
        const right = await askQuestion(board, q);
        asked++;
        if (right) correct++;
        else review.push({ label: `File ${round}`, prompt: q.prompt, yours: q.chosen, answer: q.answer });
        if (right) hud.say('Correct', '', 'ok');
        else hud.say('Wrong', `It was ${q.answer}.`, 'bad');
        await sleep(right ? FEEDBACK_MS : FEEDBACK_MS * 1.6);
        if (gone()) return done();
      }
    }
    return done();
  },
};

const KINDS = {
  statement: { noun: 'statement', head: 'Witness statement' },
  interview: { noun: 'transcript', head: 'Interview transcript' },
  report: { noun: 'report', head: 'Incident report' },
  messages: { noun: 'thread', head: 'Messages' },
  dossier: { noun: 'dossier', head: 'Person of interest' },
};

// One look per kind of document; all share the paper header.
function documentEl(doc, round) {
  const no = String(round).padStart(2, '0');
  const head = (sub) =>
    el('header', { class: 'paper-head' }, el('span', {}, `${KINDS[doc.format].head} · ${no}`), sub ? el('span', { class: 'paper-sub' }, sub) : null);
  switch (doc.format) {
    case 'interview':
      return el(
        'article',
        { class: 'paper interview' },
        head(`with ${doc.by}`),
        el('dl', {}, doc.lines.map(([who, text]) => [el('dt', {}, who === 'DET' ? 'Det.' : 'Witness'), el('dd', {}, text)]))
      );
    case 'report':
      return el('article', { class: 'paper report' }, head(`Witness: ${doc.by}`), el('p', { class: 'report-text' }, doc.lines.join(' ')));
    case 'messages':
      return el(
        'article',
        { class: 'thread' },
        el('header', { class: 'thread-head' }, el('span', { class: 'avatar', 'aria-hidden': 'true' }, doc.by[0]), doc.by),
        el('ol', {}, doc.lines.map(([from, text]) => el('li', { class: from === 'me' ? 'me' : 'them' }, text)))
      );
    case 'dossier':
      return el(
        'article',
        { class: 'paper dossier' },
        head(null),
        el('dl', {}, doc.lines.map(([label, value]) => [el('dt', {}, label), el('dd', {}, value)]))
      );
    default:
      return el('article', { class: 'paper statement' }, head(`given by ${doc.by}`), el('p', { class: 'statement-text' }, `“${doc.lines.join(' ')}”`));
  }
}
