// Play flow, shared by the three ways of opening a file:
//   practice   #/play/<id>          your own settings, play as often as you like
//   daily      #/daily/<id>         today's seed, standard settings, one attempt
//   challenge  #/c/<code> (older links: #/challenge/<code>)   a friend's seed and score, standard settings
// Each goes brief -> game (in a stage, with Quit) -> result.
// A session is saved only if the stage is still in the document when the
// game's run() resolves; quitting or navigating away detaches it.

import { el, svg, mount } from '../lib/ui.js';
import { smiley } from '../lib/smiley.js';
import { useSeed, newSeed } from '../lib/random.js';
import { games, getGame, caseNumber, challengeGame } from '../games/index.js';
import { currentSettings, defaultSettings } from '../lib/settings.js';
import { dayKey, dayNumber, dailyGameIds, dailySeed, dailyResults } from '../lib/daily.js';
import { formatScore, points, resultText, encodeChallenge, decodeChallenge, challengeLink, challengeParts, isLocalAddress } from '../lib/share.js';
import { shareSheet } from '../lib/shareSheet.js';
import { previewFigure, realLifeNotes } from '../lib/hud.js';
import { sfx, toggleSound, soundLevel } from '../lib/sound.js';
import { standing, ordinal, round1, trendLine } from '../lib/history.js';
import { addSession, bestScore, getProfile, getSessions } from '../storage.js';

// ---- Entry points (one per route) -------------------------------------------

export function render(view, [gameId]) {
  const game = getGame(gameId);
  if (!game) return location.replace('#/');
  showBrief(view, game, practiceMode(game));
}

export function renderDaily(view, [gameId]) {
  const day = dayKey();
  const ids = dailyGameIds(day, games.map((g) => g.id));
  const game = getGame(gameId);
  if (!game || !ids.includes(gameId)) return location.replace('#/');
  showBrief(view, game, {
    kind: 'daily',
    day,
    seed: dailySeed(day, game.id),
    settings: defaultSettings(game),
    label: `Daily Case No. ${dayNumber(day)} · File ${ids.indexOf(game.id) + 1} of ${ids.length}`,
  });
}

export function renderChallenge(view, [code]) {
  const challenge = decodeChallenge(code);
  const game = challengeGame(challenge);
  if (!game) return showBadChallenge(view);
  showBrief(view, game, {
    kind: 'challenge',
    seed: challenge.seed,
    rival: { name: challenge.name, score: challenge.score },
    settings: defaultSettings(game),
    label: `Challenge from ${challenge.name}`,
  });
}

// Practice reads settings fresh at every start, and gets a new seed each
// time so that any result can be turned into a challenge.
function practiceMode(game) {
  return {
    kind: 'practice',
    get settings() {
      return currentSettings(game);
    },
    seed: null,
    label: `Case No. ${caseNumber(game)}${game.category ? ` · ${game.category}` : ''}`,
  };
}

// ---- Brief --------------------------------------------------------------------

// "falsePositives" -> "false positives"
const humanize = (key) => key.replace(/([A-Z])/g, ' $1').toLowerCase();

// Small line under the game name while playing.
const modeLine = (mode) =>
  ({ practice: 'Practice', daily: mode.label?.replace(/^Daily Case/, 'Daily case'), challenge: mode.label })[mode.kind] ?? '';
const fileLabel = (text) => el('p', { class: 'file-label mono' }, text);

function showBrief(view, game, mode) {
  document.body.classList.remove('playing');
  const settings = mode.settings;
  const best = bestScore(game.id);
  const closedToday = mode.kind === 'daily' ? dailyResults(getSessions(), mode.day)[game.id] : null;
  const start = el('button', { class: 'btn', type: 'button', onclick: () => runGame(view, game, mode) }, 'Start');

  const note = {
    practice: null,
    daily: el('p', { class: 'mode-note' }, 'Everyone gets this exact file today. Standard settings, one attempt: your first finished run is the one that counts.'),
    challenge: el(
      'p',
      { class: 'mode-note' },
      el('strong', {}, mode.rival?.name),
      ` scored ${formatScore(game, mode.rival?.score)} on this exact case. Same settings for you. Beat it.`
    ),
  }[mode.kind];

  const actions = closedToday
    ? el(
        'div',
        { class: 'actions' },
        el('p', { class: 'done-line' }, `Closed today with ${formatScore(game, closedToday.score)}.`),
        el('a', { class: 'btn', href: `#/play/${game.id}` }, 'Practise it'),
        el('a', { class: 'link', href: '#/daily' }, 'Today’s report')
      )
    : el(
        'div',
        { class: 'actions' },
        start,
        mode.kind === 'practice' ? el('a', { class: 'link', href: `#/settings/${game.id}` }, 'Edit settings') : null
      );

  mount(view,
    el(
      'section',
      { class: 'panel brief' },
      el('a', { class: 'back-link', href: '#/' }, el('span', { 'aria-hidden': 'true' }, '←'), ' All cases'),
      fileLabel(mode.label),
      el('h1', {}, game.name),
      previewFigure(game),
      el('p', { class: 'lede' }, game.description),
      note,
      game.instructions?.length ? el('ol', { class: 'procedure' }, game.instructions.map((line) => el('li', {}, line))) : null,
      el(
        'details',
        { class: 'current-settings' },
        el('summary', {}, mode.kind === 'practice' ? 'Current settings' : 'Standard settings'),
        el('dl', {}, (game.settings ?? []).map((field) => [el('dt', {}, field.label), el('dd', { class: 'mono' }, describe(field, settings[field.key]))]))
      ),
      el(
        'div',
        { class: 'brief-foot' },
        actions,
        el('p', { class: 'best-line' }, el('span', { class: 'label' }, 'Personal best'), el('span', { class: 'num' }, formatScore(game, best)))
      ),
      realLifeNotes(game)
    )
  );
  if (!closedToday) start.focus({ preventScroll: true }); // keep the title and back link in view
}

