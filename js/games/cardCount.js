// Card Count: cards are dealt one at a time; keep a running count in your head.
//
// Pure helpers (deck, card values, the count) come first and are exported for
// tests. The deal grows after each correct count, using the shared staircase.

import { el, mount, sleep, shuffle } from '../lib/ui.js';
import { createHud, previewFrame } from '../lib/hud.js';
import { sfx } from '../lib/sound.js';
import { createStaircase } from '../lib/staircase.js';

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = [
  { symbol: '♠', name: 'spades', red: false },
  { symbol: '♥', name: 'hearts', red: true },
  { symbol: '♦', name: 'diamonds', red: true },
  { symbol: '♣', name: 'clubs', red: false },
];

const GAP_MS = 180; // empty table between cards, so a repeated card is visible
const FEEDBACK_MS = 1400;

// ---------------------------------------------------------------------------
// Pure logic
// ---------------------------------------------------------------------------

/** Hi-Lo: 2–6 count +1, 7–9 count 0, 10 through ace count −1. */
export function hiLoValue(rank) {
  if (['2', '3', '4', '5', '6'].includes(rank)) return 1;
  if (['7', '8', '9'].includes(rank)) return 0;
  return -1;
}

/** Plain sum: ace 1, number cards face value, J/Q/K 10. */
export function sumValue(rank) {
  if (rank === 'A') return 1;
  if (['J', 'Q', 'K'].includes(rank)) return 10;
  return Number(rank);
}

export const SYSTEMS = {
  hilo: { label: 'Hi-Lo running count', value: hiLoValue, legend: '2–6 → +1 · 7–9 → 0 · 10, J, Q, K, A → −1' },
  sum: { label: 'Add the card values', value: sumValue, legend: 'Ace 1 · number cards face value · J, Q, K 10' },
};

export function countCards(cards, system = 'hilo') {
  const value = (SYSTEMS[system] ?? SYSTEMS.hilo).value;
  return cards.reduce((total, card) => total + value(card.rank), 0);
}

/** Deal `n` cards from a freshly shuffled shoe (as many decks as needed). */
export function deal(n) {
  const decks = Math.max(1, Math.ceil(n / 52));
  const shoe = [];
  for (let d = 0; d < decks; d++) {
    for (const rank of RANKS) for (const suit of SUITS) shoe.push({ rank, suit });
  }
  return shuffle(shoe).slice(0, n);
}

/** Number of cards dealt at a given staircase level (1-based). */
export const cardsAtLevel = (level, start, step) => start + (level - 1) * step;

// ---------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------

