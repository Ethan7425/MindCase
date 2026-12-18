// Small talk for Names & Faces: the one thing each guest tells you.
//
// Lines are built from formulas and lists, so the same evening never hears
// the same line twice and two games rarely do. Each formula gives what the
// guest says, and how a question later reports it ("Who told you they ___?").
//
//   const talk = createSmallTalk();   // one per game (an "evening")
//   talk.party(4)                     // four lines on four different topics
//
// Within an evening: no line, place, animal, pet name, language or hobby is
// used twice, and topics are spread out (the least used come first).
// Pure apart from the shared seeded randomness, so tested in Node.

import { pick, shuffle } from '../lib/ui.js';
import { random } from '../lib/random.js';

export const PLACES = [
  'Lisbon', 'Oslo', 'Marrakesh', 'Buenos Aires', 'Kyoto', 'Reykjavík', 'Naples', 'Montréal', 'Cape Town', 'Hanoi',
  'Tbilisi', 'Valparaíso', 'Dubrovnik', 'Edinburgh', 'Istanbul', 'Seville', 'Kraków', 'Zanzibar', 'Copenhagen', 'Mumbai',
  'Lima', 'Vancouver', 'Tallinn', 'Palermo', 'Hobart', 'Bergen', 'Porto', 'Cartagena', 'Nairobi', 'Singapore',
  'Ljubljana', 'Galway', 'Salzburg', 'Havana', 'Oaxaca', 'Sapporo', 'Tromsø', 'Antwerp', 'Quebec City', 'Marseille',
];

const CHILDHOODS = [
  'on a houseboat', 'next to an airport', 'above a bakery', 'on a sheep farm', 'in a lighthouse', 'in a hotel my parents ran',
  'above a fish shop', 'next to a racetrack', 'on a vineyard', 'in a travelling circus', 'on a tiny island', 'behind a cinema',
];

const ANIMALS = ['tortoise', 'parrot', 'greyhound', 'cat', 'rabbit', 'ferret', 'goat', 'three-legged dog', 'iguana', 'pug', 'goldfish', 'horse'];
const PET_NAMES = [
  'Biscuit', 'Pythagoras', 'Mr Pickles', 'Napoleon', 'Pudding', 'Socrates', 'Waffles', 'Duchess', 'Pepper', 'Captain',
  'Turnip', 'Mozart', 'Noodle', 'Bramble', 'Sergeant', 'Clementine', 'Dumpling', 'Hercules',
];

// [I ___ , they ___]
const HOBBIES = [
  ['play the cello', 'played the cello'],
  ['keep bees on my roof', 'kept bees on their roof'],
  ['restore old motorbikes', 'restored old motorbikes'],
  ['collect old maps', 'collected old maps'],
  ['bake all my own bread', 'baked their own bread'],
  ['swim in the sea every morning', 'swam in the sea every morning'],
  ['build ships in bottles', 'built ships in bottles'],
  ['sing in a choir', 'sang in a choir'],
  ['do stand-up comedy', 'did stand-up comedy'],
  ['grow giant pumpkins', 'grew giant pumpkins'],
  ['make my own cheese', 'made their own cheese'],
  ['repair old clocks', 'repaired old clocks'],
  ['play water polo', 'played water polo'],
  ['ride a unicycle to work', 'rode a unicycle to work'],
  ['play the bagpipes', 'played the bagpipes'],
  ['run a book club', 'ran a book club'],
  ['go climbing three times a week', 'went climbing three times a week'],
  ['paint portraits of strangers', 'painted portraits of strangers'],
];
const HOBBY_LINES = ['In my spare time I {x}.', 'At weekends I {x}.', 'I {x}, mostly badly.', 'Don’t laugh, but I {x}.'];

const LANGUAGES = ['Japanese', 'Portuguese', 'Welsh', 'Icelandic', 'Swahili', 'Korean', 'Finnish', 'Arabic', 'Greek', 'Polish', 'Turkish', 'Mandarin'];
const SKILLS = ['sail', 'dance the tango', 'juggle', 'fly a small plane', 'play the drums', 'surf', 'tap dance', 'blow glass'];