// Readable value of a setting for the brief.
function describe(field, value) {
  if (field.type === 'toggle') return value ? 'On' : 'Off';
  if (field.type === 'select') return field.options.find((o) => o.value === value)?.label ?? String(value);
  return String(value);
}

function showBadChallenge(view) {
  mount(view,
    el(
      'section',
      { class: 'panel brief' },
      fileLabel('Challenge'),
      el('h1', {}, 'That code doesn’t open anything.'),
      el('p', { class: 'lede' }, 'Check it was copied whole, from the first letter to the name at the end. It looks like digit-span~kf12az~9~Sam.'),
      el('div', { class: 'actions' }, el('a', { class: 'btn', href: '#/' }, 'Back to cases'))
    )
  );
}

// ---- Run ----------------------------------------------------------------------

async function runGame(view, game, mode) {
  const settings = mode.settings; // practice re-reads storage here
  const seed = mode.seed ?? newSeed();
  const host = el('div', { class: 'stage-host' });
  const stage = el(
    'section',
    { class: 'stage', 'aria-label': `${game.name} in progress` },
    el(
      'header',
      { class: 'stage-bar' },
      el('div', { class: 'stage-name' }, el('h1', { class: 'stage-title' }, game.name), el('p', { class: 'stage-mode' }, modeLine(mode))),
      el(
        'div',
        { class: 'stage-tools' },
        soundButton(),
        el('button', { class: 'quit', type: 'button', onclick: () => showBrief(view, game, mode) }, el('span', { 'aria-hidden': 'true' }, '✕'), ' Quit')
      )
    ),
    host
  );
  mount(view, stage);
  // Focus mode: the site header steps aside while a game runs (see app.js
  // and the CSS for body.playing). Quit is always in the stage bar.
  document.body.classList.add('playing');

  let result;
  const release = useSeed(seed);
  try {
    result = await game.run(settings, host);
  } catch (err) {
    console.error(`[play] ${game.id} crashed`, err);
    document.body.classList.remove('playing');
    if (stage.isConnected) showBrief(view, game, mode);
    return;
  } finally {
    release();
  }

  if (!stage.isConnected) return; // quit or navigated away: save nothing
  document.body.classList.remove('playing');

  const previous = getSessions();
  const previousBest = bestScore(game.id);
  const session = {
    gameId: game.id,
    at: Date.now(),
    mode: mode.kind,
    seed,
    settings,
    score: result.score,
    metrics: result.metrics ?? {},
  };
  if (mode.kind === 'daily') session.day = mode.day;
  if (mode.kind === 'challenge') session.rival = mode.rival;
  const saved = addSession(session);
  showResult(view, game, mode, session, previousBest, saved, standing(previous, game.id, session.score));
}

// ---- Result -------------------------------------------------------------------

function showResult(view, game, mode, session, previousBest, saved, history) {
  const { score } = session;
  const isRecord = score > 0 && (previousBest === null || score > previousBest);
  const facts = Object.entries(session.metrics).filter(([, v]) => typeof v === 'number');
  const name = (getProfile().name ?? '').trim();

  const scoreNum = el('span', { class: 'num' }, String(score));
  mount(view,
    el(
      'section',
      { class: 'panel result' },
      smiley('result-smiley'),
      fileLabel(mode.label),
      el('p', { class: 'stamp' }, 'Case closed'),
      el('h1', {}, game.name),
      el(
        'p',
        { class: 'big-score' },
        scoreNum,
        el('span', { class: 'unit' }, game.scoreUnit),
        isRecord ? el('span', { class: 'badge' }, history.runs > 1 ? 'New record' : 'First on file') : null
      ),
      facts.length
        ? el('ul', { class: 'facts' }, facts.map(([k, v]) => el('li', {}, el('span', { class: 'num' }, String(v)), ' ', humanize(k))))
        : null,
      mode.kind === 'challenge' ? versus(game, score, name, mode.rival) : null,
      standingBlock(game, score, history),
      saved ? null : el('p', { class: 'warn' }, 'This session could not be saved (browser storage is full or disabled).'),
      mode.kind === 'daily' ? dailyNext(mode.day) : replayActions(view, game, mode)
    ),
    mode.kind === 'daily' ? null : singleShare(game, mode, session, name)
  );
  view.querySelector('.result .btn')?.focus({ preventScroll: true });
  playResultIn(view, scoreNum, score, isRecord && history.runs > 1);
}

