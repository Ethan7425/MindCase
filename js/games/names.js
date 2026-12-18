// Names & Faces: a party. Guests come over one at a time and introduce
// themselves (a name, a job, one thing about them). Later that evening they
// come back, under different light, along with a few strangers who look like
// them, and you're asked who is who.
//
// The questions are split so the end-of-evening review can set your names
// against your jobs: the same faces, the same delay, so any gap between the
// two is about the kind of information, not the test.
//
// Pure helpers (the name and job lists, a party, its questions, the review)
// come first and are exported for tests. Faces come from lib/photos.js.

import { el, mount, sleep, pick, shuffle, untilReadyOr } from '../lib/ui.js';
import { createHud, previewFrame, waitForNext } from '../lib/hud.js';
import { askQuestion } from '../lib/quiz.js';
import { sfx } from '../lib/sound.js';
import { PHOTOS, likeness } from '../lib/photos.js';
import { createSmallTalk } from './smalltalk.js';

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

// First names with what they mean: a meaning gives a bare name something to
// hang on, which is the whole trick of remembering names.
export const FIRST_NAMES = {
  f: [
    ['Rose', 'the flower'],
    ['Iris', '“rainbow” in Greek'],
    ['Clara', '“bright” in Latin'],
    ['Stella', '“star” in Latin'],
    ['Lucy', 'from the Latin for “light”'],
    ['Irene', '“peace” in Greek'],
    ['Sophia', '“wisdom” in Greek'],
    ['Olivia', 'from the olive tree'],
    ['Margot', 'from Margaret, “pearl”'],
    ['Hazel', 'the hazel tree'],
    ['Ivy', 'the climbing plant'],
    ['Leila', '“night” in Arabic'],
    ['Nadia', 'from the Russian for “hope”'],
    ['Vera', '“faith” in Russian'],
    ['Aurora', '“dawn” in Latin'],
    ['Daphne', '“laurel” in Greek'],
    ['Chloe', '“green shoot” in Greek'],
    ['Ruby', 'the red gem'],
    ['Yasmin', '“jasmine” in Persian'],
    ['Noor', '“light” in Arabic'],
    ['Sakura', '“cherry blossom” in Japanese'],
    ['Priya', '“beloved” in Sanskrit'],
    ['Imani', '“faith” in Swahili'],
    ['Paloma', '“dove” in Spanish'],
    ['Luna', '“moon” in Latin'],
    ['Celeste', '“heavenly” in Latin'],
    ['Renée', '“reborn” in French'],
    ['Talia', '“dew” in Hebrew'],
    ['Ama', '“born on Saturday” in Akan'],
    ['Fiona', '“fair” in Gaelic'],
  ],
  m: [
    ['Leo', '“lion” in Latin'],
    ['Felix', '“lucky” in Latin'],
    ['Victor', '“winner” in Latin'],
    ['Peter', '“rock” in Greek'],
    ['Hugo', '“mind” in Old German'],
    ['Karim', '“generous” in Arabic'],
    ['Amir', '“prince” in Arabic'],
    ['Rafael', '“God heals” in Hebrew'],
    ['Bruno', '“brown” in Old German'],
    ['Rufus', '“red-haired” in Latin'],
    ['Arjun', '“bright” in Sanskrit'],
    ['Ravi', '“sun” in Sanskrit'],
    ['Kofi', '“born on Friday” in Akan'],
    ['Kwame', '“born on Saturday” in Akan'],
    ['Jabari', '“brave” in Swahili'],
    ['Tariq', '“morning star” in Arabic'],
    ['Malik', '“king” in Arabic'],
    ['Philip', '“lover of horses” in Greek'],
    ['Magnus', '“great” in Latin'],
    ['Stefan', '“crown” in Greek'],
    ['Ronan', '“little seal” in Irish'],
    ['Callum', '“dove”, from the Latin Columba'],
    ['Tomas', '“twin” in Aramaic'],
    ['Mateo', '“gift of God” in Hebrew'],
    ['Vincent', '“conquering” in Latin'],
    ['Hector', '“holding fast” in Greek'],
    ['Kieran', '“little dark one” in Irish'],
    ['Ezra', '“help” in Hebrew'],
    ['Adam', '“earth” in Hebrew'],
    ['Nikolai', '“victory of the people” in Greek'],
  ],
};