// [I once ___ , they had once ___]
const STORIES = [
  ['ran a marathon dressed as a banana', 'run a marathon dressed as a banana'],
  ['won a pie-eating contest', 'won a pie-eating contest'],
  ['got stuck in a lift for six hours', 'got stuck in a lift for six hours'],
  ['sang on a cruise ship', 'sung on a cruise ship'],
  ['swam with whale sharks', 'swum with whale sharks'],
  ['lost on the first question of a quiz show', 'lost on a quiz show'],
  ['hitchhiked across Iceland', 'hitchhiked across Iceland'],
  ['slept in an ice hotel', 'slept in an ice hotel'],
  ['helped deliver a baby in a taxi', 'helped deliver a baby in a taxi'],
  ['broke a leg skiing', 'broken a leg skiing'],
  ['was a child actor in a soap opera', 'been a child actor'],
  ['climbed Kilimanjaro', 'climbed Kilimanjaro'],
  ['found a ring inside a fish', 'found a ring inside a fish'],
  ['was an extra in a zombie film', 'been an extra in a zombie film'],
];
const STORY_LINES = [
  ['I once {x}.', 'had once {y}'],
  ['Years ago I {x}.', 'had once {y}'],
  ['True story: I {x}.', 'had once {y}'],
];

const ALLERGIES = ['cats', 'peanuts', 'horses', 'strawberries', 'wool', 'cut grass'];
const FEARS = ['heights', 'pigeons', 'clowns', 'deep water', 'lifts', 'moths'];

const HOST_LINKS = [
  'a chess club', 'university', 'a choir', 'a cooking class', 'a climbing gym', 'jury service',
  'a tango class', 'primary school', 'a book club', 'a ferry that broke down', 'a pub quiz team', 'a running club',
];

const VEHICLES = ['bicycle', 'night train', 'ferry', 'vintage motorbike', 'borrowed tractor', 'roller skates', 'canoe'];

const NUMBERS = ['four', 'five', 'six', 'seven', 'eight', 'nine'];
const RELATIVES = [
  ['an identical twin', 'an identical twin'],
  ['three older sisters', 'three older sisters'],
  ['twin daughters', 'twin daughters'],
  ['four brothers', 'four brothers'],
  ['a grandmother who is 101', 'a grandmother who was 101'],
];

const FOODS = ['cheese board', 'oysters', 'chocolate fountain', 'dumplings', 'cake', 'canapés', 'mini burgers'];

const NEWS = [
  ['It’s my birthday tomorrow.', 'had a birthday the next day', 'birthday'],
  ['It’s my birthday on Sunday.', 'had a birthday on Sunday', 'birthday'],
  ['I got engaged last week.', 'had just got engaged', 'engaged'],
  ['I start a new job on Monday.', 'were starting a new job', 'new job'],
  ['I ran my first marathon on Sunday.', 'had just run their first marathon', 'marathon'],
  ['I’ve just become a grandparent.', 'had just become a grandparent', 'grandparent'],
  ['I passed my driving test this morning, at the sixth attempt.', 'had just passed their driving test', 'driving test'],
];

const fill = (text, map) => text.replace(/\{(\w)\}/g, (_, k) => map[k]);

