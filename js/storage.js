// storage.js — the ONLY module that touches localStorage.
// Everything is namespaced under PREFIX so clearAll() can remove exactly
// what this app wrote and nothing else.

const PREFIX = 'mindcase:v1:';
const MAX_SESSIONS = 1000;

// Some browsers (private mode, disabled storage) throw on mere access.
function store() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function read(key, fallback) {
  try {
    const raw = store()?.getItem(PREFIX + key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[storage] could not read "${key}", using fallback`, err);
    return fallback;
  }
}

// Returns true on success, false on failure (quota exceeded, storage disabled).
function write(key, value) {
  try {
    const s = store();
    if (!s) return false;
    s.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn(`[storage] could not write "${key}"`, err);
    return false;
  }
}

function remove(key) {
  try {
    store()?.removeItem(PREFIX + key);
  } catch {
    /* nothing useful to do */
  }
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// ---- Settings (raw, unvalidated; see lib/settings.js for validation) ----

export function getSettings(gameId) {
  const v = read(`settings:${gameId}`, {});
  return isPlainObject(v) ? v : {};
}

export function setSettings(gameId, values) {
  return write(`settings:${gameId}`, values);
}

export function resetSettings(gameId) {
  remove(`settings:${gameId}`);
}

// ---- Sessions ----

export function getSessions() {
  const v = read('sessions', []);
  return Array.isArray(v) ? v : [];
}

export function addSession(session) {
  const sessions = getSessions();
  sessions.push(session);
  // Drop the oldest entries once the cap is exceeded.
  const trimmed = sessions.length > MAX_SESSIONS ? sessions.slice(-MAX_SESSIONS) : sessions;
  return write('sessions', trimmed);
}

/** Replace every session at once (restoring a backup). */
export function setSessions(sessions) {
  return write('sessions', sessions.slice(-MAX_SESSIONS));
}

export function bestScore(gameId) {
  let best = null;
  for (const s of getSessions()) {
    if (s.gameId !== gameId || typeof s.score !== 'number') continue;
    if (best === null || s.score > best) best = s.score;
  }
  return best;
}

// ---- Profile ----

export function getProfile() {
  const v = read('profile', {});
  return isPlainObject(v) ? v : {};
}

export function setProfile(profile) {
  return write('profile', profile);
}

// ---- App preferences (appearance) ----

export function getPrefs() {
  const v = read('prefs', {});
  return isPlainObject(v) ? v : {};
}

export function setPrefs(prefs) {
  return write('prefs', prefs);
}

export function resetPrefs() {
  remove('prefs');
}

// ---- Everything ----

export function clearAll() {
  const s = store();
  if (!s) return;
  try {
    // Collect first: removing while iterating shifts the indexes.
    const keys = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && k.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => s.removeItem(k));
  } catch (err) {
    console.warn('[storage] clearAll failed', err);
  }
}
