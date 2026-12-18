// App-wide preferences, validated with the same schema rules as game settings.

import { resolveSettings } from './settings.js';
import { getPrefs } from '../storage.js';

// The themes. Each is a block of colour variables in style.css under
// [data-theme='<value>']; `note` is the line under its sample on Settings.
// 'auto' is not a theme of its own: it follows the device (night or day).
export const THEMES = [
  { value: 'auto', label: 'Match this device', note: 'Night office or Daylight, as your device is set' },
  { value: 'night', label: 'Night office', note: 'Dark, warm lamp light' },
  { value: 'day', label: 'Daylight', note: 'Light, paper and ink' },
  { value: 'lab', label: 'Forensic lab', note: 'Dark, cold steel and teal' },
  { value: 'ledger', label: 'Card room', note: 'Dark, green baize and brass' },
  { value: 'carbon', label: 'Carbon copy', note: 'Black and white, highest contrast' },
  { value: 'notes', label: 'Case notes', note: 'Light, legal pad and blue ink' },
];

export const PREFS_SCHEMA = [
  {
    key: 'theme',
    label: 'Theme',
    type: 'select',
    display: 'swatches',
    default: 'night',
    options: THEMES.map(({ value, label }) => ({ value, label })),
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

const lightDevice = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches;

/** The theme actually shown: 'auto' becomes night or day. */
export const resolveTheme = (theme, light = lightDevice()) => (theme === 'auto' ? (light ? 'day' : 'night') : theme);

let watching = false;

/** Put the preferences on <html> so CSS can follow them. */
export function applyPrefs() {
  const { theme } = currentPrefs();
  const root = document.documentElement;
  root.dataset.theme = resolveTheme(theme);
  // The phone's status bar and app switcher follow the page colour.
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  // "Match this device": follow the device when it switches (e.g. at sunset).
  if (!watching && typeof matchMedia === 'function') {
    watching = true;
    matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => {
      if (currentPrefs().theme === 'auto') applyPrefs();
    });
  }
}