// Each formula: a topic, and make() returning { says, told, keys }.
// keys are the fillers used, so an evening never reuses one.
export const FORMULAS = [
  {
    topic: 'trip',
    make: () => {
      const p = pick(PLACES);
      const [says, told] = pick([
        ['I’ve just got back from {p}.', 'had just got back from {p}'],
        ['I flew in from {p} this morning.', 'had flown in from {p} that morning'],
        ['I’m only here for a week; I live in {p}.', 'lived in {p}'],
      ]);
      return { says: fill(says, { p }), told: fill(told, { p }), keys: [p] };
    },
  },
  {
    topic: 'childhood',
    make: () => {
      const where = random() < 0.35 ? `in ${pick(PLACES)}` : pick(CHILDHOODS);
      const place = where.startsWith('in ') && PLACES.includes(where.slice(3)) ? where.slice(3) : where;
      return random() < 0.5
        ? { says: `I grew up ${where}.`, told: `grew up ${where.replace('my parents', 'their parents')}`, keys: [place] }
        : { says: `I was brought up ${where}.`, told: `were brought up ${where.replace('my parents', 'their parents')}`, keys: [place] };
    },
  },
  {
    topic: 'move',
    make: () => {
      const p = pick(PLACES);
      const when = pick(['next month', 'in the spring', 'after the summer', 'in two weeks']);
      return random() < 0.5
        ? { says: `I’m moving to ${p} ${when}.`, told: `were moving to ${p}`, keys: [p] }
        : { says: `I lived in ${p} for ${pick(NUMBERS)} years.`, told: `had lived in ${p}`, keys: [p] };
    },
  },
  {
    topic: 'pet',
    make: () => {
      const a = pick(ANIMALS);
      const n = pick(PET_NAMES);
      const says = pick([`I have a ${a} called ${n}.`, `My ${a} is called ${n}.`, `I share my flat with a ${a} called ${n}.`]);
      return { says, told: `had a ${a} called ${n}`, keys: [a, n] };
    },
  },
  {
    topic: 'hobby',
    make: () => {
      const [x, y] = pick(HOBBIES);
      return { says: fill(pick(HOBBY_LINES), { x }), told: y, keys: [x] };
    },
  },
  {
    topic: 'learning',
    make: () => {
      if (random() < 0.55) {
        const l = pick(LANGUAGES);
        return { says: pick([`I’m learning ${l}.`, `I’m learning ${l}, slowly.`, `I’ve just started learning ${l}.`]), told: `were learning ${l}`, keys: [l] };
      }
      const s = pick(SKILLS);
      return { says: pick([`I’m learning to ${s}.`, `I’m finally learning to ${s}.`]), told: `were learning to ${s}`, keys: [s] };
    },
  },
  {
    topic: 'story',
    make: () => {
      const [x, y] = pick(STORIES);
      const [says, told] = pick(STORY_LINES);
      return { says: fill(says, { x }), told: fill(told, { y }), keys: [x] };
    },
  },
  {
    topic: 'quirk',
    make: () => {
      if (random() < 0.5) {
        const a = pick(ALLERGIES);
        return { says: pick([`I’m allergic to ${a}.`, `I’m terribly allergic to ${a}.`]), told: `were allergic to ${a}`, keys: [a] };
      }
      const f = pick(FEARS);
      return { says: pick([`I’m scared of ${f}.`, `I’m afraid of ${f}, honestly.`]), told: `were scared of ${f}`, keys: [f] };
    },
  },
  {
    topic: 'host',
    make: () => {
      const h = pick(HOST_LINKS);
      return random() < 0.5
        ? { says: `I know the host from ${h}.`, told: `knew the host from ${h}`, keys: [h] }
        : { says: `I met the host through ${h}.`, told: `met the host through ${h}`, keys: [h] };
    },
  },
  {
    topic: 'arrival',
    make: () => {
      if (random() < 0.6) {
        const v = pick(VEHICLES);
        return { says: v === 'roller skates' ? 'I came here on roller skates.' : `I came here by ${v}.`, told: v === 'roller skates' ? 'came on roller skates' : `came by ${v}`, keys: [v] };
      }
      const p = pick(PLACES);
      return { says: `I drove here from ${p}.`, told: `had driven there from ${p}`, keys: [p] };
    },
  },
  {
    topic: 'family',
    make: () => {
      if (random() < 0.5) {
        const n = pick(NUMBERS);
        return { says: `I’m one of ${n} children.`, told: `were one of ${n} children`, keys: [`${n} children`] };
      }
      const [x, y] = pick(RELATIVES);
      return { says: `I have ${x}.`, told: `had ${y}`, keys: [x] };
    },
  },
  {
    topic: 'food',
    make: () => {
      const f = pick(FOODS);
      return random() < 0.5
        ? { says: `I only came for the ${f}.`, told: `only came for the ${f}`, keys: [f] }
        : { says: `I’ve had far too many of the ${f}.`, told: `had eaten too many of the ${f}`, keys: [f] };
    },
  },
  {
    topic: 'news',
    make: () => {
      const [says, told, key] = pick(NEWS);
      return { says, told, keys: [key] };
    },
  },
];

/** A source of small talk for one evening (see the top of this file). */
export function createSmallTalk() {
  const usedKeys = new Set();
  const usedTold = new Set();
  const topicUse = new Map(FORMULAS.map((f) => [f.topic, 0]));

  function one(skipTopics) {
    // Least-used topics first, ties in random order.
    const order = shuffle(FORMULAS.filter((f) => !skipTopics.has(f.topic))).sort((a, b) => topicUse.get(a.topic) - topicUse.get(b.topic));
    for (const formula of order.length ? order : FORMULAS) {
      for (let tries = 0; tries < 25; tries++) {
        const line = formula.make();
        if (usedTold.has(line.told) || line.keys.some((k) => usedKeys.has(k))) continue;
        usedTold.add(line.told);
        line.keys.forEach((k) => usedKeys.add(k));
        topicUse.set(formula.topic, topicUse.get(formula.topic) + 1);
        return { ...line, topic: formula.topic };
      }
    }
    // Everything nearby is used up (only in very long evenings): allow repeats of fillers.
    const formula = pick(FORMULAS);
    return { ...formula.make(), topic: formula.topic };
  }

  return {
    /** `n` lines for one party, each on a different topic where possible. */
    party(n) {
      const topics = new Set();
      return Array.from({ length: n }, () => {
        const line = one(topics.size < FORMULAS.length ? topics : new Set());
        topics.add(line.topic);
        return line;
      });
    },
  };
}
