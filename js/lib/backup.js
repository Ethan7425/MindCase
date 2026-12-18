// Backups: moving your record between devices without a server.
//
// A backup is the export JSON: { app: 'mindcase', version: 1, exportedAt,
// profile, sessions, settings, prefs }. It travels as a file (download, or
// the phone's share sheet), or as text you can paste into a message to
// yourself: "MINDCASE1." + base64url(deflate(JSON)).
//
// Restoring merges and never deletes: runs are added (the same run twice is
// kept once), and your name, settings and appearance on the receiving
// device win; the backup only fills in what that device doesn't have yet.
// Everything here is pure or uses only web standards also in Node 18+,
// so it is tested in Node.

export const MAX_SESSIONS = 1000; // keep in step with storage.js
const TEXT_PREFIX = 'MINDCASE1.'; // compressed
const PLAIN_PREFIX = 'MINDCASE0.'; // for browsers without CompressionStream

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The backup object for the current state. */
export function makeBackup({ profile = {}, sessions = [], settings = {}, prefs = {} }, now = new Date()) {
  return { app: 'mindcase', version: 1, exportedAt: now.toISOString(), profile, sessions, settings, prefs };
}

/** Validate a decoded backup; throws an Error with a readable message. */
export function checkBackup(data) {
  if (!isObject(data) || data.app !== 'mindcase') throw new Error('This is not a Mindcase backup.');
  if (data.version !== 1) throw new Error('This backup comes from a newer version of Mindcase. Update this copy first.');
  const sessions = Array.isArray(data.sessions)
    ? data.sessions.filter((s) => isObject(s) && typeof s.gameId === 'string' && Number.isFinite(s.at) && Number.isFinite(s.score))
    : [];
  const settings = isObject(data.settings) ? Object.fromEntries(Object.entries(data.settings).filter(([, v]) => isObject(v))) : {};
  return {
    app: 'mindcase',
    version: 1,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null,
    profile: isObject(data.profile) ? data.profile : {},
    sessions,
    settings,
    prefs: isObject(data.prefs) ? data.prefs : {},
  };
}

const sessionKey = (s) => `${s.gameId}|${s.at}`;

/**
 * Merge a checked backup into the local state. Returns the new state plus
 * { added, already } run counts. Nothing local is removed or overwritten.
 */
export function mergeBackup(local, backup) {
  const have = new Set(local.sessions.map(sessionKey));
  const incoming = backup.sessions.filter((s) => !have.has(sessionKey(s)));
  // Oldest first, so "first daily attempt wins" still holds after a merge.
  const sessions = [...local.sessions, ...incoming].sort((a, b) => a.at - b.at).slice(-MAX_SESSIONS);
  const settings = { ...local.settings };
  for (const [id, values] of Object.entries(backup.settings)) if (!settings[id] || !Object.keys(settings[id]).length) settings[id] = values;
  return {
    profile: { ...backup.profile, ...Object.fromEntries(Object.entries(local.profile).filter(([, v]) => v !== '' && v != null)) },
    sessions,
    settings,
    prefs: Object.keys(local.prefs).length ? local.prefs : backup.prefs,
    added: incoming.length,
    already: backup.sessions.length - incoming.length,
  };
}

// ---- Text form ------------------------------------------------------------------

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

const pipe = async (bytes, transform) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(transform)).arrayBuffer());

/** The backup as one line of text, to paste anywhere. */
export async function backupToText(backup) {
  const bytes = new TextEncoder().encode(JSON.stringify(backup));
  if (typeof CompressionStream !== 'function') return PLAIN_PREFIX + toBase64Url(bytes);
  return TEXT_PREFIX + toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')));
}

/**
 * Read a backup from pasted text or a file's contents: the text form, or
 * the JSON of a backup file. Returns a checked backup; throws on nonsense.
 */
export async function readBackup(input) {
  const text = String(input ?? '').trim();
  let json;
  try {
    if (text.startsWith(TEXT_PREFIX)) {
      if (typeof DecompressionStream !== 'function') throw new Error('old browser');
      json = new TextDecoder().decode(await pipe(fromBase64Url(text.slice(TEXT_PREFIX.length).replace(/\s+/g, '')), new DecompressionStream('deflate-raw')));
    } else if (text.startsWith(PLAIN_PREFIX)) {
      json = new TextDecoder().decode(fromBase64Url(text.slice(PLAIN_PREFIX.length).replace(/\s+/g, '')));
    } else {
      json = text;
    }
    return checkBackup(JSON.parse(json));
  } catch (err) {
    if (err instanceof Error && /Mindcase/.test(err.message)) throw err;
    throw new Error('That isn’t a complete backup. Copy all of it, from MINDCASE1. to the very end.');
  }
}
