// Sound. Every effect is synthesised on the spot with the Web Audio API:
// no audio files, nothing downloaded. Each cue is built like a foley sound,
// from layers (a noise transient for the attack, a pitched body that bends
// down as it rings, a filtered tail), then sent through a small synthetic
// room so it sits in a space instead of buzzing straight out of the speaker.
// Every hit is varied a little (pitch, level, timing) so repeats never sound
// like the same sample.
//
//   sfx('card')                  play a cue now
//   sfx('car', { ms: 2600 })     some cues take options
//
// The level comes from Settings › Appearance & sound (off / quiet / normal).

import { currentPrefs } from './prefs.js';
import { getPrefs, setPrefs } from '../storage.js';

const LEVELS = { off: 0, quiet: 0.35, normal: 0.75 };

let ctx = null;
let master = null;
let roomSend = null;
let noiseBuffer = null;

function engine() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();

    // Gentle glue so stacked layers never clip.
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -14;
    glue.ratio.value = 3;
    glue.attack.value = 0.003;
    glue.release.value = 0.12;
    glue.connect(ctx.destination);

    master = ctx.createGain();
    master.connect(glue);

    // A small, slightly dark room: decaying stereo noise as the impulse.
    const room = ctx.createConvolver();
    room.buffer = impulse(0.45, 3.2);
    const roomTone = ctx.createBiquadFilter();
    roomTone.type = 'lowpass';
    roomTone.frequency.value = 3800;
    roomSend = ctx.createGain();
    roomSend.gain.value = 0.22;
    roomSend.connect(room).connect(roomTone).connect(master);

    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function impulse(seconds, decay) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay;
  }
  return buffer;
}

// ---- Building blocks -----------------------------------------------------------

// Small random spread, so no two hits are identical. (Plain Math.random on
// purpose: sound must never consume the seeded game randomness.)
const vary = (amount) => 1 + (Math.random() * 2 - 1) * amount;

// Where a layer goes: its own level, a stereo position, and how much room.
function output(gain, pan = 0, wet = 1) {
  const level = ctx.createGain();
  level.gain.value = gain;
  const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (panner) {
    panner.pan.value = pan;
    level.connect(panner);
  }
  const tail = panner ?? level;
  tail.connect(master);
  if (wet) {
    const send = ctx.createGain();
    send.gain.value = wet;
    tail.connect(send).connect(roomSend);
  }
  return { input: level, panner };
}

// An envelope on a gain param: fast attack, exponential decay.
function envelope(param, t, peak, attack, decay) {
  param.setValueAtTime(0.0001, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

/** A pitched layer. bend: the pitch it glides to over the decay. */
function tone(t, { freq, type = 'sine', gain = 0.3, attack = 0.002, decay = 0.2, bend = null, pan = 0, wet = 1 }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (bend) osc.frequency.exponentialRampToValueAtTime(bend, t + attack + decay);
  const amp = ctx.createGain();
  envelope(amp.gain, t, 1, attack, decay);
  osc.connect(amp).connect(output(gain, pan, wet).input);
  osc.start(t);
  osc.stop(t + attack + decay + 0.05);
}

/** A filtered-noise layer. sweep: the filter frequency it moves to. */
function noise(t, { filter = 'bandpass', freq = 1000, q = 1, gain = 0.3, attack = 0.001, decay = 0.05, sweep = null, pan = 0, wet = 1 }) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + attack + decay);
  f.Q.value = q;
  const amp = ctx.createGain();
  envelope(amp.gain, t, 1, attack, decay);
  src.connect(f).connect(amp).connect(output(gain, pan, wet).input);
  src.start(t, Math.random() * 0.5);
  src.stop(t + attack + decay + 0.05);
}

// ---- The cues -------------------------------------------------------------------

