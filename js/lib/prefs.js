// App-wide preferences, validated with the same schema rules as game settings.

import { resolveSettings } from './settings.js';
import { getPrefs } from '../storage.js';

export const PREFS_SCHEMA = [
  {
    key: 'theme',
    label: 'Theme',
    type: 'select',
    default: 'night',
    options: [
      { value: 'night', label: 'Night office (dark)' },
      { value: 'day', label: 'Daylight (light)' },
    ],
  },
];

export const currentPrefs = () => resolveSettings(PREFS_SCHEMA, getPrefs());

/** Put the preferences on <html> so CSS can follow them. */
export function applyPrefs() {
  document.documentElement.dataset.theme = currentPrefs().theme;
}
