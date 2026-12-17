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
  const { theme } = currentPrefs();
  document.documentElement.dataset.theme = theme;
  // The phone's status bar and app switcher follow the page colour (--bg).
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'day' ? '#ebe5d8' : '#0f0d0b');
}