const CUES = {
  // A typewriter key: felt thock, a dry clack, a faint ring of the typebar.
  key(t) {
    const p = vary(0.07);
    tone(t, { freq: 170 * p, bend: 85 * p, gain: 0.32, decay: 0.05, wet: 0.4 });
    noise(t, { freq: 3300 * p, q: 1.4, gain: 0.32, decay: 0.022, wet: 0.5 });
    noise(t + 0.004, { filter: 'highpass', freq: 6000, gain: 0.08, decay: 0.012, wet: 0.2 });
    tone(t + 0.003, { freq: 2350 * p, type: 'triangle', gain: 0.025, decay: 0.07 });
  },

  // A typebar striking paper on the platen: heavier than a key.
  strike(t) {
    const p = vary(0.05);
    noise(t, { filter: 'lowpass', freq: 2400 * p, gain: 0.55, decay: 0.045 });
    tone(t, { freq: 128 * p, bend: 62, gain: 0.5, decay: 0.09 });
    tone(t + 0.002, { freq: 1810 * p, type: 'triangle', gain: 0.03, decay: 0.12 });
    tone(t + 0.002, { freq: 2740 * p, gain: 0.02, decay: 0.09 });
  },

  // A soft woodblock when a tile lights up.
  tile(t) {
    const p = vary(0.025);
    tone(t, { freq: 760 * p, gain: 0.22, decay: 0.11 });
    tone(t, { freq: 1290 * p, gain: 0.08, decay: 0.06 });
    noise(t, { freq: 2100, q: 3, gain: 0.08, decay: 0.012 });
  },

  // A fingertip on a felt-covered tile.
  press(t) {
    const p = vary(0.08);
    noise(t, { filter: 'lowpass', freq: 1100 * p, gain: 0.3, decay: 0.03, wet: 0.3 });
    tone(t, { freq: 290 * p, bend: 190, gain: 0.16, decay: 0.045, wet: 0.3 });
  },

  // A card flicked off the deck, then landing on felt.
  card(t) {
    const p = vary(0.08);
    noise(t, { freq: 5200 * p, sweep: 1700, q: 0.9, gain: 0.4, decay: 0.045, pan: -0.15 });
    noise(t + 0.055, { filter: 'lowpass', freq: 520 * p, gain: 0.45, decay: 0.07, pan: 0.1, wet: 0.5 });
    tone(t + 0.055, { freq: 96 * p, bend: 70, gain: 0.18, decay: 0.06, wet: 0.3 });
  },

  // A camera shutter: two mechanical clicks with the curtain between.
  shutter(t) {
    const p = vary(0.05);
    noise(t, { filter: 'highpass', freq: 2600 * p, gain: 0.35, decay: 0.012 });
    tone(t, { freq: 1900 * p, type: 'square', gain: 0.025, decay: 0.012 });
    noise(t + 0.012, { freq: 1500, sweep: 700, q: 0.7, gain: 0.12, decay: 0.07 });
    noise(t + 0.095, { filter: 'highpass', freq: 2100 * p, gain: 0.28, decay: 0.015 });
    tone(t + 0.095, { freq: 1350 * p, type: 'square', gain: 0.02, decay: 0.015 });
  },

  // A sheet of paper slid across a desk (out: taken away, slightly darker).
  paper(t, { out = false } = {}) {
    const p = vary(0.08);
    const [from, to] = out ? [3000, 1400] : [1500, 3200];
    noise(t, { freq: from * p, sweep: to * p, q: 0.8, gain: 0.22, attack: 0.07, decay: 0.26, pan: out ? 0.3 : -0.3 });
    noise(t + 0.02, { filter: 'highpass', freq: 5000, gain: 0.05, attack: 0.05, decay: 0.2 });
    noise(t + 0.3, { filter: 'lowpass', freq: 700, gain: 0.12, decay: 0.05, wet: 0.4 });
  },

  // Correct: two notes on a muted vibraphone, a major third apart.
  right(t) {
    [[523.25, 0], [659.25, 0.085]].forEach(([f, at]) => {
      tone(t + at, { freq: f, gain: 0.17, attack: 0.004, decay: 0.75 });
      tone(t + at, { freq: f * 4.0, gain: 0.025, decay: 0.18 });
      noise(t + at, { filter: 'lowpass', freq: 1800, gain: 0.05, decay: 0.01 });
    });
  },

  // Wrong: a dull wooden knock with a slow beat, no buzzer.
  wrong(t) {
    tone(t, { freq: 165, bend: 118, gain: 0.32, attack: 0.003, decay: 0.26 });
    tone(t, { freq: 156, bend: 112, gain: 0.22, attack: 0.003, decay: 0.3 });
    noise(t, { filter: 'lowpass', freq: 600, gain: 0.25, decay: 0.06 });
  },

  // A rubber stamp brought down on a desk: thump, paper, a rattle.
  stamp(t) {
    tone(t, { freq: 102, bend: 44, gain: 0.85, attack: 0.002, decay: 0.24 });
    noise(t, { filter: 'lowpass', freq: 760, gain: 0.55, decay: 0.12 });
    noise(t + 0.012, { freq: 3100, q: 0.9, gain: 0.14, decay: 0.08 });
    tone(t + 0.02, { freq: 214, type: 'triangle', gain: 0.07, decay: 0.13 });
    noise(t + 0.06, { filter: 'lowpass', freq: 380, gain: 0.12, decay: 0.09 });
  },

  // A hotel desk bell, for a new record: inharmonic partials, long ring.
  bell(t) {
    const f = 1568;
    [[1, 0.12, 1.6], [2.76, 0.05, 1.0], [5.4, 0.025, 0.55], [8.93, 0.012, 0.3]].forEach(([ratio, gain, decay]) =>
      tone(t, { freq: f * ratio, gain, attack: 0.001, decay })
    );
    noise(t, { filter: 'highpass', freq: 4000, gain: 0.08, decay: 0.01 });
  },

  // Two glasses touching across a room: a bright clink, a short ring.
  clink(t) {
    const f = 2350 * vary(0.04);
    [[1, 0.07, 0.45], [2.32, 0.03, 0.3], [4.1, 0.012, 0.18]].forEach(([ratio, gain, decay]) => {
      tone(t, { freq: f * ratio, gain, attack: 0.001, decay });
      tone(t + 0.085, { freq: f * 1.06 * ratio, gain: gain * 0.6, attack: 0.001, decay: decay * 0.8 });
    });
    noise(t, { filter: 'highpass', freq: 5000, gain: 0.05, decay: 0.008 });
  },

  // A car going past, left to right: engine and tyres, louder and brighter
  // as it's closest, pitch dropping as it passes (Doppler).
  car(t, { ms = 2600 } = {}) {
    const dur = ms / 1000;
    const mid = t + dur / 2;
    const out = output(0.32, 0, 0.35);
    if (out.panner) {
      out.panner.pan.setValueAtTime(-0.95, t);
      out.panner.pan.linearRampToValueAtTime(0.95, t + dur);
    }
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(1, mid);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const body = ctx.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.setValueAtTime(260, t);
    body.frequency.exponentialRampToValueAtTime(1300, mid);
    body.frequency.exponentialRampToValueAtTime(240, t + dur);
    body.connect(amp).connect(out.input);

    const base = 48 * vary(0.12);
    [1, 2.02].forEach((h, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(base * h * 1.06, t);
      osc.frequency.setValueAtTime(base * h * 1.06, mid - 0.15);
      osc.frequency.linearRampToValueAtTime(base * h * 0.93, mid + 0.15);
      const g = ctx.createGain();
      g.gain.value = i ? 0.25 : 0.5;
      osc.connect(g).connect(body);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
    const tyres = ctx.createBufferSource();
    tyres.buffer = noiseBuffer;
    tyres.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 650;
    band.Q.value = 0.6;
    const tg = ctx.createGain();
    tg.gain.value = 0.9;
    tyres.connect(band).connect(tg).connect(body);
    tyres.start(t);
    tyres.stop(t + dur + 0.05);
  },
};

// ---- Public API --------------------------------------------------------------------

export const soundLevel = () => currentPrefs().sound;

/** Play a cue. Silently does nothing if sound is off or unsupported. */
export function sfx(name, options) {
  const level = LEVELS[soundLevel()] ?? 0;
  if (!level || !CUES[name]) return;
  try {
    if (!engine()) return;
    master.gain.value = level;
    CUES[name](ctx.currentTime + 0.005, options);
  } catch (err) {
    console.warn('[sound]', err);
  }
}

/** Sound on/off from the in-game button; remembers the level to go back to. */
export function toggleSound() {
  const prefs = getPrefs();
  const on = soundLevel() !== 'off';
  const next = on ? 'off' : prefs.soundBefore && prefs.soundBefore !== 'off' ? prefs.soundBefore : 'normal';
  setPrefs({ ...prefs, sound: next, soundBefore: on ? soundLevel() : prefs.soundBefore });
  if (next !== 'off') sfx('key');
  return next !== 'off';
}

// Interface clicks: buttons and links sound like keys, pieces of a board
// like a fingertip. Games add their own cues on top (cards, shutter, …).
const CLICK_CUES = [
  ['.lineup-card, .scene .cell, .grid-sequence .tile', 'press'],
  ['.btn, .link, .quit, .option, .topbar a, a.slip, .index-link, .back-link, summary, .stepper button', 'key'],
];

/** Wire up interface sounds once, at start-up. */
export function initSound() {
  // Browsers only allow audio after a gesture: wake the engine on the first one.
  const wake = () => soundLevel() !== 'off' && engine();
  document.addEventListener('pointerdown', wake, { capture: true, passive: true });
  document.addEventListener('keydown', wake, { capture: true });

  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target || target.closest('[data-sfx="none"]')) return;
    for (const [selector, cue] of CLICK_CUES) {
      const hit = target.closest(selector);
      if (hit && !hit.disabled) return sfx(cue);
    }
  });
}
