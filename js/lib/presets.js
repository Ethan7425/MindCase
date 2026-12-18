// Difficulty presets: Easy, Standard and Hard for every game.
//
// A game lists its presets as overrides of its defaults:
//   presets: { easy: { msPerDigit: 1000 }, hard: { msPerDigit: 550 } }
// Standard is always the defaults (what the daily case and challenges use).
// Anything else the player sets by hand reads as "Custom".
// Pure, so tested in Node.

import { resolveSettings } from './settings.js';
import { el } from './ui.js';

export const LEVELS = [
  { id: 'easy', label: 'Easy' },
  { id: 'standard', label: 'Standard' },
  { id: 'hard', label: 'Hard' },
];

/** The full, validated settings of one preset. */
export const presetSettings = (game, level) => resolveSettings(game.settings, level === 'standard' ? {} : (game.presets?.[level] ?? {}));

/** The level a saved run was played at. Daily and challenge runs are always Standard. */
export function runLevel(game, session) {
  if (session.mode === 'daily' || session.mode === 'challenge') return 'standard';
  return session.level ?? currentLevel(game, resolveSettings(game.settings, session.settings ?? {}));
}

/**
 * Runs compare only with runs played the same way: same level, or for
 * Custom, exactly the same settings. Returns a key; equal keys compare.
 */
export function conditionsOf(game, session) {
  const level = runLevel(game, session);
  return level === 'custom' ? `custom:${JSON.stringify(resolveSettings(game.settings, session.settings ?? {}))}` : level;
}

/** "Easy", "Standard", "Hard" or "Custom". */
export const levelLabel = (id) => LEVELS.find((l) => l.id === id)?.label ?? 'Custom';

/** Which preset these settings are, or 'custom'. */
export function currentLevel(game, settings) {
  const same = (a) => (game.settings ?? []).every((f) => a[f.key] === settings[f.key]);
  return LEVELS.find((l) => same(presetSettings(game, l.id)))?.id ?? 'custom';
}

/**
 * Easy / Standard / Hard as a row of toggle buttons (Custom shows as a
 * fourth, inactive one when the settings match no preset).
 * onPick(levelId) is called when the player picks one.
 */
export function levelSwitch(game, settings, onPick, label = 'Difficulty') {
  const now = currentLevel(game, settings);
  return el(
    'div',
    { class: 'level-switch', role: 'group', 'aria-label': label },
    el('span', { class: 'level-label mono' }, label),
    el(
      'div',
      { class: 'level-buttons' },
      LEVELS.map((l) =>
        el('button', { type: 'button', class: 'level-btn', 'aria-pressed': String(now === l.id), dataset: { level: l.id }, onclick: () => now !== l.id && onPick(l.id) }, l.label)
      ),
      now === 'custom' ? el('span', { class: 'level-btn custom', 'aria-current': 'true' }, 'Custom') : null
    )
  );
}
