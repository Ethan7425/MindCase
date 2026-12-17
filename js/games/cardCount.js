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
  name: 'Card Count',
  category: 'Attention',
  description: 'Cards are dealt one by one. Keep the running count and call it at the end.',
  instructions: [
    'Hi-Lo: 2–6 add one, 7–9 add nothing, tens, faces and aces take one away.',
    'Call the final count. Each correct call deals a longer hand.',
    'Switch to “Add the card values” in Settings for a harder arithmetic drill.',
  ],
  scoreUnit: 'cards',
  topScore: 40, // fills the share bar; a long, clean count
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
    const done = () => ({ score: bestCards, metrics: { hands: stairs.trials, misses: stairs.misses, system } });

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
      const given = await answer.ask();
      const correct = given === expected;
      stairs.record(correct);
      if (correct) bestCards = Math.max(bestCards, n);

      answer.hide();
      if (correct) hud.say('Correct', `The count was ${signed(expected, system)}.`, 'ok');
      else hud.say('Missed', `The count was ${signed(expected, system)}. You said ${signed(given, system)}.`, 'bad');
      hud.misses(stairs.misses, settings.maxFailures);
      await sleep(correct ? FEEDBACK_MS : FEEDBACK_MS * 1.5);
      if (gone()) return done();
    }
    return done();
  },
};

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

// Answer form: a number field with − / + steppers (phone keyboards often
// have no minus key) and an optional reminder of the card values.
function createAnswerForm(system, showLegend) {
  const input = el('input', {
    id: 'count-answer',
    class: 'count-input mono',
    type: 'text',
    inputmode: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const nudge = (d) => () => {
    input.value = String((parseInt(input.value, 10) || 0) + d);
    input.focus();
  };
  const form = el(
    'form',
    { class: 'count-form', hidden: true },
    el('label', { for: 'count-answer', class: 'sr-only' }, 'Final count'),
    el(
      'div',
      { class: 'stepper' },
      el('button', { class: 'btn btn-ghost', type: 'button', 'aria-label': 'Minus one', onclick: nudge(-1) }, '−'),
      input,
      el('button', { class: 'btn btn-ghost', type: 'button', 'aria-label': 'Plus one', onclick: nudge(1) }, '+')
    ),
    el('button', { class: 'btn', type: 'submit' }, 'Call it'),
    showLegend ? el('p', { class: 'legend mono' }, system.legend) : null
  );

  return {
    form,
    hide: () => (form.hidden = true),
    ask: () =>
      new Promise((resolve) => {
        input.value = '0';
        form.hidden = false;
        input.focus();
        input.select();
        const onSubmit = (e) => {
          e.preventDefault();
          // Accept "+3", "−3" (typographic minus) and "-3".
          const n = parseInt(input.value.replace('−', '-').replace('+', ''), 10);
          if (Number.isNaN(n)) {
            input.focus();
            return;
          }
          form.removeEventListener('submit', onSubmit);
          resolve(n);
        };
        form.addEventListener('submit', onSubmit);
      }),
  };
}
