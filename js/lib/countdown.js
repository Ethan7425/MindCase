// A ticking clock to the next daily case: 05:12:33.
// It stops by itself once its page is gone, and when the day turns over it
// re-renders the page, so the new case appears without a reload.

import { el } from './ui.js';
import { clockParts, dayKey } from './daily.js';

const pad = (n) => String(n).padStart(2, '0');

export function liveCountdown() {
  const units = ['h', 'm', 's'].map((u) => el('span', { class: 'cd-unit' }, el('span', { class: 'cd-num' }), el('span', { class: 'cd-label' }, u)));
  const node = el('span', { class: 'countdown', role: 'timer' }, units);
  const day = dayKey();
  let seen = false;

  const paint = () => {
    const parts = clockParts();
    parts.forEach((n, i) => (units[i].firstChild.textContent = pad(n)));
    node.setAttribute('aria-label', `${parts[0]} hours ${parts[1]} minutes until the next case`);
  };
  paint();

  const timer = setInterval(() => {
    if (!node.isConnected) {
      if (seen) clearInterval(timer); // its page was left
      return;
    }
    seen = true;
    if (dayKey() !== day) {
      clearInterval(timer);
      window.dispatchEvent(new HashChangeEvent('hashchange')); // re-render: a new case is open
      return;
    }
    paint();
  }, 1000);
  return node;
}
