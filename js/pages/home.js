// Home, organised like a daily puzzle site: today's case first (the same
// three files for everyone), a way in for friends' challenges, then every
// case file for practice.

import { el, add } from '../lib/ui.js';
import { smiley } from '../lib/smiley.js';
import { games, getGame, challengeGame, caseNumber } from '../games/index.js';
import { dayKey, dayNumber, dailyGameIds, dailyResults, currentStreak, longDate } from '../lib/daily.js';
import { liveCountdown } from '../lib/countdown.js';
import { formatScore, points, decodeChallenge, codeFromText } from '../lib/share.js';
import { bestScore, getProfile, getSessions } from '../storage.js';

export function render(view) {
  const name = (getProfile().name ?? '').trim();
  add(view, today(name), challengeForm(), archive());
}

// ---- Today's case --------------------------------------------------------------

function today(name) {
  const day = dayKey();
  const sessions = getSessions();
  const roster = games; // the daily draw reads each game's `since`
  const done = dailyResults(sessions, day);
  const files = dailyGameIds(day, roster).map(getGame);
  const closed = files.filter((g) => g.id in done).length;
  const total = files.reduce((sum, g) => sum + (g.id in done ? points(g, done[g.id].score) : 0), 0);
  const streak = currentStreak(sessions, roster, day);
  const next = files.find((g) => !(g.id in done));

  const status =
    closed === files.length
      ? `Closed with ${total} of ${files.length * 100} points.`
      : closed
        ? `${closed} of ${files.length} files closed · ${total} points so far.`
        : 'Three files. The same three for everyone today.';

  return el(
    'section',
    { class: 'today' },
    el(
      'div',
      { class: 'today-head' },
      el(
        'div',
        {},
        el('p', { class: 'file-label mono' }, `Daily Case No. ${dayNumber(day)} · ${longDate(day)}`),
        el('h1', {}, name ? `Today’s case, ${name}.` : 'Today’s case.'),
        el('p', { class: 'tally' }, status)
      ),
      smiley('hero-smiley')
    ),
    el(
      'ol',
      { class: 'today-files' },
      files.map((game, i) => {
        const s = done[game.id];
        return el(
          'li',
          {},
          el(
            'a',
            { class: `slip${s ? ' closed' : ''}`, href: `#/daily/${game.id}` },
            el('span', { class: 'slip-no mono' }, `File ${i + 1}`),
            el('span', { class: 'slip-name' }, game.name),
            s
              ? el('span', { class: 'slip-score mono' }, formatScore(game, s.score))
              : el('span', { class: 'slip-open mono' }, game === next ? 'Open next' : 'Open')
          )
        );
      })
    ),
    el(
      'div',
      { class: 'today-foot' },
      next
        ? el('a', { class: 'btn', href: `#/daily/${next.id}` }, closed ? `Continue: ${next.name}` : 'Start today’s case')
        : el('a', { class: 'btn', href: '#/daily' }, 'Share today’s report'),
      el(
        'p',
        { class: 'today-meta mono' },
        streak ? `${streak}-day streak` : 'No streak yet',
        el('span', { class: 'sep' }, ' · '),
        'Next case in ',
        liveCountdown()
      )
    )
  );
}

// ---- Challenge code ----------------------------------------------------------

function challengeForm() {
  const input = el('input', { id: 'challenge-code', type: 'text', placeholder: 'CC-1KQM-2XD-18', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false });
  const status = el('span', { class: 'status bad', role: 'status' });
  const form = el(
    'form',
    { class: 'inline-form challenge-form' },
    el('label', { for: 'challenge-code' }, 'Got a challenge code?'),
    input,
    el('button', { class: 'btn btn-ghost', type: 'submit' }, 'Open'),
    status
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    // Accept a whole pasted link as well as the bare code.
    const code = codeFromText(input.value);
    if (!challengeGame(decodeChallenge(code))) {
      status.textContent = 'That code doesn’t match any case.';
      return;
    }
    location.hash = `#/c/${code}`;
  });
  return el('section', { class: 'challenge-entry' }, form);
}

// ---- Every file --------------------------------------------------------------

function archive() {
  return el(
    'section',
    { class: 'archive' },
    el(
      'header',
      { class: 'section-head' },
      el('h2', {}, 'All case files'),
      el('p', { class: 'muted' }, 'Practise any file, as often as you like, with your own settings.')
    ),
    el('div', { class: 'cards' }, games.map(caseFile))
  );
}

function caseFile(game) {
  const best = bestScore(game.id);
  return el(
    'article',
    { class: 'folder' },
    el('span', { class: 'folder-tab mono' }, `No. ${caseNumber(game)}`),
    el('p', { class: 'folder-kind mono' }, game.category ?? 'Case'),
    el('h3', {}, game.name),
    el('p', { class: 'folder-desc' }, game.description),
    el(
      'div',
      { class: 'folder-foot' },
      el('a', { class: 'btn btn-ink', href: `#/play/${game.id}` }, 'Open file'),
      best !== null
        ? el('p', { class: 'folder-best' }, el('span', { class: 'label' }, 'Best'), el('span', { class: 'num' }, formatScore(game, best)))
        : el('span', { class: 'rubber', 'aria-label': 'Not attempted yet' }, 'Unsolved')
    )
  );
}
