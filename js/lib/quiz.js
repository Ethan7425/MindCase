// Multiple-choice questions, shared by the recall games (Witness, Plates,
// Names & Faces). Options are plain values; `render` turns one into what the
// button shows (text by default). Number keys 1–9 pick an option.
// Optional: q.figure (a node shown under the question, e.g. a face) and
// q.layout (an extra class on the question, for game-specific layouts).
// After an answer, q.chosen holds the option picked (for the mistake review).

import { el, mount } from './ui.js';

/** Show a question on `board`; resolves true/false once an option is chosen. */
export function askQuestion(board, q, render = (option) => option) {
  return new Promise((resolve) => {
    const buttons = q.options.map((option, i) =>
      el(
        'button',
        { class: 'option', type: 'button', onclick: () => choose(i) },
        el('span', { class: 'option-key', 'aria-hidden': 'true' }, String(i + 1)),
        el('span', { class: 'option-text' }, render(option))
      )
    );
    mount(board, el('div', { class: q.layout ? `question ${q.layout}` : 'question' }, el('h2', {}, q.prompt), q.figure ?? null, el('div', { class: 'options' }, buttons)));
    buttons[0].focus({ preventScroll: true });

    const onKey = (e) => {
      if (!board.isConnected) return document.removeEventListener('keydown', onKey); // player quit
      const i = Number(e.key) - 1;
      if (Number.isInteger(i) && i >= 0 && i < buttons.length) {
        buttons[i].click(); // same path (and sound) as a tap
      }
    };
    document.addEventListener('keydown', onKey);

    function choose(i) {
      document.removeEventListener('keydown', onKey);
      const right = q.options[i] === q.answer;
      q.chosen = q.options[i];
      buttons.forEach((b, j) => {
        b.disabled = true;
        if (q.options[j] === q.answer) b.classList.add('right');
        else if (j === i) b.classList.add('wrong');
      });
      resolve(right);
    }
  });
}