// ---- Result: entrance ---------------------------------------------------------

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The score counts up, then the stamp comes down (with its thump), then the
// record bell. The timings match the CSS animation delays on .result.
function playResultIn(view, scoreNum, score, record) {
  const panel = view.querySelector('.result');
  if (!panel) return;
  panel.classList.add('enter');
  countUp(scoreNum, score, 750);
  const later = (ms, fn) => setTimeout(() => panel.isConnected && fn(), calm() ? 0 : ms);
  later(820, () => sfx('stamp'));
  if (record) later(1250, () => sfx('bell'));
}

function countUp(node, to, ms) {
  if (calm() || !Number.isFinite(to) || to <= 0) return;
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / ms);
    const eased = 1 - (1 - k) ** 3;
    node.textContent = String(Math.round(to * eased));
    if (k < 1 && node.isConnected) requestAnimationFrame(step);
  };
  node.textContent = '0';
  requestAnimationFrame(step);
}

// ---- Result: your record --------------------------------------------------------

// Rank among your runs of this file, the average of your recent runs, and a
// small trend line with this run as the last point.
function standingBlock(game, score, history) {
  if (history.runs === 1) {
    return el(
      'div',
      { class: 'standing first' },
      el('p', { class: 'standing-title mono' }, 'Your record'),
      el('p', { class: 'standing-note' }, 'First run on file. From the next one, each result is measured against your own history.')
    );
  }
  const best = history.rank === 1;
  const unit = game.scoreUnit;
  return el(
    'div',
    { class: 'standing' },
    el('p', { class: 'standing-title mono' }, `Your record · ${history.runs} runs`),
    el(
      'dl',
      { class: 'standing-stats' },
      el(
        'div',
        {},
        el('dt', {}, 'This run'),
        el('dd', {}, el('span', { class: 'num' }, best ? 'Best yet' : ordinal(history.rank)), el('span', { class: 'note' }, `of ${history.runs} runs`))
      ),
      el(
        'div',
        {},
        el('dt', {}, 'Average'),
        el(
          'dd',
          {},
          el('span', { class: 'num' }, formatScore(game, round1(history.average))),
          el('span', { class: `note ${history.delta > 0 ? 'up' : history.delta < 0 ? 'down' : ''}` }, trendLine(history.delta, unit))
        )
      ),
      el(
        'div',
        {},
        el('dt', {}, 'Best'),
        el('dd', {}, el('span', { class: 'num' }, formatScore(game, Math.max(history.best, score))), el('span', { class: 'note' }, best && score > history.best ? 'just now' : 'on record'))
      )
    ),
    trendChart(history.recent, Math.max(history.best, score))
  );
}

