// Mistake review: what a run got wrong, shown under the result.
//
// A game adds `review` to what run() returns: an array of plain-data items,
// one per mistake, in the order they happened. An empty array means "the
// game keeps a review and nothing was missed"; no array means no review.
//
//   { label, prompt?, yours?, answer?, note?, mono?, kind?, ...data }
//
//   kind 'text' (default)  prompt, then "You: yours" and "Answer: answer"
//   kind 'digits'          the answer digit by digit, marked against yours
//   kind 'cards'           cards: [{ label, red, value, running }] (the hand,
//                          with the running count after each card)
//   kind 'grid'            n, labels: [[tile, "1 · 4"], ...], wrong: tile
//   kind 'faces'           faces: [{ src, caption, tone: 'ok' | 'bad' }]
//
// Items are data, not DOM, so they stay cheap and testable; this module
// draws them. Reviews are not saved with the session: they belong to the
// result screen you're looking at.

import { el } from './ui.js';

export const REVIEW_LIMIT = 40;

/** The review panel, or null when the game keeps no review. */
export function reviewPanel(items) {
  if (!Array.isArray(items)) return null;
  const shown = items.slice(0, REVIEW_LIMIT);
  return el(
    'section',
    { class: 'panel review', 'aria-labelledby': 'review-title' },
    el('h2', { id: 'review-title' }, 'What you missed', items.length ? el('span', { class: 'review-count mono' }, String(items.length)) : null),
    items.length
      ? el('ol', { class: 'review-list' }, shown.map(reviewItem))
      : el('p', { class: 'muted' }, 'Nothing. Every answer in this run was right.'),
    items.length > shown.length ? el('p', { class: 'muted' }, `And ${items.length - shown.length} more.`) : null
  );
}

function reviewItem(item) {
  const body = {
    digits: digitsBody,
    cards: cardsBody,
    grid: gridBody,
    faces: facesBody,
  }[item.kind] ?? textBody;
  return el(
    'li',
    { class: `review-item kind-${item.kind ?? 'text'}` },
    item.label ? el('p', { class: 'review-tag mono' }, item.label) : null,
    item.prompt ? el('p', { class: 'review-prompt' }, item.prompt) : null,
    body(item),
    item.note ? el('p', { class: 'review-note-line' }, item.note) : null
  );
}

const line = (kind, label, value, mono) =>
  value == null || value === ''
    ? null
    : el('p', { class: `review-line ${kind}` }, el('span', { class: 'review-key' }, label), el('span', { class: mono ? 'review-value mono' : 'review-value' }, value));

function textBody(item) {
  if (item.yours === undefined && item.answer === undefined) return null;
  return [line('bad', 'You', item.yours ?? '—', item.mono), line('ok', 'Answer', item.answer, item.mono)];
}

function digitsBody(item) {
  const yours = String(item.yours ?? '');
  return [
    line('bad', 'You', yours || '—', true),
    el(
      'p',
      { class: 'review-line ok' },
      el('span', { class: 'review-key' }, 'Answer'),
      el('span', { class: 'review-value mono review-digits' }, [...String(item.answer)].map((d, i) => el('span', { class: yours[i] === d ? '' : 'diff' }, d)))
    ),
  ];
}

function cardsBody(item) {
  return [
    el(
      'ol',
      { class: 'review-cards', 'aria-label': 'The hand, with the running count after each card' },
      item.cards.map((c) => el('li', {}, el('span', { class: `review-card${c.red ? ' red' : ''}` }, c.label), el('span', { class: 'review-run mono' }, c.running)))
    ),
    textBody(item),
  ];
}

function gridBody(item) {
  const labels = new Map(item.labels);
  return [
    el(
      'div',
      { class: 'review-grid', style: { '--n': item.n }, role: 'img', 'aria-label': 'The right order on the grid; the first wrong tap is red' },
      Array.from({ length: item.n * item.n }, (_, i) =>
        el('span', { class: `${labels.has(i) ? 'on' : ''}${i === item.wrong ? ' wrong' : ''}` }, labels.get(i) ?? '')
      )
    ),
  ];
}

function facesBody(item) {
  return [
    el(
      'ul',
      { class: 'review-faces' },
      item.faces.map((f) =>
        el('li', { class: f.tone ?? '' }, el('img', { src: f.src, alt: f.caption ?? '', width: 96, height: 96, loading: 'lazy' }), f.caption ? el('span', {}, f.caption) : null)
      )
    ),
    textBody(item),
  ];
}
