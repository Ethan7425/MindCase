// Settings page, generated from each game's `settings` schema.
//
// The page is a list of "section" objects:
//   { id, title, label?, description, schema, load(), save(values), reset() }
// load() must return validated values (what the game will actually use).
// One section is app-wide (appearance); the rest come from the games.

import { el, add, mount } from '../lib/ui.js';
import { games, caseNumber } from '../games/index.js';
import { currentSettings, resolveSettings } from '../lib/settings.js';
import { setSettings, resetSettings, setPrefs, resetPrefs } from '../storage.js';
import { PREFS_SCHEMA, THEMES, currentPrefs, applyPrefs } from '../lib/prefs.js';
import { installPanel } from '../lib/pwa.js';
import { levelSwitch, presetSettings } from '../lib/presets.js';

function gameSection(game) {
  return {
    id: game.id,
    game,
    title: game.name,
    label: `No. ${caseNumber(game)}`,
    description: game.description,
    schema: game.settings ?? [],
    load: () => currentSettings(game),
    save: (values) => setSettings(game.id, values),
    reset: () => resetSettings(game.id),
  };
}

const appearanceSection = {
  id: 'appearance',
  title: 'Appearance & sound',
  description: 'How the whole app looks and sounds. Changes apply and are kept straight away. Sounds are made in your browser as you play: typewriter keys, cards on felt, a camera shutter, cars going by.',
  instant: true,
  schema: PREFS_SCHEMA,
  load: currentPrefs,
  save: (values) => {
    const ok = setPrefs(values);
    applyPrefs();
    return ok;
  },
  reset: () => {
    resetPrefs();
    applyPrefs();
  },
};

export function render(view, [focusId] = []) {
  const sections = [appearanceSection, ...games.map(gameSection)];

  // Index buttons scroll rather than link: in-page anchors would fight the hash router.
  const index = el(
    'nav',
    { class: 'settings-index', 'aria-label': 'Sections' },
    el(
      'ol',
      {},
      sections.map((section) =>
        el(
          'li',
          {},
          el(
            'button',
            { type: 'button', class: 'index-link', onclick: () => scrollToSection(section.id) },
            section.label ? el('span', { class: 'mono' }, section.label) : null,
            section.title
          )
        )
      )
    )
  );

  add(view,
    el(
      'section',
      { class: 'page-head' },
      el('h1', {}, 'Settings'),
      el('p', { class: 'muted' }, 'Game settings apply to practice. The daily case and challenges always use the standard settings, so scores stay comparable.')
    ),
    el('div', { class: 'settings-layout' }, index, el('div', { class: 'settings-forms' }, sections.map(renderSection))),
    installPanel()
  );

  if (focusId) requestAnimationFrame(() => scrollToSection(focusId));
}

function scrollToSection(id) {
  const target = document.getElementById(`section-${id}`);
  if (!target) return;
  target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  target.querySelector('input, select')?.focus({ preventScroll: true });
}

function renderSection(section) {
  const status = el('p', { class: 'status', role: 'status' });
  const controls = section.schema.map((field) => fieldControl(section.id, field));
  const form = el(
    'form',
    { class: 'settings-form', novalidate: true },
    el('div', { class: 'fields' }, controls.map((c) => c.row)),
    el(
      'div',
      { class: 'actions' },
      el('button', { class: 'btn', type: 'submit', hidden: Boolean(section.instant) }, 'Save'),
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: onReset }, 'Reset to defaults'),
      status
    )
  );

  // Easy / Standard / Hard above a game's fields; it follows hand edits too.
  const levelHost = section.game ? el('div', { class: 'level-host' }) : null;
  const drawLevel = () =>
    levelHost &&
    mount(
      levelHost,
      levelSwitch(section.game, section.load(), (level) => {
        if (level === 'standard') section.reset();
        else section.save(presetSettings(section.game, level));
        fill(section.load());
        drawLevel();
        levelHost.querySelector(`[data-level="${level}"]`)?.focus({ preventScroll: true });
        flash(status, 'Saved', 'ok');
      })
    );

  const fill = (values) => controls.forEach((c) => c.set(values[c.field.key]));
  fill(section.load());
  drawLevel();

  // Instant sections (appearance) save on every change: no Save button.
  if (section.instant) form.addEventListener('change', () => form.requestSubmit());

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = {};
    controls.forEach((c) => (raw[c.field.key] = c.get()));
    // Store validated values, then re-read so the form shows what the game uses.
    const ok = section.save(resolveSettings(section.schema, raw));
    const shown = section.load();
    fill(shown);
    drawLevel();
    const adjusted = controls.some((c) => c.field.type === 'number' && Number(raw[c.field.key]) !== shown[c.field.key]);
    if (!ok) flash(status, 'Could not save (storage unavailable).', 'bad');
    else flash(status, adjusted ? 'Saved. Some values were adjusted to the allowed range.' : 'Saved', 'ok');
  });

  function onReset() {
    section.reset();
    fill(section.load());
    drawLevel();
    flash(status, 'Defaults restored', 'ok');
  }

  return el(
    'section',
    { class: 'panel settings-section', id: `section-${section.id}`, 'aria-labelledby': `s-${section.id}` },
    section.label ? el('p', { class: 'file-label mono' }, section.label) : null,
    el('h2', { id: `s-${section.id}` }, section.title),
    section.description ? el('p', { class: 'muted' }, section.description) : null,
    levelHost,
    form
  );
}