// Surnames, mostly old trades and places. Many began as jobs: Baker,
// Fletcher. In the game they are only names, which is the point.
export const SURNAMES = [
  ['Baker', 'a baker'],
  ['Fletcher', 'an arrow maker'],
  ['Cooper', 'a barrel maker'],
  ['Thatcher', 'a roofer in straw'],
  ['Mason', 'a stoneworker'],
  ['Fisher', 'a fisherman'],
  ['Shepherd', 'a shepherd'],
  ['Archer', 'a bowman'],
  ['Carter', 'a cart driver'],
  ['Turner', 'a lathe worker'],
  ['Weaver', 'a weaver'],
  ['Chandler', 'a candle maker'],
  ['Sawyer', 'a sawyer of wood'],
  ['Fowler', 'a bird catcher'],
  ['Wright', 'a maker, a builder'],
  ['Schneider', 'German for a tailor'],
  ['Müller', 'German for a miller'],
  ['Ferrari', 'Italian for a smith'],
  ['Herrero', 'Spanish for a smith'],
  ['Kowalski', 'Polish for a smith'],
  ['Boulanger', 'French for a baker'],
  ['Haddad', 'Arabic for a smith'],
  ['Najjar', 'Arabic for a carpenter'],
  ['Zimmermann', 'German for a carpenter'],
  ['Yamamoto', 'Japanese, “base of the mountain”'],
  ['Kobayashi', 'Japanese, “small forest”'],
  ['Ishikawa', 'Japanese, “stone river”'],
  ['Nakamura', 'Japanese, “middle village”'],
  ['Lindqvist', 'Swedish, “linden twig”'],
  ['Bergman', 'Swedish, “mountain man”'],
  ['Rivera', 'Spanish, “riverbank”'],
  ['Novak', 'Czech, “newcomer”'],
];

// Concrete, picturable jobs.
export const JOBS = [
  'Beekeeper', 'Locksmith', 'Dentist', 'Airline pilot', 'Pastry chef', 'Firefighter', 'Architect', 'Violinist',
  'Vet', 'Marine biologist', 'Taxi driver', 'Librarian', 'Surgeon', 'Tattoo artist', 'Florist', 'Judge',
  'Plumber', 'Translator', 'Watchmaker', 'Park ranger', 'Sommelier', 'Journalist', 'Electrician', 'Midwife',
  'Stage magician', 'Chess coach', 'Ferry captain', 'Piano tuner', 'Radio host', 'Geologist', 'Barber',
  'Air traffic controller', 'Bookbinder', 'Mapmaker', 'Forensic accountant', 'Stunt double',
];

// What each guest tells you comes from smalltalk.js: lines built from
// formulas, so an evening never repeats one.

export const EVENTS = [
  'A gallery opening',
  'A wedding reception',
  'A charity auction',
  'A book launch',
  'A retirement party',
  'A rooftop dinner',
  'An embassy reception',
  'A jazz club after hours',
  'A museum gala',
  'A birthday on a riverboat',
];

export const NOT_MET = 'We haven’t met';

const PHOTO_BY_ID = new Map(PHOTOS.map((p) => [p.id, p]));

const GREETINGS = ['Hi.', 'Hello!', 'Good evening.', 'Nice to meet you.', 'Hi there.'];

/** "a dentist", "an architect". */
export const withArticle = (job) => `${/^[aeiou]/i.test(job) ? 'an' : 'a'} ${job.toLowerCase()}`;

// ---------------------------------------------------------------------------
// Pure logic
// ---------------------------------------------------------------------------

export const displayName = (guest, full) => (full ? `${guest.first} ${guest.last}` : guest.first);

/** The most alike unused photo to `target`, from `pool` (a Set it removes it from). */
function lookAlike(target, pool) {
  const list = [...pool];
  const best = Math.max(...list.map((p) => likeness(target, p)));
  const chosen = pick(list.filter((p) => likeness(target, p) === best));
  pool.delete(chosen);
  return chosen;
}

/**
 * One game's worth of memory, so nothing repeats from party to party: faces,
 * first names, surnames, jobs, the kind of party and what guests say.
 * (Meeting "Peter" twice, as two different people, would be a different
 * and much nastier test.) When a long game runs a list dry, the least
 * recently used entries come back rather than the game failing.
 */
export function createEvening() {
  return { faces: new Set(), firsts: new Set(), lasts: new Set(), jobs: new Set(), events: new Set(), talk: createSmallTalk() };
}

