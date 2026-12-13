// Small DOM and randomness helpers shared by pages and games.
// Randomness goes through lib/random.js so seeded runs are repeatable.

import { random } from './random.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Create an HTML element.
 *   el('button', { class: 'btn', onclick: fn }, 'Start')
 * - on* functions become event listeners
 * - class, text, dataset and style (object, custom properties allowed) are special
 * - non-string values for known properties (checked, disabled, hidden…) are set as properties
 * - everything else becomes an attribute; null/false skip it
 * Children may be strings, numbers, nodes, arrays, or null.
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value == null || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'class') {
      node.className = value;
    } else if (key === 'text') {
      node.textContent = value;
    } else if (key === 'dataset') {
      Object.assign(node.dataset, value);
    } else if (key === 'style' && typeof value === 'object') {
      for (const [prop, v] of Object.entries(value)) node.style.setProperty(prop, String(v));
    } else if (key in node && typeof value !== 'string') {
      node[key] = value;
    } else {
      node.setAttribute(key, value === true ? '' : String(value));
    }
  }
  append(node, children);
  return node;
}

/**
 * Create an SVG element. All attributes are set as attributes.
 *   svg('circle', { cx: 50, cy: 50, r: 10 })
 */
export function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value != null && value !== false) node.setAttribute(key, String(value));
  }
  append(node, children);
  return node;
}

/**
 * Replace a node's children. Unlike the native replaceChildren(), null,
 * false and arrays are handled like el() children (native would print "null").
 */
export function mount(node, ...children) {
  node.replaceChildren();
  append(node, children);
  return node;
}

/** Append children with the same rules as el(). */
export function add(node, ...children) {
  append(node, children);
  return node;
}

function append(node, children) {
  for (const child of children) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) append(node, child);
    else node.append(child instanceof Node ? child : String(child));
  }
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Resolve after `ms`, or sooner if the player presses the ready button.
export function untilReadyOr(button, ms) {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      button.hidden = true;
      button.removeEventListener('click', finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    button.hidden = false;
    button.addEventListener('click', finish);
  });
}

/** Integer in [min, max], inclusive. */
export const randInt = (min, max) => min + Math.floor(random() * (max - min + 1));

export const pick = (arr) => arr[Math.floor(random() * arr.length)];

/** range(3) -> [0, 1, 2] */
export const range = (n) => Array.from({ length: n }, (_, i) => i);

/** Fisher–Yates; returns a new array. */
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function formatDate(ts) {
  return new Date(ts).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Let the player toggle any of `buttons` on and off, then press `doneBtn`.
 * Resolves with the Set of marked indexes. Marked buttons get the `marked`
 * class and aria-pressed; everything is disabled again afterwards.
 */
export function collectMarks(buttons, doneBtn) {
  return new Promise((resolve) => {
    const marked = new Set();
    const handlers = buttons.map((button, i) => () => {
      if (marked.has(i)) marked.delete(i);
      else marked.add(i);
      button.classList.toggle('marked', marked.has(i));
      button.setAttribute('aria-pressed', String(marked.has(i)));
    });
    buttons.forEach((button, i) => {
      button.addEventListener('click', handlers[i]);
      button.setAttribute('aria-pressed', 'false');
      button.disabled = false;
    });
    doneBtn.hidden = false;
    doneBtn.addEventListener(
      'click',
      () => {
        buttons.forEach((button, i) => {
          button.removeEventListener('click', handlers[i]);
          button.disabled = true;
          button.classList.remove('marked');
          button.removeAttribute('aria-pressed');
        });
        doneBtn.hidden = true;
        resolve(marked);
      },
      { once: true }
    );
  });
}