export default {
  id: 'card-count',
  tag: 'CC', // two letters in challenge codes; never change it
  name: 'Card Count',
  category: 'Attention',
  description: 'Cards are dealt one by one. Keep the running count and call it at the end.',
  // Plain facts on where the skill shows up outside the game.
  realLife: [
    'Hi-Lo is the running count Harvey Dubner published in 1963. Blackjack players use it to track whether the cards left in the shoe are rich in tens and aces, which favours the player.',
    'Counting in your head is legal in most places; casinos may still refuse to deal to a counter. Using a device to count is a crime in Nevada.',
    'The underlying skill is updating a total while new items keep arriving. It is the same skill as keeping score, tallying people through a door, counting stock, or tracking which cards have gone in bridge or rummy.',
  ],
  instructions: [
    'Hi-Lo: 2–6 add one, 7–9 add nothing, tens, faces and aces take one away.',
    'Set the final count with − and +, then call it. Each correct call deals a longer hand.',
    'Lost track? Press “Don’t know”. It counts as a miss, so a lucky guess never passes for a count.',
    'Switch to “Add the card values” in Settings for a harder arithmetic drill.',
  ],
  scoreUnit: 'cards',
  topScore: 40, // fills the share bar; a long, clean count
  // Easy and Hard, as changes to the defaults (Standard). See lib/presets.js.
  presets: {
    easy: { startCards: 4, msPerCard: 1400, maxFailures: 3 },
    hard: { stepCards: 3, msPerCard: 650, showLegend: false },
  },
  settings: [
    {
      key: 'system',
      label: 'Counting system',
      type: 'select',
      default: 'hilo',
      options: Object.entries(SYSTEMS).map(([value, s]) => ({ value, label: s.label })),
    },
    { key: 'startCards', label: 'Cards in the first hand', type: 'number', default: 6, min: 2, max: 40, step: 1 },
    { key: 'stepCards', label: 'Extra cards per level', type: 'number', default: 2, min: 1, max: 10, step: 1 },
    { key: 'maxCards', label: 'Longest hand', type: 'number', default: 52, min: 4, max: 104, step: 1 },
    { key: 'msPerCard', label: 'Time per card (ms)', type: 'number', default: 1000, min: 250, max: 3000, step: 50 },
    { key: 'showLegend', label: 'Show the card values while answering', type: 'toggle', default: true },
    { key: 'maxFailures', label: 'Misses allowed', type: 'number', default: 2, min: 1, max: 10, step: 1 },
  ],

  // Frozen sample for the rules pages.
  preview() {
    return previewFrame(
      'Count',
      'Keep a running Hi-Lo count as the cards fall.',
      el('div', { class: 'board' }, el('div', { class: 'felt' }, cardFace({ rank: '7', suit: SUITS[1] })), el('p', { class: 'deal-progress' }, 'Card 3 of 6'))
    );
  },

  async run(settings, host) {
    const system = SYSTEMS[settings.system] ? settings.system : 'hilo';
    const start = settings.startCards;
    const step = settings.stepCards;
    const longest = Math.max(start, settings.maxCards);
    const maxLevel = Math.floor((longest - start) / step) + 1;
    const stairs = createStaircase({ start: 1, min: 1, max: maxLevel, maxFailures: settings.maxFailures });
    let bestCards = 0;

    const hud = createHud();
    const table = el('div', { class: 'felt' });
    const counter = el('p', { class: 'deal-progress' });
    const answer = createAnswerForm(SYSTEMS[system], settings.showLegend);
    mount(host, el('div', { class: 'game card-count' }, hud.node, el('div', { class: 'board' }, table, counter), answer.form));

    const gone = () => !host.isConnected;
    let passes = 0;
    const review = [];
    const done = () => ({ score: bestCards, metrics: { hands: stairs.trials, misses: stairs.misses, passes, system }, review });

    while (!stairs.done) {
      const n = cardsAtLevel(stairs.length, start, step);
      const cards = deal(n);
      const expected = countCards(cards, system);

      answer.hide();
      hud.level(`${n} cards`);
      hud.misses(stairs.misses, settings.maxFailures);
      hud.say('Count', system === 'hilo' ? 'Keep a running Hi-Lo count as the cards fall.' : 'Add up the card values as they fall.');
      table.replaceChildren();
      await sleep(700);
      for (const [i, card] of cards.entries()) {
        if (gone()) return done();
        table.replaceChildren(cardFace(card));
        sfx('card');
        counter.textContent = `Card ${i + 1} of ${n}`;
        await sleep(settings.msPerCard);
        table.replaceChildren();
        await sleep(GAP_MS);
      }
      if (gone()) return done();

      // The dealt hand waits face down while you answer.
      table.replaceChildren(pile(n));
      counter.textContent = '';
      hud.say('Your turn', 'What is the final count?');
      // null = "Don't know": an honest miss, never a lucky guess.
      const given = await answer.ask();
      const correct = given === expected;
      stairs.record(correct);
      if (correct) bestCards = Math.max(bestCards, n);
      if (given === null) passes++;
      if (!correct) review.push(handReview(cards, system, given, expected));

      answer.hide();
      if (correct) hud.say('Correct', `The count was ${signed(expected, system)}.`, 'ok');
      else if (given === null) hud.say('Passed', `The count was ${signed(expected, system)}. Counts as a miss.`, 'bad');
      else hud.say('Missed', `The count was ${signed(expected, system)}. You said ${signed(given, system)}.`, 'bad');
      hud.misses(stairs.misses, settings.maxFailures);
      await sleep(correct ? FEEDBACK_MS : FEEDBACK_MS * 1.5);
      if (gone()) return done();
    }
    return done();
  },
};

// A missed hand for the review: every card with the running count after it,
// so you can see where your count drifted.
export function handReview(cards, system, given, expected) {
  const value = (SYSTEMS[system] ?? SYSTEMS.hilo).value;
  let running = 0;
  return {
    kind: 'cards',
    label: `${cards.length} cards`,
    cards: cards.map((card) => {
      running += value(card.rank);
      return { label: `${card.rank}${card.suit.symbol}`, red: card.suit.red, running: signed(running, system) };
    }),
    yours: given === null ? 'Don’t know' : signed(given, system),
    answer: signed(expected, system),
    mono: true,
  };
}

// Hi-Lo counts read better with an explicit sign.
function signed(n, system) {
  return system === 'hilo' && n > 0 ? `+${n}` : String(n);
}

