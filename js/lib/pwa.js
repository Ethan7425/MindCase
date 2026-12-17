// Installing Mindcase as an app, and keeping it working offline.
//
// registerWorker() starts the service worker (sw.js), except on localhost,
// where you're editing files and always want the latest copy. installPanel()
// is the "Install on your phone" box on the Settings page: a real Install
// button where the browser offers one (Chrome, Edge, Android), the Share ›
// Add to Home Screen steps on iPhone and iPad, and "Installed" once it is.

import { el } from './ui.js';

const LOCAL = ['localhost', '127.0.0.1', '[::1]', ''];

let installEvent = null; // the browser's deferred install prompt, if any
const listeners = new Set();
const changed = () => listeners.forEach((fn) => fn());

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// iPadOS reports itself as a Mac; touch points tell them apart.
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function registerWorker() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // keep it for our button rather than a banner
    installEvent = event;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    changed();
  });

  if (!('serviceWorker' in navigator)) return;
  if (location.protocol === 'file:' || LOCAL.includes(location.hostname)) {
    // Local testing: no offline copy, and drop one left by an earlier run.
    navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => r.unregister()));
    return;
  }

  const hadWorker = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // A new version took over. First installs don't need a reload.
    if (hadWorker) showUpdateNote();
  });
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // Offline play is a bonus; the app works without it.
  });
}

function showUpdateNote() {
  if (document.querySelector('.app-note')) return;
  const note = el(
    'div',
    { class: 'app-note', role: 'status' },
    el('span', {}, 'A new edition of Mindcase is on file.'),
    el('button', { type: 'button', class: 'btn', onclick: () => location.reload() }, 'Reload'),
    el('button', { type: 'button', class: 'link', 'aria-label': 'Dismiss', onclick: () => note.remove() }, 'Later')
  );
  document.body.append(note);
}

/** The Settings box. It re-renders itself when the install state changes. */
export function installPanel() {
  const panel = el('section', { class: 'panel install-panel', 'aria-labelledby': 'install-title' });

  const fill = () => {
    if (!panel.isConnected && panel.childElementCount) {
      listeners.delete(fill);
      return;
    }
    const offline = el('p', { class: 'muted' }, 'Once installed it opens like an app and works with no connection.');
    let body;
    if (isStandalone()) {
      body = [el('p', {}, 'Installed. You’re running Mindcase as an app, and it works offline.')];
    } else if (installEvent) {
      body = [
        offline,
        el('button', {
          type: 'button',
          class: 'btn',
          onclick: async () => {
            const event = installEvent;
            installEvent = null;
            event.prompt();
            await event.userChoice.catch(() => null);
            changed();
          },
        }, 'Install Mindcase'),
      ];
    } else if (isApple()) {
      body = [
        offline,
        el('ol', { class: 'install-steps' },
          el('li', {}, 'Open this page in Safari.'),
          el('li', {}, 'Tap the Share button (the square with an arrow).'),
          el('li', {}, 'Choose ', el('strong', {}, 'Add to Home Screen'), ', then Add.')
        ),
      ];
    } else {
      body = [
        offline,
        el('p', {}, 'In your browser’s menu, choose ', el('strong', {}, 'Install app'), ' or ', el('strong', {}, 'Add to Home screen'), '.'),
      ];
    }
    panel.replaceChildren(el('h2', { id: 'install-title' }, 'Install on your phone'), ...body);
  };

  fill();
  listeners.add(fill);
  return panel;
}