/** The list shuffled, entries not yet used this evening first. */
function freshFirst(list, used, key = (x) => x) {
  return [...shuffle(list.filter((x) => !used.has(key(x)))), ...shuffle(list.filter((x) => used.has(key(x))))];
}

/**
 * A party: `count` guests, each a different face, name, job and detail, and
 * `strangers` look-alikes of guests who were never introduced.
 * Returns { event, guests, strangers, unused, evening } (unused: a Set of
 * photos left for look-alikes).
 */
export function makeParty(count, strangerCount = 1, photos = PHOTOS, evening = createEvening()) {
  const pool = freshFirst(photos, evening.faces, (p) => p.id);
  const n = Math.max(1, Math.min(count, FIRST_NAMES.f.length, pool.length - strangerCount - 4));
  const faces = pool.slice(0, n);
  // Look-alikes come from faces not yet seen this evening, if enough remain.
  const fresh = pool.slice(n).filter((p) => !evening.faces.has(p.id));
  const unused = new Set(fresh.length >= 12 + strangerCount ? fresh : pool.slice(n));
  const firsts = { f: freshFirst(FIRST_NAMES.f, evening.firsts, (x) => x[0]), m: freshFirst(FIRST_NAMES.m, evening.firsts, (x) => x[0]) };
  const lasts = freshFirst(SURNAMES, evening.lasts, (x) => x[0]);
  const jobs = freshFirst(JOBS, evening.jobs);
  const lines = evening.talk.party(n);
  const guests = faces.map((photo, i) => {
    const [first, meaning] = firsts[photo.gender].shift();
    const [last, lastMeaning] = lasts[i];
    const { says, told } = lines[i];
    return { photo, first, meaning, last, lastMeaning, job: jobs[i], says, told, greeting: pick(GREETINGS) };
  });
  const strangers = shuffle(guests)
    .slice(0, Math.min(strangerCount, guests.length))
    .map((like) => ({ photo: lookAlike(like.photo, unused), like }));
  const event = freshFirst(EVENTS, evening.events)[0];
  evening.events.add(event);
  for (const g of guests) {
    evening.faces.add(g.photo.id);
    evening.firsts.add(g.first);
    evening.lasts.add(g.last);
    evening.jobs.add(g.job);
  }
  for (const st of strangers) evening.faces.add(st.photo.id);
  return { event, guests, strangers, unused, evening };
}

/** Names that could belong to a face of this gender: guests first, then made-up ones. */
function nameOptions(party, gender, answer, choices, full, trap = null) {
  const sameGender = party.guests.filter((g) => g.photo.gender === gender);
  const guestNames = shuffle(sameGender.map((g) => displayName(g, full)));
  const madeUp = shuffle(FIRST_NAMES[gender].map(([first]) => first))
    .filter((first) => !party.guests.some((g) => g.first === first))
    .map((first) => (full ? `${first} ${pick(SURNAMES)[0]}` : first));
  // With full names, the nastiest wrong answer is a real first name on the
  // wrong surname (or the other way round).
  const crossed = [];
  if (full && sameGender.length > 1) {
    const [a, b] = shuffle(sameGender);
    crossed.push(`${a.first} ${b.last}`, `${b.first} ${a.last}`);
  }
  const wrong = [trap, ...guestNames, ...shuffle(crossed), ...madeUp].filter((name) => name && name !== answer);
  // A stranger's question looks exactly like a guest's: the same number of names.
  const unique = [...new Set(wrong)].slice(0, answer ? choices - 1 : choices);
  return [...shuffle(answer ? [answer, ...unique] : unique), NOT_MET];
}

/** Photos to choose from for "Which one is X?": the person, maybe a fellow guest, then look-alikes. */
function faceOptions(party, guest, choices) {
  const fellow = shuffle(party.guests.filter((g) => g !== guest && g.photo.gender === guest.photo.gender)).slice(0, 1);
  const out = [guest.photo, ...fellow.map((g) => g.photo)];
  while (out.length < choices && party.unused.size) {
    const face = lookAlike(guest.photo, party.unused);
    party.evening?.faces.add(face.id); // seen now: it must not turn up as a guest later
    out.push(face);
  }
  return shuffle(out).map((p) => p.id);
}

