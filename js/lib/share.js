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
export function resultText({ game, score, name, rival, link, code }) {
  const lines = [`Mindcase · ${game.name}`];
  if (rival) lines.push(`${bar(points(game, rival.score))} ${rival.name} · ${formatScore(game, rival.score)}`);
  lines.push(`${bar(points(game, score))} ${name || 'Me'} · ${formatScore(game, score)}`);
  if (link) lines.push(`Same case, your turn: ${link}`);
  else if (code) lines.push(`Same case, your turn: open Mindcase and enter ${code}`);
  return lines.join('\n');
}

// ---- Challenge codes ------------------------------------------------------
// "CC-7KQM-2XD-18-Ana_Lee": game tag, seed (7 characters in Crockford's
// base 32, no I, L, O or U, so it reads aloud and types without mix-ups),
// score, then the sender's name. Case doesn't matter, and O/I/L typed by
// mistake are read as 0/1/1. Older codes ("digit-span~kf12az~9~Sam") still open.

const NAME_MAX = 24;
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const cleanName = (name) =>
  String(name ?? '')
    .replace(/[~%#/?\s_]+/g, ' ')
    .trim()
    .slice(0, NAME_MAX);

function seedText(seed) {
  let n = seed >>> 0;
  let out = '';
  for (let i = 0; i < 7; i++) {
    out = B32[n % 32] + out;
    n = Math.floor(n / 32);
  }
  return out;
}

function seedValue(text) {
  const clean = text.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1');
  let n = 0;
  for (const ch of clean) {
    const d = B32.indexOf(ch);
    if (d < 0) return null;
    n = n * 32 + d;
  }
  return n <= 0xffffffff ? n : null;
}

/** The code's parts, for display: ['CC', '7KQM', '2XD', '18'] (+ name). */
export function challengeParts({ tag, seed, score }) {
  const s = seedText(seed);
  return [tag.toUpperCase(), s.slice(0, 4), s.slice(4), String(score)];
}

export function encodeChallenge({ tag, seed, score, name }) {
  const who = cleanName(name).replace(/ /g, '_');
  return [...challengeParts({ tag, seed, score }), ...(who ? [who] : [])].join('-');
}

/**
 * Returns { tag, seed, score, name } (or, for an old code, { gameId, … }),
 * or null if the code is malformed.
 */
export function decodeChallenge(code) {
  let text = String(code ?? '').trim();
  try {
    text = decodeURIComponent(text);
  } catch {
    return null;
  }
  if (text.includes('~')) return decodeOld(text);
  const [tag, s1, s2, scoreText, ...rest] = text.split('-');
  if (!tag || !/^[a-z]{2}$/i.test(tag) || !/^\w{4}$/.test(s1 ?? '') || !/^\w{3}$/.test(s2 ?? '') || !/^\d{1,4}$/.test(scoreText ?? '')) return null;
  const seed = seedValue(s1 + s2);
  if (seed === null) return null;
  const name = cleanName(rest.join('-').replace(/_/g, ' '));
  return { tag: tag.toUpperCase(), seed, score: Number(scoreText), name: name || 'A friend' };
}

function decodeOld(text) {
  const parts = text.split('~');
  if (parts.length < 3 || parts.length > 4) return null;
  const [gameId, seedText36, scoreText, nameText = ''] = parts;
  if (!/^[\w-]+$/.test(gameId) || !/^[0-9a-z]{1,7}$/.test(seedText36) || !/^\d{1,4}$/.test(scoreText)) return null;
  const seed = parseInt(seedText36, 36);
  if (seed > 0xffffffff) return null;
  const name = cleanName(nameText.replace(/_/g, ' '));
  return { gameId, seed, score: Number(scoreText), name: name || 'A friend' };
}

/** Full link to a challenge, built on wherever the app is being served. */
export const challengeLink = (code, base) => `${base}#/c/${encodeURI(code)}`;

/** Pulls the code out of a pasted link, or returns the text as it is. */
export const codeFromText = (text) => String(text ?? '').trim().split(/#\/(?:c|challenge)\//).pop();

/** Links only reach friends when the app is online, not on this computer. */
export const isLocalAddress = (hostname) => /^(localhost|127\.|0\.0\.0\.0|\[::1\]|$)/.test(hostname);
