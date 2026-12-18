// Today's report (#/daily): the day's files, points, streak, and sharing.

import { el, add } from '../lib/ui.js';
import { games, getGame, caseNumber } from '../games/index.js';
import { dayKey, dayNumber, dailyGameIds, dailyResults, currentStreak, longDate } from '../lib/daily.js';
import { liveCountdown } from '../lib/countdown.js';
import { sfx } from '../lib/sound.js';
import { formatScore, points, dailyText } from '../lib/share.js';
import { shareSheet } from '../lib/shareSheet.js';
import { getProfile, getSessions } from '../storage.js';

export function render(view) {
  const day = dayKey();
  const number = dayNumber(day);
  const roster = games; // the daily draw reads each game's `since`
  const sessions = getSessions();
  const done = dailyResults(sessions, day);
  const files = dailyGameIds(day, roster).map(getGame);
  const rows = files.map((game) => ({ game, score: done[game.id]?.score ?? null }));
  const closed = rows.filter((r) => r.score != null).length;
  const total = rows.reduce((sum, r) => sum + (r.score == null ? 0 : points(r.game, r.score)), 0);
  const streak = currentStreak(sessions, roster, day);
  const complete = closed === rows.length;
  const name = (getProfile().name ?? '').trim();
  const next = files.find((g) => !(g.id in done));

  add(view,
    el(
      'section',
      { class: 'panel report' },
      el('p', { class: 'file-label mono' }, `Daily Case No. ${number} · ${longDate(day)}`),
      complete ? el('p', { class: 'stamp' }, 'Case closed') : null,
      el('h1', {}, complete ? 'Case closed.' : `${closed} of ${rows.length} files closed.`),
      el(
        'ol',
        { class: 'report-rows' },
        rows.map(({ game, score }) =>
          el(
            'li',
            {},
            el('span', { class: 'mono muted' }, `No. ${caseNumber(game)}`),
            el('a', { href: `#/daily/${game.id}` }, game.name),
            el('span', { class: 'meter', style: { '--fill': `${score == null ? 0 : points(game, score)}%` } }),
            el('span', { class: 'mono' }, score == null ? 'open' : formatScore(game, score))
          )
        )
      ),
      el(
        'dl',
        { class: 'stats' },
        stat('Points', `${total}`, `of ${rows.length * 100}`),
        stat('Streak', String(streak), streak === 1 ? 'day' : 'days'),
        stat('Next case', liveCountdown(), 'opens at 00:00 UTC')
      ),
      el(
        'div',
        { class: 'actions' },
        next ? el('a', { class: 'btn', href: `#/daily/${next.id}` }, closed ? `Next file: ${next.name}` : 'Open the first file') : null,
        el('a', { class: 'link', href: '#/' }, 'Back to cases')
      )
    ),
    complete
      ? el(
          'div',
          { class: 'panel share-panel' },
          shareSheet({
            card: {
              tab: `Daily Case No. ${number}`,
              title: longDate(day, false),
              subtitle: name ? `Closed by ${name}` : 'The same three files for everyone',
              rows: rows.map(({ game, score }) => ({ label: game.name, value: formatScore(game, score), points: points(game, score) })),
              total: { num: String(total), unit: `/ ${rows.length * 100} points` },
              stamp: 'Case closed',
              footer: streak > 1 ? `${streak}-day streak · mindcase` : 'mindcase · same case for everyone today',
            },
            text: dailyText({ number, rows, streak }),
            filename: `mindcase-daily-${number}.png`,
          })
        )
      : null
  );
  if (complete) stampIfJustClosed(view, sessions, day);
}

// Coming straight from the last file of the day: bring the stamp down.
function stampIfJustClosed(view, sessions, day) {
  const last = sessions.filter((s) => s.mode === 'daily' && s.day === day).at(-1);
  if (!last || Date.now() - last.at > 60_000) return;
  const report = view.querySelector('.report');
  report?.classList.add('enter');
  setTimeout(() => report?.isConnected && sfx('stamp'), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 820);
}

function stat(label, value, note) {
  return el('div', {}, el('dt', {}, label), el('dd', {}, el('span', { class: 'num' }, value), el('span', { class: 'note' }, note)));
}
