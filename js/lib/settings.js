// Settings validation: turns whatever is stored into values a game can trust.
// The core (`resolveSettings`) is pure so it can be tested in Node.

import { getSettings } from '../storage.js';

/** Defaults for a game, straight from its schema. */
export function defaultSettings(game) {
  const out = {};
  for (const field of game.settings ?? []) out[field.key] = field.default;
  return out;
}

/** Validate one value against its schema field. */
export function coerceField(field, value) {
  if (value === undefined) return field.default;
  switch (field.type) {
    case 'number': {
      const n = Number(value);
      if (value === '' || value === null || Number.isNaN(n)) return field.default;
      // Integer-stepped fields (lengths, counts, ms) get whole numbers.
      let clamped = Number.isInteger(field.step ?? 1) ? Math.round(n) : n;
      if (field.min != null) clamped = Math.max(field.min, clamped);
      if (field.max != null) clamped = Math.min(field.max, clamped);
      return clamped;
    }
    case 'toggle':
      // Stored values may be strings from older forms; "false" should be false.
      if (value === 'false') return false;
      return Boolean(value);
    case 'select': {
      const ok = (field.options ?? []).some((o) => o.value === value);
      return ok ? value : field.default;
    }
    default:
      return value;
  }
}

/** Defaults, overlaid with stored values, each one validated. Pure. */
export function resolveSettings(schema, stored = {}) {
  const out = {};
  for (const field of schema ?? []) out[field.key] = coerceField(field, stored?.[field.key]);
  return out;
}

/** The settings a game will actually use right now. */
export function currentSettings(game) {
  return resolveSettings(game.settings, getSettings(game.id));
}