// Build one labelled control. Returns { field, row, get(), set(value) }.
function fieldControl(sectionId, field) {
  const id = `f-${sectionId}-${field.key}`;
  let input;
  let get;
  let set;

  if (field.type === 'toggle') {
    input = el('input', { id, type: 'checkbox' });
    get = () => input.checked;
    set = (v) => (input.checked = Boolean(v));
    const row = el('div', { class: 'field field-toggle' }, input, el('label', { for: id }, field.label));
    return { field, row, get, set };
  }

  if (field.display === 'swatches') return swatchControl(id, field);

  if (field.type === 'select') {
    input = el(
      'select',
      { id },
      field.options.map((o) => el('option', { value: String(o.value) }, o.label))
    );
    // Option values in the DOM are strings; map back to the schema value.
    get = () => field.options.find((o) => String(o.value) === input.value)?.value ?? input.value;
    set = (v) => (input.value = String(v));
  } else {
    input = el('input', {
      id,
      type: 'number',
      inputmode: 'numeric',
      min: field.min,
      max: field.max,
      step: field.step ?? 1,
    });
    get = () => input.value;
    set = (v) => (input.value = String(v));
  }

  const hint = field.type === 'number' ? el('span', { class: 'hint mono' }, `${field.min}–${field.max}`) : null;
  const row = el('div', { class: 'field' }, el('label', { for: id }, field.label), input, hint);
  return { field, row, get, set };
}

// A radio group of theme samples: each sample wears its own theme's colours
// (the CSS theme blocks apply to any element with data-theme).
function swatchControl(id, field) {
  const notes = Object.fromEntries(THEMES.map((t) => [t.value, t.note]));
  const sample = (theme) =>
    el(
      'span',
      { class: 'theme-sample', dataset: { theme }, 'aria-hidden': 'true' },
      el('span', { class: 'ts-top' }, el('span', { class: 'ts-brand' }), el('span', { class: 'ts-nav' })),
      el('span', { class: 'ts-folder' }),
      el('span', { class: 'ts-panel' }, el('span', { class: 'ts-line' }), el('span', { class: 'ts-line short' }), el('span', { class: 'ts-btn' }))
    );
  const radios = field.options.map((o) =>
    el('input', { type: 'radio', name: id, value: o.value, id: `${id}-${o.value}`, class: 'sr-only' })
  );
  const cards = field.options.map((o, i) =>
    el(
      'label',
      { class: 'theme-card', for: `${id}-${o.value}` },
      radios[i],
      o.value === 'auto' ? el('span', { class: 'theme-split' }, sample('night'), sample('day')) : sample(o.value),
      el('span', { class: 'theme-name' }, o.label),
      el('span', { class: 'theme-note' }, notes[o.value] ?? '')
    )
  );
  const row = el(
    'fieldset',
    { class: 'field field-swatches' },
    el('legend', {}, field.label),
    el('div', { class: 'theme-cards' }, cards)
  );
  return {
    field,
    row,
    get: () => radios.find((r) => r.checked)?.value ?? field.default,
    set: (v) => radios.forEach((r) => (r.checked = r.value === String(v))),
  };
}

function flash(node, text, kind) {
  node.textContent = text;
  node.className = `status ${kind}`;
  clearTimeout(node._timer);
  node._timer = setTimeout(() => (node.textContent = ''), 4000);
}
