// Multiple-choice questions, shared by the recall games (Witness, Plates).
// Options are plain values; `render` turns one into what the button shows
// (text by default). Number keys 1–9 pick an option.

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
    mount(board, el('div', { class: 'question' }, el('h2', {}, q.prompt), el('div', { class: 'options' }, buttons)));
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
      buttons.forEach((b, j) => {
        b.disabled = true;
        if (q.options[j] === q.answer) b.classList.add('right');
        else if (j === i) b.classList.add('wrong');
      });
      resolve(right);
    }
  });
}
