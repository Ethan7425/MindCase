// Record: name, daily streaks, per-game progress, recent sessions, export, delete.

import { el, formatDate } from '../lib/ui.js';
import { games, getGame, caseNumber } from '../games/index.js';
import { currentSettings } from '../lib/settings.js';
import { getProfile, setProfile, getSessions, bestScore, clearAll, getPrefs } from '../storage.js';
import { dayKey, currentStreak, longestStreak, dayComplete } from '../lib/daily.js';
import { formatScore } from '../lib/share.js';

export function render(view) {
  view.replaceChildren(
    el('section', { class: 'page-head' }, el('h1', {}, 'Record'), summaryLine()),
    nameSection(),
    dailySection(),
    progressSection(),
    recentSection(),
    dataSection(view)
  );
}

function summaryLine() {
  const sessions = getSessions();
  if (!sessions.length) return el('p', { class: 'muted' }, 'No cases closed yet.');
  const opened = new Set(sessions.map((s) => s.gameId)).size;
  const last = Math.max(...sessions.map((s) => s.at ?? 0));
  return el(
    'p',
    { class: 'tally mono' },
    `${sessions.length} closed · ${opened} of ${games.length} cases opened · last active ${formatDate(last)}`
  );
}

function nameSection() {
  const input = el('input', { id: 'profile-name', type: 'text', maxlength: '40', autocomplete: 'nickname' });
  input.value = getProfile().name ?? '';
  const status = el('span', { class: 'status', role: 'status' });
  const form = el(
    'form',
    { class: 'inline-form' },
    el('label', { for: 'profile-name' }, 'Name'),
    input,
    el('button', { class: 'btn', type: 'submit' }, 'Save'),
    status
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const ok = setProfile({ ...getProfile(), name: input.value.trim() });
    status.textContent = ok ? 'Saved' : 'Could not save';
    status.className = `status ${ok ? 'ok' : 'bad'}`;
  });
  return el(
    'section',
    { class: 'panel' },
    el('h2', {}, 'Your name'),
    el('p', { class: 'muted' }, 'Shown on the home page, on shared results and on challenges you send.'),
    form
  );
}

function playedAs(s) {
  if (s.mode === 'daily') return 'Daily case';
  if (s.mode === 'challenge') return `Challenge from ${s.rival?.name ?? 'a friend'}`;
  return 'Practice';
}

function dailySection() {
  const sessions = getSessions();
  const ids = games.map((g) => g.id);
  const days = new Set(sessions.filter((s) => s.mode === 'daily').map((s) => s.day));
  const closed = [...days].filter((d) => dayComplete(sessions, d, ids)).length;
  const challenges = sessions.filter((s) => s.mode === 'challenge');
  const won = challenges.filter((s) => s.score > (s.rival?.score ?? Infinity)).length;
  const stat = (label, value) => el('div', {}, el('dt', {}, label), el('dd', {}, el('span', { class: 'num' }, String(value))));
  return el(
    'section',
    { class: 'panel' },
    el('h2', {}, 'Daily cases and challenges'),
    el(
      'dl',
      { class: 'stats' },
      stat('Current streak', currentStreak(sessions, ids, dayKey())),
      stat('Longest streak', longestStreak(sessions, ids)),
      stat('Daily cases closed', closed),
      stat('Challenges won', `${won} / ${challenges.length}`)
    )
  );
}

function progressSection() {
  const sessions = getSessions();
  const rows = games.map((game) => {
    const mine = sessions.filter((s) => s.gameId === game.id);
    const last = mine.reduce((max, s) => Math.max(max, s.at ?? 0), 0);
    const best = bestScore(game.id);
    return el(
      'tr',
      {},
      el('td', { class: 'mono muted' }, caseNumber(game)),
      el('th', { scope: 'row' }, game.name),
      el('td', { class: 'mono' }, String(mine.length)),
      el('td', { class: 'mono' }, formatScore(game, best)),
      el('td', {}, last ? formatDate(last) : '—')
    );
  });
  return el(
    'section',
    { class: 'panel' },
    el('h2', {}, 'Progress'),
    el(
      'div',
      { class: 'table-wrap' },
      el(
        'table',
        {},
        el('thead', {}, el('tr', {}, ['No.', 'Case', 'Sessions', 'Best', 'Last played'].map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', {}, rows)
      )
    )
  );
}

function recentSection() {
  const recent = getSessions()
    .slice()
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
    .slice(0, 10);

  const body = recent.length
    ? el(
        'div',
        { class: 'table-wrap' },
        el(
          'table',
          {},
          el('thead', {}, el('tr', {}, ['Date', 'Case', 'Played as', 'Score'].map((h) => el('th', { scope: 'col' }, h)))),
          el(
            'tbody',
            {},
            recent.map((s) => {
              const game = getGame(s.gameId);
              return el(
                'tr',
                {},
                el('td', {}, formatDate(s.at)),
                el('td', {}, game?.name ?? s.gameId),
                el('td', {}, playedAs(s)),
                el('td', { class: 'mono' }, game ? formatScore(game, s.score) : String(s.score))
              );
            })
          )
        )
      )
    : el('p', { class: 'muted' }, 'No sessions yet. Open a case to start.');

  return el('section', { class: 'panel' }, el('h2', {}, 'Recent sessions'), body);
}

function dataSection(view) {
  return el(
    'section',
    { class: 'panel' },
    el('h2', {}, 'Your data'),
    el('p', { class: 'muted' }, 'Everything is stored in this browser only.'),
    el(
      'div',
      { class: 'actions' },
      el('button', { class: 'btn', type: 'button', onclick: exportData }, 'Export JSON'),
      el(
        'button',
        {
          class: 'btn btn-danger',
          type: 'button',
          onclick: () => {
            if (!confirm('Delete your name, all sessions and all settings? This cannot be undone.')) return;
            clearAll();
            render(view);
          },
        },
        'Delete all data'
      )
    )
  );
}

function exportData() {
  const data = {
    app: 'mindcase',
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: getProfile(),
    sessions: getSessions(),
    settings: Object.fromEntries(games.map((g) => [g.id, currentSettings(g)])),
    prefs: getPrefs(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: `mindcase-export-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  // Give the browser a moment to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