function trendChart(scores, best) {
  const W = 480;
  const H = 80;
  const pad = 8;
  const top = Math.max(best, 1);
  const x = (i) => pad + (i * (W - pad * 2)) / Math.max(1, scores.length - 1);
  const y = (v) => H - pad - (v / top) * (H - pad * 2);
  const points = scores.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const last = scores.length - 1;
  return el(
    'figure',
    { class: 'trend' },
    svg(
      'svg',
      { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Your last ${scores.length} scores: ${scores.join(', ')}` },
      svg('line', { class: 'trend-best', x1: pad, x2: W - pad, y1: y(best), y2: y(best) }),
      svg('polygon', { class: 'trend-area', points: `${x(0)},${H - pad} ${points.join(' ')} ${x(last)},${H - pad}` }),
      svg('polyline', { class: 'trend-line', points: points.join(' '), pathLength: 1 }),
      scores.map((v, i) => svg('circle', { class: i === last ? 'trend-now' : 'trend-dot', cx: x(i), cy: y(v), r: i === last ? 4.5 : 2.2 }))
    ),
    el('figcaption', { class: 'mono' }, `Last ${scores.length} runs · dashed line: your best`)
  );
}

// Speaker button in the stage bar: sound on/off without leaving the game.
function soundButton() {
  const button = el('button', { class: 'sound-toggle', type: 'button' });
  const paint = (on) => {
    button.textContent = on ? '♪ Sound on' : '♪ Sound off';
    button.setAttribute('aria-pressed', String(on));
    button.classList.toggle('off', !on);
  };
  paint(soundLevel() !== 'off');
  button.addEventListener('click', () => paint(toggleSound()));
  return button;
}

function replayActions(view, game, mode) {
  const again = mode.kind === 'challenge' ? practiceMode(game) : mode;
  return el(
    'div',
    { class: 'actions' },
    el('button', { class: 'btn', type: 'button', onclick: () => runGame(view, game, again) }, mode.kind === 'challenge' ? 'Practise this file' : 'Play again'),
    el('a', { class: 'link', href: '#/' }, 'Back to cases')
  );
}

// Head-to-head line for a challenge.
function versus(game, score, name, rival) {
  const verdict = score > rival.score ? 'You win.' : score < rival.score ? `${rival.name} wins.` : 'Dead heat.';
  const row = (who, s, mine) =>
    el(
      'li',
      { class: mine ? 'mine' : null },
      el('span', { class: 'who' }, who),
      el('span', { class: 'meter', style: { '--fill': `${points(game, s)}%` } }),
      el('span', { class: 'mono' }, formatScore(game, s))
    );
  return el(
    'div',
    { class: 'versus' },
    el('p', { class: 'verdict' }, verdict),
    el('ul', {}, row(rival.name, rival.score, false), row(name || 'You', score, true))
  );
}

// After a daily file: what's left today, or the way to today's report.
function dailyNext(day) {
  const ids = dailyGameIds(day, games.map((g) => g.id));
  const done = dailyResults(getSessions(), day);
  const nextId = ids.find((id) => !(id in done));
  const next = nextId && getGame(nextId);
  return el(
    'div',
    { class: 'actions' },
    next
      ? el('a', { class: 'btn', href: `#/daily/${next.id}` }, `Next file: ${next.name}`)
      : el('a', { class: 'btn', href: '#/daily' }, 'See and share today’s report'),
    el('a', { class: 'link', href: '#/' }, 'Back to cases'),
    el('p', { class: 'done-line' }, `${Object.keys(done).length} of ${ids.length} files closed today.`)
  );
}

// Share panel for practice and challenge results. Challenges only make sense
// on standard settings, because the code doesn't carry custom ones.
function singleShare(game, mode, session, name) {
  const standard = JSON.stringify(session.settings) === JSON.stringify(defaultSettings(game));
  const code = standard ? encodeChallenge({ tag: game.tag, seed: session.seed, score: session.score, name }) : null;
  const link = code && !isLocalAddress(location.hostname) ? challengeLink(code, location.origin + location.pathname) : null;
  const localLink = code ? challengeLink(code, location.origin + location.pathname) : null;
  const rival = mode.kind === 'challenge' ? mode.rival : null;
  const rows = [
    ...(rival ? [{ label: rival.name, value: formatScore(game, rival.score), points: points(game, rival.score) }] : []),
    { label: name || 'Me', value: formatScore(game, session.score), points: points(game, session.score) },
  ];
  const sheet = shareSheet({
    card: {
      tab: `Case No. ${caseNumber(game)}`,
      title: game.name,
      subtitle: rival ? `A challenge from ${rival.name}` : game.category ?? '',
      rows,
      total: { num: String(session.score), unit: game.scoreUnit === '%' ? 'percent' : game.scoreUnit },
      stamp: rival ? (session.score > rival.score ? 'Outsmarted' : session.score < rival.score ? 'Beaten' : 'Dead heat') : 'Case closed',
      footer: code ? `Case code ${code}` : 'mindcase',
      qr: link,
    },
    text: resultText({ game, score: session.score, name, rival, link, code }),
    filename: `mindcase-${game.id}-${session.score}.png`,
    challenge: code
      ? {
          code,
          parts: challengeParts({ tag: game.tag, seed: session.seed, score: session.score }),
          link: link ?? localLink,
          qr: link,
          meta: `${game.name} · ${formatScore(game, session.score)}${name ? ` · from ${name}` : ''}`,
          shareText: `${name || 'A friend'} scored ${formatScore(game, session.score)} on ${game.name} in Mindcase. Same case, your turn:`,
        }
      : null,
  });
  if (code && !name) {
    sheet.querySelector('.challenge-box')?.append(
      el('p', { class: 'hint' }, 'Friends will see “A friend” as the sender. ', el('a', { href: '#/profile' }, 'Add your name'), ' on the Record page.')
    );
  }
  if (!standard) {
    sheet.append(el('p', { class: 'hint' }, 'Your settings are customised, so friends can see this result but can’t replay it. Challenges use the standard settings.'));
  }
  return el('div', { class: 'panel share-panel' }, sheet);
}
