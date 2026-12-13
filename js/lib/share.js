// What a result looks like when it leaves the app: points on a common
// 0–100 scale, a text summary that pastes cleanly into any chat, and the
// compact challenge code a friend uses to replay the exact same case.
// Pure (no DOM), so it is tested in Node.

export const BAR_CELLS = 10;

/** "8 digits", "92%". */
export function formatScore(game, score) {
  if (score == null) return '—';
  return game.scoreUnit === '%' ? `${score}%` : `${score} ${game.scoreUnit}`;
}

/** A score on the 0–100 scale shared by every game (`topScore` is 100 points). */
export function points(game, score) {
  const top = game.topScore ?? 100;
  return Math.max(0, Math.min(100, Math.round((score / top) * 100)));
}

/** ▰▰▰▰▰▰▰▱▱▱ for 70 points. */
export function bar(pts) {
  const filled = Math.round((pts / 100) * BAR_CELLS);
  return '▰'.repeat(filled) + '▱'.repeat(BAR_CELLS - filled);
}

/** Text for a finished (or partly finished) daily case. `rows` = [{ game, score|null }]. */
export function dailyText({ number, rows, streak, link }) {
  const total = rows.reduce((sum, r) => sum + (r.score == null ? 0 : points(r.game, r.score)), 0);
  return [
    `Mindcase · Daily Case No. ${number}`,
    ...rows.map((r) => (r.score == null ? `${bar(0)} ${r.game.name} · not played` : `${bar(points(r.game, r.score))} ${r.game.name} · ${formatScore(r.game, r.score)}`)),
    `${total} / ${rows.length * 100} points${streak > 1 ? ` · ${streak}-day streak` : ''}`,
    link,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Text for one result, optionally against a friend's. */
export function resultText({ game, score, name, rival, link }) {
  const lines = [`Mindcase · ${game.name}`];
  if (rival) lines.push(`${bar(points(game, rival.score))} ${rival.name} · ${formatScore(game, rival.score)}`);
  lines.push(`${bar(points(game, score))} ${name || 'Me'} · ${formatScore(game, score)}`);
  if (link) lines.push(`Same case, your turn: ${link}`);
  return lines.join('\n');
}

// ---- Challenge codes ------------------------------------------------------
// "digit-span~kf12az~9~Ana_Lee": game id, seed (base 36), score, name
// (spaces as underscores). Short enough to read out loud, and it survives
// any chat app untouched. The name may be empty.

const NAME_MAX = 24;
const cleanName = (name) => String(name ?? '').replace(/[~\s]+/g, ' ').trim().slice(0, NAME_MAX);

export function encodeChallenge({ gameId, seed, score, name }) {
  return [gameId, (seed >>> 0).toString(36), String(score), encodeURIComponent(cleanName(name).replace(/ /g, '_'))].join('~');
}

/** Returns { gameId, seed, score, name } or null if the code is malformed. */
export function decodeChallenge(code) {
  const parts = String(code ?? '').trim().split('~');
  if (parts.length < 3 || parts.length > 4) return null;
  const [gameId, seedText, scoreText, nameText = ''] = parts;
  if (!/^[\w-]+$/.test(gameId) || !/^[0-9a-z]{1,7}$/.test(seedText) || !/^\d{1,4}$/.test(scoreText)) return null;
  const seed = parseInt(seedText, 36);
  if (seed > 0xffffffff) return null;
  let name;
  try {
    name = cleanName(decodeURIComponent(nameText).replace(/_/g, ' '));
  } catch {
    return null;
  }
  return { gameId, seed, score: Number(scoreText), name: name || 'A friend' };
}

/** Full link to a challenge, built on wherever the app is being served. */
export const challengeLink = (code, base) => `${base}#/challenge/${code}`;

/** Links only reach friends when the app is online, not on this computer. */
export const isLocalAddress = (hostname) => /^(localhost|127\.|0\.0\.0\.0|\[::1\]|$)/.test(hostname);
