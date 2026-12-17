// The heads-up display every game shares, so they all read the same way:
//
//   ROUND 2 OF 3  ● ● ○                     MISSES ● ○
//   WATCH                                   <- step: what phase this is
//   Memorise both suspects.                 <- prompt: what to do now
//   ━━━━━━━━━━━━━━━━━━━━━━━                 <- optional timer bar
//
// Games create one with createHud(), put hud.node at the top of their
// layout, and call say() at every phase change.

import { el, range } from './ui.js';
import { sfx } from './sound.js';

export function createHud() {
  const progress = el('span', { class: 'hud-progress' });
  const pips = el('span', { class: 'hud-pips', 'aria-hidden': 'true' });
  const misses = el('span', { class: 'hud-misses' });
  const step = el('p', { class: 'hud-step' });
  const prompt = el('p', { class: 'game-status', 'aria-live': 'polite' });
  const bar = el('span');
  const timer = el('div', { class: 'hud-timer', 'aria-hidden': 'true', hidden: true }, bar);
  const node = el('div', { class: 'hud' }, el('div', { class: 'hud-meta' }, el('span', { class: 'hud-left' }, progress, pips), misses), step, prompt, timer);

  return {
    node,

    /** Phase label, instruction, and an optional tone ('ok' | 'bad'). */
    say(stepText, text = '', tone = null) {
      step.textContent = stepText;
      prompt.textContent = text;
      prompt.className = tone ? `game-status ${tone}` : 'game-status';
      node.dataset.tone = tone ?? '';
      if (tone === 'ok') sfx('right');
      if (tone === 'bad') sfx('wrong');
    },

    /** "Round 2 of 3" with a pip per round (pips only up to 12). */
    round(current, total, label = 'Round') {
      progress.textContent = `${label} ${current} of ${total}`;
      pips.replaceChildren(
        ...(total <= 12 ? range(total).map((i) => el('span', { class: i < current - 1 ? 'done' : i === current - 1 ? 'now' : '' })) : [])
      );
    },

    /** Free text in place of rounds, e.g. "Length 5" for open-ended games. */
    level(text) {
      progress.textContent = text;
      pips.replaceChildren();
    },

    /** Misses used out of those allowed, as text plus marks. */
    misses(used, allowed) {
      misses.replaceChildren(
        el('span', { class: 'sr-only' }, `${used} of ${allowed} misses used`),
        el('span', { 'aria-hidden': 'true' }, 'Misses', range(allowed).map((i) => el('span', { class: `miss${i < used ? ' used' : ''}` })))
      );
    },

    /** A bar that empties over `ms`. timer(0) hides it. */
    timer(ms) {
      timer.hidden = !ms;
      if (!ms) return;
      bar.style.transition = 'none';
      bar.style.transform = 'scaleX(1)';
      void bar.offsetWidth; // restart the transition
      bar.style.transition = `transform ${ms}ms linear`;
      bar.style.transform = 'scaleX(0)';
    },
  };
}

/**
 * A "Next" button the player presses when ready, so feedback stays on screen
 * as long as they need. Enter or Space also works. Resolves on press.
 */
export function waitForNext(button, label) {
  return new Promise((resolve) => {
    button.textContent = label;
    button.hidden = false;
    button.focus({ preventScroll: true });
    button.addEventListener(
      'click',
      () => {
        button.hidden = true;
        resolve();
      },
      { once: true }
    );
  });
}

/**
 * A frozen miniature of a game for the rules pages: the HUD's step and
 * prompt above a sample board, built from the game's real pieces so it
 * always matches. Inert: nothing in it can be focused or clicked.
 */
export function previewFrame(step, prompt, ...board) {
  return el(
    'div',
    { class: 'preview game', inert: true, 'aria-hidden': 'true' },
    el('div', { class: 'hud' }, el('p', { class: 'hud-step' }, step), el('p', { class: 'game-status' }, prompt)),
    ...board
  );
}

/** A frozen miniature of the game, if it provides one (see previewFrame above). */
export function previewFigure(game) {
  if (!game.preview) return null;
  return el('figure', { class: 'preview-figure' }, game.preview(), el('figcaption', {}, 'What it looks like'));
}

/** "In real life": a game's plain facts about where the skill is used. */
export function realLifeNotes(game, heading = 'h2') {
  if (!game.realLife?.length) return null;
  return el(
    'section',
    { class: 'real-life', 'aria-label': `${game.name} in real life` },
    el(heading, {}, 'In real life'),
    el('ul', {}, game.realLife.map((line) => el('li', {}, line)))
  );
}