// A squared-up stack of face-down cards, labelled with how many were dealt.
function pile(n) {
  const layers = Math.min(n, 5);
  return el(
    'div',
    { class: 'pile', role: 'img', 'aria-label': `${n} cards dealt, face down` },
    Array.from({ length: layers }, (_, i) => el('span', { class: 'card-back', style: { '--i': i } })),
    el('span', { class: 'pile-count' }, `${n} dealt`)
  );
}

function cardFace({ rank, suit }) {
  const corner = () => el('span', { class: 'corner' }, el('span', {}, rank), el('span', {}, suit.symbol));
  return el(
    'div',
    { class: `playing-card ${suit.red ? 'red' : 'black'}`, role: 'img', 'aria-label': `${rank} of ${suit.name}` },
    corner(),
    el('span', { class: 'pip' }, suit.symbol),
    corner()
  );
}

// Answer form: a counter set with − / + only, so no phone keyboard opens.
// Hold a button to keep counting. "Add the card values" totals run into the
// hundreds, so that system also gets −10 / +10. On a computer, the arrow
// keys (or + and −) step, digits type a number, Enter calls it.
// ask() resolves with the number, or null for "Don't know".
function createAnswerForm(system, showLegend) {
  const big = system.value === sumValue;
  let value = 0;
  let typed = ''; // digits typed on a keyboard since the last step
  const display = el('output', { class: 'count-value mono', id: 'count-answer', 'aria-live': 'polite', 'aria-label': 'Your count' }, '0');
  const show = () => (display.textContent = system.value === hiLoValue && value > 0 ? `+${value}` : String(value));
  const set = (n) => {
    value = Math.max(-999, Math.min(9999, n));
    show();
  };
  const step = (d) => {
    typed = '';
    set(value + d);
  };

  const stepButton = (d, label, text) => {
    const button = el('button', { class: 'btn btn-ghost', type: 'button', 'aria-label': label }, text);
    let hold = null;
    let held = false;
    const stop = () => {
      clearTimeout(hold);
      clearInterval(hold);
      hold = null;
    };
    button.addEventListener('pointerdown', () => {
      held = false;
      stop();
      hold = setTimeout(() => {
        held = true;
        hold = setInterval(() => step(d), 90);
      }, 420);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => button.addEventListener(type, stop));
    // A long press already counted while held; don't add one more on release.
    button.addEventListener('click', () => (held ? (held = false) : step(d)));
    return button;
  };

  const pass = el('button', { class: 'btn btn-ghost pass', type: 'button' }, 'Don’t know');
  const form = el(
    'form',
    { class: 'count-form', hidden: true },
    el(
      'div',
      { class: `stepper${big ? ' big' : ''}` },
      big ? stepButton(-10, 'Minus ten', '−10') : null,
      stepButton(-1, 'Minus one', '−'),
      display,
      stepButton(1, 'Plus one', '+'),
      big ? stepButton(10, 'Plus ten', '+10') : null
    ),
    el('div', { class: 'count-actions' }, el('button', { class: 'btn call', type: 'submit' }, 'Call it'), pass),
    showLegend ? el('p', { class: 'legend mono' }, system.legend) : null
  );

  const onKey = (e) => {
    if (form.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === '+' || e.key === '=') step(1);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === '-' || e.key === '_') step(-1);
    else if (/^[0-9]$/.test(e.key)) {
      typed = (typed + e.key).replace(/^0+(?=\d)/, '').slice(0, 4);
      set((value < 0 ? -1 : 1) * Number(typed));
    } else if (e.key === 'Backspace') {
      typed = typed.slice(0, -1);
      set((value < 0 ? -1 : 1) * Number(typed || 0));
    } else return;
    e.preventDefault();
  };

  return {
    form,
    hide: () => {
      form.hidden = true;
      document.removeEventListener('keydown', onKey);
    },
    ask: () =>
      new Promise((resolve) => {
        typed = '';
        set(0);
        form.hidden = false;
        document.addEventListener('keydown', onKey);
        form.querySelector('.call').focus({ preventScroll: true });
        const finish = (answer) => {
          form.removeEventListener('submit', onSubmit);
          pass.removeEventListener('click', onPass);
          document.removeEventListener('keydown', onKey);
          resolve(answer);
        };
        const onSubmit = (e) => {
          e.preventDefault();
          finish(value);
        };
        const onPass = () => finish(null);
        form.addEventListener('submit', onSubmit);
        pass.addEventListener('click', onPass);
      }),
  };
}
