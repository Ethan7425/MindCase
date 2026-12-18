// Record: name, daily streaks, per-game progress, recent sessions, backup, delete.

import { el, formatDate, mount } from '../lib/ui.js';
import { games, getGame, caseNumber } from '../games/index.js';
import { getProfile, setProfile, getSessions, setSessions, bestScore, clearAll, getPrefs, setPrefs, getSettings, setSettings } from '../storage.js';
import { makeBackup, mergeBackup, readBackup, backupToText } from '../lib/backup.js';
import { applyPrefs } from '../lib/prefs.js';
import { currentSettings } from '../lib/settings.js';
import { conditionsOf, currentLevel, levelLabel } from '../lib/presets.js';
import { summary, round1 } from '../lib/history.js';
import { dayKey, currentStreak, longestStreak, dayComplete } from '../lib/daily.js';
import { formatScore } from '../lib/share.js';

export function render(view) {
  mount(view,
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
  const level = { easy: 'Easy', hard: 'Hard', custom: 'Custom' }[s.level];
  return level ? `Practice · ${level}` : 'Practice';
}

function dailySection() {
  const sessions = getSessions();
  const roster = games; // the daily draw reads each game's `since`
  const days = new Set(sessions.filter((s) => s.mode === 'daily').map((s) => s.day));
  const closed = [...days].filter((d) => dayComplete(sessions, d, roster)).length;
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
      stat('Current streak', currentStreak(sessions, roster, dayKey())),
      stat('Longest streak', longestStreak(sessions, roster)),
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
    // Average at the difficulty the game is set to now, like the brief shows.
    const settings = currentSettings(game);
    const conditions = conditionsOf(game, { mode: 'practice', settings, level: currentLevel(game, settings) });
    const record = summary(sessions, game.id, (s) => conditionsOf(game, s) === conditions);
    const level = levelLabel(conditions.startsWith('custom') ? 'custom' : conditions);
    return el(
      'tr',
      {},
      el('td', { class: 'mono muted' }, caseNumber(game)),
      el('th', { scope: 'row' }, game.name),
      el('td', { class: 'mono' }, String(mine.length)),
      el('td', { class: 'mono' }, formatScore(game, best)),
      el('td', { class: 'mono' }, record ? formatScore(game, round1(record.average)) : '—', level !== 'Standard' ? el('span', { class: 'muted small-level' }, ` ${level}`) : null),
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
        el('thead', {}, el('tr', {}, ['No.', 'Case', 'Sessions', 'Best', 'Average', 'Last played'].map((h) => el('th', { scope: 'col' }, h)))),
        el('tbody', {}, rows)
      )
    ),
    el('p', { class: 'muted table-note' }, 'Best is over every run. Average is your last 10 runs at the difficulty each game is set to now, so easier and harder runs never mix.')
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

// ---- Your data: backup, restore, delete ----------------------------------------

const localState = () => ({
  profile: getProfile(),
  sessions: getSessions(),
  settings: Object.fromEntries(games.map((g) => [g.id, getSettings(g.id)])),
  prefs: getPrefs(),
});
const backupName = () => `mindcase-backup-${new Date().toISOString().slice(0, 10)}.json`;
const backupJson = () => JSON.stringify(makeBackup(localState()), null, 2);

function dataSection(view) {
  const status = el('p', { class: 'status', role: 'status' });
  const say = (text, kind = 'ok') => {
    status.textContent = text;
    status.className = `status ${kind}`;
  };
  const runs = getSessions().length;

  // Phones: hand the file to the share sheet (AirDrop, Messages, Files…).
  const file = () => new File([backupJson()], backupName(), { type: 'application/json' });
  const canSendFile = (() => {
    try {
      return Boolean(navigator.canShare?.({ files: [file()] }));
    } catch {
      return false;
    }
  })();

  async function restore(text) {
    let backup;
    try {
      backup = await readBackup(text);
    } catch (err) {
      say(err.message, 'bad');
      return;
    }
    const merged = mergeBackup(localState(), backup);
    const from = backup.exportedAt ? ` from ${formatDate(Date.parse(backup.exportedAt))}` : '';
    if (!merged.added && !backup.sessions.length) return say('That backup has no runs in it.', 'bad');
    if (!merged.added) return say(`All ${backup.sessions.length} runs in that backup${from} are already here.`);
    const ask = `This backup${from} has ${backup.sessions.length} runs; ${merged.added} of them are new on this device. Add them? Nothing here is deleted.`;
    if (!confirm(ask)) return;
    const ok = setSessions(merged.sessions);
    setProfile(merged.profile);
    setPrefs(merged.prefs);
    for (const [id, values] of Object.entries(merged.settings)) if (Object.keys(values).length) setSettings(id, values);
    applyPrefs();
    if (!ok) return say('Could not save (browser storage is full or disabled).', 'bad');
    render(view);
    const fresh = document.querySelector('#data-status');
    if (fresh) {
      fresh.textContent = `Restored: ${merged.added} ${merged.added === 1 ? 'run' : 'runs'} added${merged.already ? `, ${merged.already} already here` : ''}.`;
      fresh.className = 'status ok';
      fresh.scrollIntoView({ block: 'center' });
    }
  }

  const picker = el('input', {
    type: 'file',
    accept: '.json,application/json,text/plain',
    class: 'sr-only',
    id: 'backup-file',
    'aria-label': 'Backup file',
    tabindex: '-1',
    onchange: async () => {
      const f = picker.files?.[0];
      picker.value = '';
      if (f) restore(await f.text());
    },
  });
  const pasted = el('textarea', { id: 'backup-text', rows: 3, placeholder: 'MINDCASE1.…', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
  status.id = 'data-status';

  return el(
    'section',
    { class: 'panel data-panel' },
    el('h2', {}, 'Backup and other devices'),
    el(
      'p',
      { class: 'muted' },
      'Everything is stored in this browser only. To carry your record to another phone or computer, make a backup here and restore it there. Restoring adds runs to what is already on that device; it never deletes anything.'
    ),
    el('h3', { class: 'data-step mono' }, '1 · On this device'),
    el(
      'div',
      { class: 'actions' },
      canSendFile
        ? el(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: async () => {
                try {
                  await navigator.share({ files: [file()], title: 'Mindcase backup' });
                } catch (err) {
                  if (err?.name !== 'AbortError') say('Could not open the share sheet. Save the file instead.', 'bad');
                }
              },
            },
            'Send backup'
          )
        : null,
      el('button', { class: canSendFile ? 'btn btn-ghost' : 'btn', type: 'button', onclick: () => download(backupJson(), backupName()) }, 'Save backup file'),
      el(
        'button',
        {
          class: 'btn btn-ghost',
          type: 'button',
          onclick: async () => {
            try {
              const text = await backupToText(makeBackup(localState()));
              await navigator.clipboard.writeText(text);
              say(`Copied (${Math.ceil(text.length / 1024)} KB of text). Paste it into a message or note to yourself, then into “Paste backup text” on the other device.`);
            } catch {
              say('Could not copy. Save the file instead.', 'bad');
            }
          },
        },
        'Copy backup as text'
      )
    ),
    el('p', { class: 'muted small' }, runs ? `${runs} ${runs === 1 ? 'run' : 'runs'}, your name, settings and appearance.` : 'Nothing to back up yet.'),
    el('h3', { class: 'data-step mono' }, '2 · On the other device'),
    el(
      'div',
      { class: 'actions' },
      picker,
      el('button', { class: 'btn', type: 'button', onclick: () => picker.click() }, 'Restore from file')
    ),
    el(
      'details',
      { class: 'paste-backup' },
      el('summary', {}, 'Paste backup text'),
      el('label', { for: 'backup-text', class: 'sr-only' }, 'Backup text'),
      pasted,
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => (pasted.value.trim() ? restore(pasted.value) : say('Paste the backup text first.', 'bad')) }, 'Restore')
    ),
    status,
    el('h3', { class: 'data-step mono' }, 'Start over'),
    el(
      'div',
      { class: 'actions' },
      el(
        'button',
        {
          class: 'btn btn-danger',
          type: 'button',
          onclick: () => {
            if (!confirm('Delete your name, all sessions and all settings on this device? This cannot be undone. Make a backup first if you might want them back.')) return;
            clearAll();
            render(view);
          },
        },
        'Delete all data'
      )
    )
  );
}

function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  // Give the browser a moment to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
