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
  {
    key: 'sound',
    label: 'Sound',
    type: 'select',
    default: 'normal',
    options: [
      { value: 'normal', label: 'On' },
      { value: 'quiet', label: 'Quiet' },
      { value: 'off', label: 'Off' },
    ],
  },
];

export const currentPrefs = () => resolveSettings(PREFS_SCHEMA, getPrefs());

/** Put the preferences on <html> so CSS can follow them. */
export function applyPrefs() {
  document.documentElement.dataset.theme = currentPrefs().theme;
}