/**
 * The questions for one party, each { kind, cat, prompt, answer, options, photo?, guest? }.
 *   name      a face: "Who's this?"                  -> a name, or "We haven't met"
 *   stranger  the same, but the face never came over -> "We haven't met"
 *   face      "Which one is Margot?"                 -> a face (photo id)
 *   job       a face: "What does this person do?"    -> a job
 *   detail    "Who told you they grew up on a boat?" -> a face (photo id)
 * Every guest is asked about before any guest is asked about twice, names
 * and jobs alternate, and no guest gets two questions that give away the
 * same link (a name question and a face question for one guest, say).
 */
export function makeQuestions(party, { questions = 8, choices = 4, full = false } = {}) {
  const { guests } = party;
  // Two in three guests get "Who's this?", the rest "Which one is X?".
  const nameKind = new Map(guests.map((g) => [g, pick(['name', 'name', 'face'])]));
  // Three passes over the guests; each pass asks every guest one thing, and
  // the kinds rotate, so after three passes each guest has had all three.
  const order = shuffle(guests);
  const kinds = shuffle([(g) => nameKind.get(g), () => 'job', () => 'detail']);
  const plan = [];
  for (let pass = 0; pass < 3; pass++) {
    order.forEach((guest, j) => plan.push({ kind: kinds[(j + pass) % 3](guest), guest }));
  }

  const strangerCount = Math.min(party.strangers.length, Math.max(0, questions - 1));
  const picked = plan.slice(0, Math.max(0, questions - strangerCount));
  const all = [...picked, ...party.strangers.slice(0, strangerCount).map((s) => ({ kind: 'stranger', stranger: s }))];

  return shuffle(all).map(({ kind, guest, stranger }) => {
    if (kind === 'stranger') {
      const { photo, like } = stranger;
      return {
        kind,
        cat: 'strangers',
        photo,
        prompt: 'Who’s this?',
        answer: NOT_MET,
        options: nameOptions(party, photo.gender, null, choices, full, displayName(like, full)),
      };
    }
    const name = displayName(guest, full);
    if (kind === 'name') {
      return { kind, cat: 'names', guest, photo: guest.photo, prompt: 'Who’s this?', answer: name, options: nameOptions(party, guest.photo.gender, name, choices, full) };
    }
    if (kind === 'face') {
      return { kind, cat: 'names', guest, prompt: `Which one is ${name}?`, answer: guest.photo.id, options: faceOptions(party, guest, choices) };
    }
    if (kind === 'job') {
      const others = shuffle(guests.filter((g) => g !== guest).map((g) => g.job));
      const extra = shuffle(JOBS.filter((j) => !guests.some((g) => g.job === j)));
      return {
        kind,
        cat: 'jobs',
        guest,
        photo: guest.photo,
        prompt: 'What does this person do?',
        answer: guest.job,
        options: shuffle([guest.job, ...[...others, ...extra].slice(0, choices - 1)]),
      };
    }
    // detail
    const others = shuffle(guests.filter((g) => g !== guest)).slice(0, choices - 1);
    return {
      kind,
      cat: 'details',
      guest,
      prompt: `Who told you they ${guest.told}?`,
      answer: guest.photo.id,
      options: shuffle([guest, ...others]).map((g) => g.photo.id),
    };
  });
}

export const CATEGORIES = [
  ['names', 'Names'],
  ['jobs', 'Jobs'],
  ['details', 'What they told you'],
  ['strangers', 'Strangers spotted'],
];

/** An empty tally: { names: { right, asked }, ... }. */
export const emptyTally = () => Object.fromEntries(CATEGORIES.map(([key]) => [key, { right: 0, asked: 0 }]));

const pct = ({ right, asked }) => (asked ? Math.round((right / asked) * 100) : null);

/**
 * Plain facts on how the evening went, from the tally. The names-versus-jobs
 * line only appears when both were asked.
 */
