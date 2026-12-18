// Digit Span: watch digits one at a time, type them back (optionally reversed).

import { el, mount, sleep, pick, range } from '../lib/ui.js';
import { createHud, previewFrame } from '../lib/hud.js';
import { sfx } from '../lib/sound.js';
import { createStaircase } from '../lib/staircase.js';

const DIGIT_SETS = {
  '0-9': range(10).map(String),
  '0-1': ['0', '1'],
};
const GAP_MS = 250; // blank between digits so repeats are visible
const FEEDBACK_MS = 1200;

export default {
  id: 'digit-span',
  tag: 'DS', // two letters in challenge codes; never change it
  name: 'Digit Span',
  category: 'Memory',
  description: 'Digits flash one at a time. Type them back in order, or reversed.',
  // Plain facts on where the skill shows up outside the game.
  realLife: [
    'Digit span is a standard clinical measure of short-term verbal memory; it is one of the subtests of the Wechsler intelligence scales.',
    'Most adults repeat about 7 digits forwards (Miller, 1956). Underneath, pure storage is closer to 4 chunks (Cowan, 2001): 0612 448 803 is three chunks, not ten digits.',
    'Where it is used: holding a phone number, an order number or a two-factor code long enough to type it somewhere else.',
  ],
  instructions: [
    'Watch the digits, then type them back and press Enter.',
    'Each correct answer adds a digit; a miss takes one away.',
    'Turn on Backward in Settings to recite them in reverse.',
  ],
  scoreUnit: 'digits',
  topScore: 12, // fills the share bar; most people land around 7
  // Easy and Hard, as changes to the defaults (Standard). See lib/presets.js.
  presets: {
    easy: { msPerDigit: 1100, maxFailures: 3 },
    hard: { startLength: 4, msPerDigit: 550, maxFailures: 1 },
  },
  // Published adult figures, where they apply (see README › Reference ranges).
  // Measured with spoken digits at one a second, so a rough guide here.
  reference(settings) {
    if (settings.digitSet !== '0-9') return null; // no norms for binary digits
    return settings.backward
      ? { low: 4, high: 5, text: 'Most adults recall 4 to 5 digits backwards.', source: 'Adult norms for the Wechsler digit span test, where digits are spoken one a second.' }
      : { low: 6, high: 7, text: 'Most adults recall 6 to 7 digits in order.', source: 'Adult norms for the Wechsler digit span test, where digits are spoken one a second; Miller (1956).' };
  },
  settings: [
    { key: 'startLength', label: 'Start length', type: 'number', default: 3, min: 1, max: 20, step: 1 },
    { key: 'maxLength', label: 'Max length', type: 'number', default: 12, min: 2, max: 40, step: 1 },
    {
      key: 'digitSet',
      label: 'Digit set',
      type: 'select',
      default: '0-9',
      options: [
        { value: '0-9', label: '0–9' },
        { value: '0-1', label: '0–1 (binary)' },
      ],
    },
    { key: 'msPerDigit', label: 'Time per digit (ms)', type: 'number', default: 800, min: 200, max: 3000, step: 50 },
    { key: 'backward', label: 'Backward (type in reverse)', type: 'toggle', default: false },
    { key: 'maxFailures', label: 'Misses allowed', type: 'number', default: 2, min: 1, max: 10, step: 1 },
  ],

  // Frozen sample for the rules pages.
  preview() {
    return previewFrame(
      'Watch',
      'Remember the digits in order.',
      el('div', { class: 'board digit-board' }, el('div', { class: 'digit-display' }, '7'), el('p', { class: 'digit-position' }, '3 / 5'))
    );
  },

  async run(settings, host) {
    const digits = DIGIT_SETS[settings.digitSet] ?? DIGIT_SETS['0-9'];
    const start = settings.startLength;
    const stairs = createStaircase({
      start,
      min: start,
      max: Math.max(start, settings.maxLength),
      maxFailures: settings.maxFailures,
    });

    const hud = createHud();
    const display = el('div', { class: 'digit-display', 'aria-live': 'off' });
    const position = el('p', { class: 'digit-position' });
    const input = el('input', {
      id: 'digit-answer',
      class: 'digit-input',
      type: 'text',
      inputmode: 'numeric',
      autocomplete: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      enterkeyhint: 'done',
      'aria-label': 'Your answer',
    });
    const form = el('form', { class: 'digit-form', hidden: true }, input, el('button', { class: 'btn', type: 'submit' }, 'Check'));
    mount(host, el('div', { class: 'game digit-span' }, hud.node, el('div', { class: 'board digit-board' }, display, position, form)));

    const gone = () => !host.isConnected; // player quit or navigated away
    const review = [];

    while (!stairs.done) {
      const length = stairs.length;
      const sequence = range(length).map(() => pick(digits));

      hud.level(`${length} digits`);
      hud.misses(stairs.misses, settings.maxFailures);
      hud.say('Watch', settings.backward ? 'Remember them. You’ll type them backwards.' : 'Remember the digits in order.');
      form.hidden = true;
      display.hidden = false;
      display.className = 'digit-display';
      display.textContent = '';
      await sleep(600);
      for (const [i, d] of sequence.entries()) {
        if (gone()) return result(stairs, review);
        display.textContent = d;
        sfx('strike');
        position.textContent = `${i + 1} / ${length}`;
        await sleep(settings.msPerDigit);
        display.textContent = '';
        await sleep(GAP_MS);
      }
      position.textContent = '';
      if (gone()) return result(stairs, review);

      const expected = settings.backward ? sequence.slice().reverse().join('') : sequence.join('');
      hud.say('Your turn', settings.backward ? `Type the ${length} digits in reverse order.` : `Type the ${length} digits in order.`);
      display.hidden = true;
      input.placeholder = '·'.repeat(length);
      const answer = (await askForAnswer(form, input)).replace(/\D/g, '');
      const correct = answer === expected;
      stairs.record(correct);
      if (!correct) {
        review.push({ kind: 'digits', label: `${length} digits${settings.backward ? ', typed backwards' : ''}`, yours: answer, answer: expected });
      }

      // Show the right answer, digit by digit, marked against what was typed.
      form.hidden = true;
      display.hidden = false;
      display.className = 'digit-display reveal';
      mount(display, [...expected].map((d, i) => el('span', { class: answer[i] === d ? 'ok' : 'bad' }, d)));
      if (correct) hud.say('Correct', stairs.done ? 'That’s the longest run.' : `Next: ${stairs.length} digits.`, 'ok');
      else hud.say('Missed', `You typed ${answer || 'nothing'}.`, 'bad');
      hud.misses(stairs.misses, settings.maxFailures);
      await sleep(correct ? FEEDBACK_MS : FEEDBACK_MS * 1.8);
      if (gone()) return result(stairs, review);
    }
    return result(stairs, review);
  },
};

function result(stairs, review) {
  return { score: stairs.best, metrics: { trials: stairs.trials, misses: stairs.misses }, review };
}

// Show the form, focus the input, and resolve with the typed text on submit
// (the submit event covers both the button and the Enter key).
function askForAnswer(form, input) {
  return new Promise((resolve) => {
    input.value = '';
    form.hidden = false;
    input.focus();
    form.addEventListener(
      'submit',
      (e) => {
        e.preventDefault();
        resolve(input.value);
      },
      { once: true }
    );
  });
}
