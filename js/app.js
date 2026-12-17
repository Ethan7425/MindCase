// Hash router + nav highlighting.
// Each route names a render(view, params) function. Rendering a new page
// replaces the view's children, which also detaches any running game stage.

import * as home from './pages/home.js';
import * as play from './pages/play.js';
import * as daily from './pages/daily.js';
import * as howto from './pages/howto.js';
import * as settings from './pages/settings.js';
import * as profile from './pages/profile.js';
import { applyPrefs } from './lib/prefs.js';
import { initSound } from './lib/sound.js';
import { registerWorker } from './lib/pwa.js';

const routes = [
  { pattern: /^\/$/, render: home.render, nav: 'home' },
  { pattern: /^\/daily$/, render: daily.render, nav: 'home' },
  { pattern: /^\/daily\/([\w-]+)$/, render: play.renderDaily, nav: 'home' },
  { pattern: /^\/c\/([^/]+)$/, render: play.renderChallenge, nav: 'home' },
  { pattern: /^\/challenge\/([^/]+)$/, render: play.renderChallenge, nav: 'home' }, // older links
  { pattern: /^\/play\/([\w-]+)$/, render: play.render, nav: 'home' },
  { pattern: /^\/how$/, render: howto.render, nav: 'how' },
  { pattern: /^\/settings(?:\/([\w-]+))?$/, render: settings.render, nav: 'settings' },
  { pattern: /^\/profile$/, render: profile.render, nav: 'profile' },
];

function currentPath() {
  const path = location.hash.replace(/^#/, '');
  return path || '/';
}

function router() {
  const path = currentPath();
  const view = document.getElementById('view');

  for (const route of routes) {
    const match = path.match(route.pattern);
    if (!match) continue;
    highlightNav(route.nav);
    view.replaceChildren();
    document.body.classList.remove('playing'); // a game sets it again when it starts
    window.scrollTo(0, 0);
    // render may itself redirect (e.g. unknown game id); that's fine.
    route.render(view, match.slice(1));
    return;
  }
  // Unknown route: redirect home. replace() avoids a bad history entry.
  location.replace('#/');
}

function highlightNav(name) {
  document.querySelectorAll('[data-nav]').forEach((link) => {
    const active = link.dataset.nav === name;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

applyPrefs();
initSound();
registerWorker();
// No zooming, like an app. iOS Safari ignores user-scalable=no for pinches,
// so its gesture events are cancelled too.
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
window.addEventListener('hashchange', router);
router();
// Tells the boot check in index.html that the module app started.
document.documentElement.dataset.ready = '1';