export function reviewNotes(tally) {
  const notes = [];
  const names = pct(tally.names);
  const jobs = pct(tally.jobs);
  if (names !== null && jobs !== null) {
    if (jobs > names) {
      notes.push(
        `Jobs ${jobs}%, names ${names}%. That is the usual gap: in McWeeny and colleagues’ 1987 study, the same word (Baker) was recalled more often as someone’s job than as their surname. A job brings an image and things you already know; a name on its own brings nothing.`
      );
    } else if (jobs === names) {
      notes.push(
        `Names and jobs both ${names}%. In most studies jobs come out ahead (McWeeny et al., 1987): a job brings an image and things you already know, a name on its own does not.`
      );
    } else {
      notes.push(
        `Names ${names}%, jobs ${jobs}%. Most people show the opposite gap (McWeeny et al., 1987): a job brings an image and things you already know, a name on its own does not.`
      );
    }
  }
  const { right, asked } = tally.strangers;
  if (asked && right < asked) {
    const n = asked - right;
    notes.push(
      `You put a name to a stranger ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}. A face that resembles one you have seen feels familiar, and the feeling is easy to mistake for a memory. The same error lies behind many mistaken identifications.`
    );
  } else if (asked) {
    notes.push('No stranger was taken for a guest. Look-alikes were chosen to match a guest’s gender, age, skin tone and hair.');
  }
  return notes;
}

// ---------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------

export default {
  id: 'names',
  tag: 'NF', // two letters in challenge codes; never change it
  since: '2026-12-18', // first day in the daily draw (earlier cases stay as they were)
  name: 'Names & Faces',
  category: 'Faces',
  description: 'A party. Guests introduce themselves; later, put the right name and job to each face.',
  // Plain facts on where the skill shows up outside the game.
  realLife: [
    'The same word is remembered better as a job than as a surname (“a baker” over “Mr Baker”): a name on its own carries no meaning to hold on to (McWeeny et al., 1987).',
    'Saying a name back when you hear it, and linking it to an image or to its meaning, are the standard methods for remembering names; they work by giving the name something to attach to.',
    'Knowing someone is familiar without being able to recall who they are is common; recognising a face and retrieving the name are separate steps, and the second fails far more often.',
  ],
  instructions: [
    'Guests come over one at a time: a name, a job, one thing about them. Press Next guest when you have it.',
    'Later, faces come back mirrored and in warmer light: recognise the person, not the photo.',
    'Some faces never came over: they only look like a guest. Answer We haven’t met for those.',
  ],
  scoreUnit: '%',
  // Easy and Hard, as changes to the defaults (Standard). See lib/presets.js.
  presets: {
    easy: { guests: 3, introMs: 10000, questions: 6, strangers: 0, choices: 3 },
    hard: { guests: 6, introMs: 5000, questions: 12, strangers: 2, choices: 5, names: 'full', meanings: false },
  },
  settings: [
    { key: 'rounds', label: 'Parties', type: 'number', default: 2, min: 1, max: 6, step: 1 },
    { key: 'guests', label: 'Guests per party', type: 'number', default: 4, min: 2, max: 8, step: 1 },
    { key: 'introMs', label: 'Time with each guest (ms)', type: 'number', default: 7000, min: 2000, max: 20000, step: 500 },
    { key: 'questions', label: 'Questions per party', type: 'number', default: 8, min: 2, max: 16, step: 1 },
    { key: 'strangers', label: 'Strangers per party', type: 'number', default: 1, min: 0, max: 3, step: 1 },
    { key: 'choices', label: 'Answers to choose from', type: 'number', default: 4, min: 2, max: 6, step: 1 },
    {
      key: 'names',
      label: 'Names',
      type: 'select',
      default: 'first',
      options: [
        { value: 'first', label: 'First names' },
        { value: 'full', label: 'First name and surname' },
      ],
    },
    { key: 'meanings', label: 'Show what each name means', type: 'toggle', default: true },
  ],

  // Frozen sample for the rules pages: one guest's introduction.
  preview() {
    const guest = {
      photo: PHOTOS[0],
      first: 'Margot',
      meaning: 'from Margaret, “pearl”',
      last: 'Fletcher',
      lastMeaning: 'an arrow maker',
      job: 'Locksmith',
      says: 'I collect old maps.',
      greeting: 'Hello!',
    };
    return previewFrame('Introductions', 'Guest 1 of 4.', introCard(guest, { full: false, meanings: true }));
  },

  async run(settings, host) {
    const full = settings.names === 'full';
    const hud = createHud();
    const board = el('div', { class: 'board names-board' });
    const nextGuest = el('button', { class: 'btn btn-ghost', type: 'button', hidden: true }, 'Next guest');
    const next = el('button', { class: 'btn', type: 'button', hidden: true });
    mount(host, el('div', { class: 'game names' }, hud.node, board, el('div', { class: 'game-actions' }, nextGuest, next)));

    const gone = () => !host.isConnected;
    const tally = emptyTally();
    let asked = 0;
    let correct = 0;
    const mistakes = [];
    const evening = createEvening();
    const result = () => ({
      review: mistakes,
      score: asked ? Math.round((correct / asked) * 100) : 0,
      metrics: {
        questions: asked,
        correct,
        namesRecalled: tally.names.right,
        jobsRecalled: tally.jobs.right,
        ...(tally.strangers.asked ? { strangersSpotted: tally.strangers.right } : {}),
      },
    });

    for (let round = 1; round <= settings.rounds; round++) {
      const party = makeParty(settings.guests, settings.strangers, PHOTOS, evening);
      const questions = makeQuestions(party, { questions: settings.questions, choices: settings.choices, full });
      const missed = new Set();
      hud.round(round, settings.rounds, 'Party');

      // The room
      hud.say('Arriving', `${party.guests.length} guests will come over to say hello.`);
      mount(board, el('div', { class: 'event-card' }, el('p', { class: 'event-kicker mono' }, `Party ${round}`), el('h2', {}, party.event)));
      sfx('clink');
      await sleep(1600);
      if (gone()) return result();

      // Introductions, one at a time
      for (const [i, guest] of party.guests.entries()) {
        const card = introCard(guest, { full, meanings: settings.meanings });
        await loaded([card.querySelector('img')]);
        if (gone()) return result();
        hud.say('Introductions', `Guest ${i + 1} of ${party.guests.length}.`);
        mount(board, card);
        sfx('paper');
        hud.timer(settings.introMs);
        nextGuest.textContent = i < party.guests.length - 1 ? 'Next guest' : 'That’s everyone';
        await untilReadyOr(nextGuest, settings.introMs);
        hud.timer(0);
        if (gone()) return result();
      }

      // Time passes
      hud.say('Later that evening', 'They come back. So do a few people you never met.');
      mount(board, el('p', { class: 'gap-note' }, 'Later that evening'));
      await sleep(1800);
      if (gone()) return result();

      // Questions
      for (const [i, q] of questions.entries()) {
        hud.say(`Question ${i + 1} of ${questions.length}`, q.kind === 'detail' || q.kind === 'face' ? 'Tap the face.' : 'From the introductions.');
        const faceAnswers = q.kind === 'face' || q.kind === 'detail';
        const render = faceAnswers ? (id) => laterFace(PHOTO_BY_ID.get(id)) : (text) => text;
        const figure = q.photo ? el('figure', { class: 'later-figure' }, laterFace(q.photo)) : null;
        if (q.photo) await loaded([figure.querySelector('img')]);
        if (gone()) return result();
        const shown = { ...q, figure, layout: faceAnswers ? 'face-options' : 'name-options' };
        const right = await askQuestion(board, shown, render);
        if (!right) mistakes.push(mistakeItem(q, shown.chosen, full, round));
        asked++;
        tally[q.cat].asked++;
        if (right) {
          correct++;
          tally[q.cat].right++;
        } else if (q.guest) {
          missed.add(q.guest);
        }
        const [title, text] = feedback(q, right, full);
        hud.say(title, text, right ? 'ok' : 'bad');
        if (gone()) return result();
        await waitForNext(next, i < questions.length - 1 ? 'Next question' : 'Who was there');
        if (gone()) return result();
      }

      // Everyone, for the record
      hud.say('Who was there', missed.size ? 'The guests you missed are marked.' : 'Everyone you met tonight.');
      mount(board, guestList(party, missed, full));
      await waitForNext(next, round < settings.rounds ? 'Next party' : 'Review the evening');
      if (gone()) return result();
    }

    // What the evening shows
    hud.level('Review');
    hud.say('The evening in review', 'What stuck, and what did not.');
    mount(board, review(tally));
    await waitForNext(next, 'See result');
    return result();
  },
};

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

/** A wrong answer, for the mistake review on the result page. */
function mistakeItem(q, chosen, full, round) {
  const label = `Party ${round}`;
  const nameOf = (g) => displayName(g, full);
  if (q.kind === 'face' || q.kind === 'detail') {
    return {
      kind: 'faces',
      label,
      prompt: q.prompt,
      faces: [
        { src: PHOTO_BY_ID.get(chosen)?.src, caption: 'Your pick', tone: 'bad' },
        { src: q.guest.photo.src, caption: nameOf(q.guest), tone: 'ok' },
      ],
    };
  }
  const face = q.kind === 'stranger' ? q.photo : q.guest.photo;
  return {
    kind: 'faces',
    label,
    prompt: q.kind === 'job' ? 'What does this person do?' : 'Who’s this?',
    faces: [{ src: face.src, caption: q.kind === 'job' ? nameOf(q.guest) : q.kind === 'stranger' ? 'Never introduced' : null }],
    yours: chosen,
    answer: q.answer,
  };
}

function feedback(q, right, full) {
  if (q.kind === 'stranger') {
    return right ? ['Correct', 'A stranger. You had not met.'] : ['Wrong', 'You had never met this person: a stranger who looks like a guest.'];
  }
  if (right) return ['Correct', ''];
  const name = q.guest ? displayName(q.guest, full) : '';
  if (q.kind === 'name') return ['Wrong', `That was ${name}.`];
  if (q.kind === 'face') return ['Wrong', `${name} is the one marked.`];
  if (q.kind === 'job') return ['Wrong', `${withArticle(q.guest.job).replace(/^./, (c) => c.toUpperCase())}.`];
  return ['Wrong', `It was ${name}.`];
}

function photoEl(photo, alt, cls = 'photo') {
  const img = el('img', { class: cls, src: photo.src, alt, width: 288, height: 288, decoding: 'async', draggable: 'false' });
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

// Wait until the images are ready (or gave up, or 4 s passed).
function loaded(images) {
  const ready = (img) =>
    !img || (img.complete && img.naturalWidth) || img.classList.contains('missing')
      ? null
      : new Promise((done) => {
          img.addEventListener('load', done, { once: true });
          img.addEventListener('gaveup', done, { once: true });
          setTimeout(done, 4000);
        });
  return Promise.all(images.map(ready));
}

/** A face as it looks later in the evening: mirrored, closer, warmer light. */
function laterFace(photo) {
  return el('span', { class: 'later-face' }, photoEl(photo, 'A face from the party'));
}

/** A guest's introduction: photo, name sticker, and what they said. */
function introCard(guest, { full, meanings }) {
  const hook = meanings
    ? el(
        'p',
        { class: 'name-hook' },
        el('span', {}, el('b', {}, guest.first), ', ', guest.meaning),
        full ? el('span', {}, el('b', {}, guest.last), ', ', guest.lastMeaning) : null
      )
    : null;
  return el(
    'article',
    { class: 'intro-card', 'aria-label': `${displayName(guest, full)}, ${withArticle(guest.job)}` },
    el('div', { class: 'intro-photo' }, photoEl(guest.photo, displayName(guest, full))),
    el(
      'div',
      { class: 'intro-body' },
      el(
        'div',
        { class: 'name-sticker' },
        el('p', { class: 'sticker-band' }, el('b', {}, 'Hello'), el('span', {}, 'my name is')),
        el('p', { class: 'sticker-name' }, displayName(guest, full))
      ),
      hook,
      el('blockquote', { class: 'intro-quote' }, `${guest.greeting} I’m ${guest.first}. I’m `, el('strong', {}, withArticle(guest.job)), `. ${guest.says}`)
    )
  );
}

/** The whole party with names and jobs; missed guests marked. */
function guestList(party, missed, full) {
  return el(
    'ul',
    { class: 'guest-list' },
    party.guests.map((g) =>
      el(
        'li',
        { class: `guest${missed.has(g) ? ' missed' : ''}` },
        photoEl(g.photo, displayName(g, full)),
        el('p', { class: 'guest-name' }, displayName(g, full)),
        el('p', { class: 'guest-job' }, g.job),
        el('p', { class: 'guest-said' }, `“${g.says}”`),
        missed.has(g) ? el('span', { class: 'verdict-tag' }, 'Missed') : null
      )
    )
  );
}

/** Per-category bars, then plain notes on the result. */
function review(tally) {
  const rows = CATEGORIES.filter(([key]) => tally[key].asked).map(([key, label]) => {
    const { right, asked } = tally[key];
    return el(
      'li',
      {},
      el('span', { class: 'review-label' }, label),
      el('span', { class: 'review-bar', 'aria-hidden': 'true' }, el('span', { style: { '--fill': right / asked } })),
      el('span', { class: 'review-num mono' }, `${right}/${asked}`)
    );
  });
  return el('section', { class: 'names-review' }, el('ul', { class: 'review-rows' }, rows), reviewNotes(tally).map((text) => el('p', { class: 'review-note' }, text)));
}
