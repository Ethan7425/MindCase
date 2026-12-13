// Procedural faces for the Lineup game.
//
// A face is a plain object of feature choices (see FEATURES). Generation and
// mutation are pure; drawFace() turns a face into an SVG portrait.
// Clothing is not part of identity: the lineup dresses everyone alike.

import { svg, pick, shuffle } from './ui.js';
import { random } from './random.js';

export const FEATURES = {
  skin: ['#f2d6bd', '#e3b48f', '#c98f66', '#9c6744', '#6b4429'],
  head: ['oval', 'round', 'long', 'square'],
  hair: ['bald', 'buzz', 'short', 'side', 'curly', 'long', 'receding'],
  hairColour: ['#211b17', '#4b3021', '#8b4a2b', '#c9a66c', '#a4a19b'],
  brows: ['flat', 'arched', 'heavy', 'angled'],
  eyes: ['round', 'almond', 'narrow'],
  nose: ['button', 'long', 'broad', 'hooked'],
  mouth: ['neutral', 'smile', 'thin', 'frown', 'full'],
  facialHair: ['none', 'moustache', 'beard', 'goatee', 'stubble'],
  glasses: ['none', 'round', 'square', 'heavy'],
};
const IDENTITY = Object.keys(FEATURES);
const SHIRTS = ['#3d4b5c', '#5b4636', '#34402f', '#73302b', '#2e2e36', '#6a5d4a'];
export const LINEUP_SHIRT = '#55534e';

export const faceKey = (face) => IDENTITY.map((k) => face[k]).join('|');

export function randomFace() {
  const face = {};
  for (const k of IDENTITY) face[k] = pick(FEATURES[k]);
  // Most people have neither glasses nor facial hair.
  if (random() < 0.55) face.glasses = 'none';
  if (random() < 0.45) face.facialHair = 'none';
  face.shirt = pick(SHIRTS);
  return face;
}

/** Copy of `face` with `count` identity features changed to different values. */
export function mutateFace(face, count = 2) {
  const out = { ...face };
  for (const k of shuffle(IDENTITY).slice(0, count)) {
    out[k] = pick(FEATURES[k].filter((v) => v !== face[k]));
  }
  return out;
}

/**
 * Pick `suspects` faces to study and build a lineup of `size` faces that
 * contains all of them. similarity 'close' makes decoys near-copies of the
 * suspects; 'distinct' makes them random strangers. Every face is unique.
 * Returns { suspects, lineup, targets: Set of lineup indexes }.
 */
export function makeLineup(suspectCount, size, similarity = 'distinct') {
  const used = new Set();
  const unique = (make) => {
    for (let i = 0; i < 200; i++) {
      const f = make();
      if (!used.has(faceKey(f))) {
        used.add(faceKey(f));
        return f;
      }
    }
    throw new Error('Could not generate a unique face');
  };

  const suspects = Array.from({ length: suspectCount }, () => unique(randomFace));
  const decoys = Array.from({ length: Math.max(0, size - suspectCount) }, (_, i) =>
    unique(() => (similarity === 'close' ? mutateFace(suspects[i % suspects.length], 2) : randomFace()))
  );
  const lineup = shuffle([...suspects.map((f) => ({ face: f, isTarget: true })), ...decoys.map((f) => ({ face: f, isTarget: false }))]);
  const targets = new Set(lineup.flatMap((entry, i) => (entry.isTarget ? [i] : [])));
  return { suspects, lineup: lineup.map((e) => e.face), targets };
}

// ---------------------------------------------------------------------------
// Drawing. Portrait in a 100 × 120 box, head centred at (50, 54).
// ---------------------------------------------------------------------------

const CX = 50;
const CY = 54;
const INK = '#2b2216';
const HEADS = {
  oval: { rx: 23, ry: 29 },
  round: { rx: 26, ry: 27 },
  long: { rx: 21, ry: 32 },
  square: { rx: 24, ry: 29 },
};

// Top half of an ellipse from left to right, as two cubic quarter arcs.
function topArc(cx, cy, rx, ry) {
  const k = 0.5523;
  return (
    `C${cx - rx} ${cy - k * ry} ${cx - k * rx} ${cy - ry} ${cx} ${cy - ry} ` +
    `C${cx + k * rx} ${cy - ry} ${cx + rx} ${cy - k * ry} ${cx + rx} ${cy}`
  );
}

function headPath(head) {
  const { rx, ry } = HEADS[head];
  if (head === 'square') {
    const l = CX - rx;
    const r = CX + rx;
    return `M${l} ${CY - 12} Q${l} ${CY - ry} ${CX} ${CY - ry} Q${r} ${CY - ry} ${r} ${CY - 12} L${r} ${CY + 8} Q${r - 2} ${CY + ry} ${CX} ${CY + ry} Q${l + 2} ${CY + ry} ${l} ${CY + 8} Z`;
  }
  // Ellipse with a slightly narrower jaw.
  return `M${CX - rx} ${CY} ${topArc(CX, CY, rx, ry)} C${CX + rx} ${CY + ry * 0.6} ${CX + rx * 0.55} ${CY + ry} ${CX} ${CY + ry} C${CX - rx * 0.55} ${CY + ry} ${CX - rx} ${CY + ry * 0.6} ${CX - rx} ${CY} Z`;
}

// Hair cap: outer arc over the skull, then back along the hairline.
function cap(rx, ry, thickness, hairline) {
  const base = CY - 3;
  const left = CX - rx - 1.5;
  const right = CX + rx + 1.5;
  return `M${left} ${base} ${topArc(CX, base, rx + 1.5, ry - 3 + thickness)} L${right - 3} ${base} ${hairline} Z`;
}

function hairParts(face) {
  const { rx, ry } = HEADS[face.head];
  const c = face.hairColour;
  const top = CY - ry;
  // Hairlines run right-to-left across the forehead.
  const evenLine = (h) => `Q${CX + rx - 3} ${h} ${CX} ${h} Q${CX - rx + 3} ${h} ${CX - rx + 1.5} ${CY - 3}`;
  switch (face.hair) {
    case 'bald':
      return [
        svg('ellipse', { cx: CX - rx + 1.5, cy: CY - 4, rx: 2.6, ry: 6, fill: c }),
        svg('ellipse', { cx: CX + rx - 1.5, cy: CY - 4, rx: 2.6, ry: 6, fill: c }),
      ];
    case 'buzz':
      return [svg('path', { d: cap(rx, ry, 1, evenLine(top + ry * 0.36)), fill: c, opacity: 0.8 })];
    case 'short':
      return [svg('path', { d: cap(rx, ry, 5, evenLine(top + ry * 0.4)), fill: c })];
    case 'side':
      return [
        svg('path', {
          d: cap(rx, ry, 6, `Q${CX + rx - 4} ${top + ry * 0.45} ${CX - 6} ${top + ry * 0.3} Q${CX - rx + 2} ${top + ry * 0.55} ${CX - rx + 1.5} ${CY - 3}`),
          fill: c,
        }),
        svg('path', { d: `M${CX - 6} ${top + ry * 0.3} Q${CX - 4} ${top + 4} ${CX - 2} ${top - 2}`, stroke: 'rgb(0 0 0 / 0.3)', 'stroke-width': 1, fill: 'none' }),
      ];
    case 'curly': {
      const curls = [];
      for (let a = 190; a <= 350; a += 17) {
        const t = (a * Math.PI) / 180;
        curls.push(svg('circle', { cx: CX + (rx + 0.5) * Math.cos(t), cy: CY - 4 + (ry - 1) * Math.sin(t), r: 5.2, fill: c }));
      }
      return [svg('path', { d: cap(rx, ry, 3, evenLine(top + ry * 0.42)), fill: c }), ...curls];
    }
    case 'long':
      return [svg('path', { d: cap(rx, ry, 5, `Q${CX + rx - 4} ${top + ry * 0.5} ${CX} ${top + 6} Q${CX - rx + 4} ${top + ry * 0.5} ${CX - rx + 1.5} ${CY - 3}`), fill: c })];
    case 'receding':
      return [
        svg('path', {
          d: cap(
            rx,
            ry,
            2,
            `Q${CX + rx - 5} ${top + ry * 0.2} ${CX + 7} ${top + ry * 0.32} Q${CX} ${top + ry * 0.12} ${CX - 7} ${top + ry * 0.32} Q${CX - rx + 5} ${top + ry * 0.2} ${CX - rx + 1.5} ${CY - 3}`
          ),
          fill: c,
        }),
      ];
    default:
      return [];
  }
}

// Long hair also falls behind the head and shoulders.
function hairBehind(face) {
  if (face.hair !== 'long') return null;
  const { rx, ry } = HEADS[face.head];
  return svg('path', {
    d: `M${CX - rx - 4} ${CY - 6} ${topArc(CX, CY - 6, rx + 4, ry - 2)} L${CX + rx + 6} ${CY + ry + 10} Q${CX} ${CY + ry + 16} ${CX - rx - 6} ${CY + ry + 10} Z`,
    fill: face.hairColour,
  });
}

// Light hair tends to go with light eyes; derived, so it is not a separate
// feature and look-alikes keep the same eye colour.
const irisColour = (face) => (['#c9a66c', '#a4a19b'].includes(face.hairColour) ? '#5d7a8a' : face.hairColour === '#8b4a2b' ? '#6b5a2e' : '#4a3326');

function eyes(style, iris) {
  const y = CY - 4;
  // Eye opening per style: half-width, height above and below the centre line.
  const { w, up, down, r } = { narrow: { w: 4, up: 1.8, down: 1.3, r: 1.5 }, almond: { w: 4.4, up: 3, down: 2, r: 1.9 }, round: { w: 3.9, up: 3.1, down: 2.7, r: 2.1 } }[style];
  return [-9.5, 9.5].map((dx) => {
    const x = CX + dx;
    const opening = `M${x - w} ${y} Q${x} ${y - up * 1.25} ${x + w} ${y} Q${x} ${y + down * 1.2} ${x - w} ${y} Z`;
    return [
      svg('path', { d: opening, fill: '#fbf7ef' }),
      svg('circle', { cx: x, cy: y, r, fill: iris }),
      svg('circle', { cx: x, cy: y, r: r * 0.5, fill: '#15100c' }),
      svg('circle', { cx: x + r * 0.35, cy: y - r * 0.4, r: 0.55, fill: '#fff' }),
      // Upper lid, a little heavier than the outline, with a hint of lash.
      svg('path', { d: `M${x - w - 0.4} ${y + 0.2} Q${x} ${y - up * 1.3} ${x + w + 0.4} ${y + 0.2}`, stroke: INK, 'stroke-width': 1, 'stroke-linecap': 'round', fill: 'none' }),
    ];
  });
}

function brows(style, colour) {
  const y = CY - 11;
  const shapes = {
    flat: (s) => `M${CX + s * 5} ${y} L${CX + s * 14} ${y}`,
    arched: (s) => `M${CX + s * 5} ${y + 1} Q${CX + s * 9.5} ${y - 3} ${CX + s * 14} ${y + 1}`,
    heavy: (s) => `M${CX + s * 5} ${y} Q${CX + s * 9.5} ${y - 1.5} ${CX + s * 14} ${y + 0.5}`,
    angled: (s) => `M${CX + s * 5} ${y + 1.5} L${CX + s * 14} ${y - 1.5}`,
  };
  const width = style === 'heavy' ? 3 : 1.7;
  return [-1, 1].map((s) => svg('path', { d: shapes[style](s), stroke: colour, 'stroke-width': width, 'stroke-linecap': 'round', fill: 'none' }));
}

function nose(style) {
  const y = CY - 2;
  const d = {
    button: `M${CX} ${y + 4} Q${CX - 2} ${y + 9} ${CX - 3.5} ${y + 10} Q${CX} ${y + 12} ${CX + 3} ${y + 10}`,
    long: `M${CX} ${y} L${CX - 2.5} ${y + 13} Q${CX} ${y + 15} ${CX + 2.5} ${y + 13}`,
    broad: `M${CX - 1} ${y + 3} Q${CX - 6.5} ${y + 11} ${CX - 3} ${y + 12.5} Q${CX} ${y + 11} ${CX + 3} ${y + 12.5} Q${CX + 6.5} ${y + 11} ${CX + 1} ${y + 3}`,
    hooked: `M${CX - 1} ${y} Q${CX + 5} ${y + 7} ${CX + 1} ${y + 13} Q${CX - 2} ${y + 14} ${CX - 4} ${y + 12}`,
  }[style];
  const tip = y + (style === 'long' ? 13 : style === 'hooked' ? 12.5 : 11);
  return [
    // Soft shadow under the tip, then nostrils, then the line itself.
    svg('ellipse', { cx: CX, cy: tip + 1.2, rx: style === 'broad' ? 5.5 : 4, ry: 1.6, fill: 'rgb(90 40 20 / 0.12)' }),
    svg('ellipse', { cx: CX - 2, cy: tip, rx: 0.9, ry: 0.6, fill: 'rgb(60 28 16 / 0.45)' }),
    svg('ellipse', { cx: CX + 2, cy: tip, rx: 0.9, ry: 0.6, fill: 'rgb(60 28 16 / 0.45)' }),
    svg('path', { d, stroke: 'rgb(60 32 18 / 0.62)', 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }),
  ];
}

function mouth(style) {
  const y = CY + 16;
  const lip = svg('ellipse', { cx: CX, cy: y + 3, rx: 4.5, ry: 1.3, fill: 'rgb(150 60 50 / 0.16)' });
  const line = (d, w = 1.5) => [lip, svg('path', { d, stroke: '#6e2f27', 'stroke-width': w, 'stroke-linecap': 'round', fill: 'none' })];
  switch (style) {
    case 'smile':
      return line(`M${CX - 7} ${y - 1} Q${CX} ${y + 5} ${CX + 7} ${y - 1}`);
    case 'thin':
      return line(`M${CX - 5} ${y} L${CX + 5} ${y}`, 1.1);
    case 'frown':
      return line(`M${CX - 6.5} ${y + 2} Q${CX} ${y - 2.5} ${CX + 6.5} ${y + 2}`);
    case 'full':
      return svg('path', {
        d: `M${CX - 7} ${y} Q${CX - 3} ${y - 3} ${CX} ${y - 1.5} Q${CX + 3} ${y - 3} ${CX + 7} ${y} Q${CX} ${y + 5} ${CX - 7} ${y} Z`,
        fill: '#a4574c',
      });
    default:
      return line(`M${CX - 6.5} ${y} Q${CX} ${y + 1.5} ${CX + 6.5} ${y}`);
  }
}

function facialHair(face) {
  const { rx, ry } = HEADS[face.head];
  const c = face.hairColour;
  const jaw =
    `M${CX - rx + 1} ${CY + 2} Q${CX - rx + 2} ${CY + ry + 2} ${CX} ${CY + ry + 2.5} Q${CX + rx - 2} ${CY + ry + 2} ${CX + rx - 1} ${CY + 2} ` +
    `Q${CX + rx * 0.55} ${CY + 10} ${CX} ${CY + 11} Q${CX - rx * 0.55} ${CY + 10} ${CX - rx + 1} ${CY + 2} Z`;
  const mouthHole = `M${CX - 8} ${CY + 16} Q${CX} ${CY + 10} ${CX + 8} ${CY + 16} Q${CX} ${CY + 22} ${CX - 8} ${CY + 16} Z`;
  const moustache = `M${CX - 8} ${CY + 14} Q${CX - 4} ${CY + 9.5} ${CX} ${CY + 11.5} Q${CX + 4} ${CY + 9.5} ${CX + 8} ${CY + 14} Q${CX} ${CY + 12.5} ${CX - 8} ${CY + 14} Z`;
  switch (face.facialHair) {
    case 'moustache':
      return svg('path', { d: moustache, fill: c });
    case 'beard':
      return svg('path', { d: `${jaw} ${mouthHole}`, fill: c, 'fill-rule': 'evenodd' });
    case 'stubble':
      return svg('path', { d: `${jaw} ${mouthHole}`, fill: c, 'fill-rule': 'evenodd', opacity: 0.28 });
    case 'goatee':
      return [
        svg('path', { d: moustache, fill: c, opacity: 0.9 }),
        svg('path', { d: `M${CX - 5} ${CY + 21} Q${CX} ${CY + 30} ${CX + 5} ${CY + 21} Q${CX} ${CY + 23} ${CX - 5} ${CY + 21} Z`, fill: c }),
      ];
    default:
      return null;
  }
}

function glasses(style, head) {
  if (style === 'none') return null;
  const { rx } = HEADS[head];
  const y = CY - 4;
  const frame = { fill: 'rgb(255 255 255 / 0.12)', stroke: '#1d1a17', 'stroke-width': style === 'heavy' ? 2.4 : 1.2 };
  const lens = (x) =>
    style === 'round'
      ? svg('circle', { cx: x, cy: y, r: 5.6, ...frame })
      : svg('rect', { x: x - 6.2, y: y - 4.4, width: 12.4, height: 8.8, rx: 1.6, ...frame });
  const edge = style === 'round' ? 5.6 : 6.2;
  return [
    lens(CX - 9.5),
    lens(CX + 9.5),
    svg('path', { d: `M${CX - 9.5 + edge} ${y - 0.5} Q${CX} ${y - 2.5} ${CX + 9.5 - edge} ${y - 0.5}`, stroke: '#1d1a17', 'stroke-width': 1.2, fill: 'none' }),
    svg('path', { d: `M${CX - 9.5 - edge} ${y - 1} L${CX - rx} ${y - 2} M${CX + 9.5 + edge} ${y - 1} L${CX + rx} ${y - 2}`, stroke: '#1d1a17', 'stroke-width': 1.2 }),
  ];
}

let faceCount = 0;

/** Draw a face as an SVG element. `shirt` overrides the face's own clothing. */
export function drawFace(face, { shirt = face.shirt, label = 'Face' } = {}) {
  const { rx, ry } = HEADS[face.head];
  const outline = { stroke: INK, 'stroke-width': 0.9, 'stroke-opacity': 0.6 };
  const id = ++faceCount;
  const clip = `face-clip-${id}`;
  const shade = `face-shade-${id}`;
  const hairTop = face.hair === 'bald' ? null : svg('path', {
    d: `M${CX - rx * 0.55} ${CY - ry * 0.78} Q${CX} ${CY - ry - 2.5} ${CX + rx * 0.35} ${CY - ry * 0.86}`,
    stroke: 'rgb(255 255 255 / 0.22)',
    'stroke-width': 2.2,
    'stroke-linecap': 'round',
    fill: 'none',
  });
  return svg(
    'svg',
    { viewBox: '6 14 88 106', class: 'face', role: 'img', 'aria-label': label },
    svg(
      'defs',
      {},
      svg('clipPath', { id: clip }, svg('path', { d: headPath(face.head) })),
      svg(
        'linearGradient',
        { id: shade, x1: 0, x2: 1, y1: 0, y2: 0 },
        svg('stop', { offset: 0.5, 'stop-color': '#46200a', 'stop-opacity': 0 }),
        svg('stop', { offset: 1, 'stop-color': '#46200a', 'stop-opacity': 0.2 })
      )
    ),
    hairBehind(face),
    // Shoulders and collar, with a fold of shadow at the neckline
    svg('path', { d: 'M8 120 C10 101 27 94 50 94 C73 94 90 101 92 120 Z', fill: shirt, ...outline }),
    svg('path', { d: 'M30 97 Q50 108 70 97', stroke: 'rgb(0 0 0 / 0.22)', 'stroke-width': 2, fill: 'none' }),
    // Neck, with a shadow under the jaw
    svg('path', { d: `M42 ${CY + ry - 8} L42 97 Q50 103 58 97 L58 ${CY + ry - 8} Z`, fill: face.skin, ...outline }),
    svg('path', { d: `M42 ${CY + ry - 2} Q50 ${CY + ry + 6} 58 ${CY + ry - 2}`, stroke: 'rgb(0 0 0 / 0.2)', 'stroke-width': 4, fill: 'none' }),
    svg('path', { d: 'M42 95 L50 103 L58 95', stroke: 'rgb(255 255 255 / 0.35)', 'stroke-width': 1.4, fill: 'none' }),
    // Ears (with an inner fold), then the head
    [-1, 1].map((side) => [
      svg('ellipse', { cx: CX + side * (rx - 0.5), cy: CY + 1, rx: 3.8, ry: 6.5, fill: face.skin, ...outline }),
      svg('path', { d: `M${CX + side * (rx + 0.6)} ${CY - 2.5} Q${CX + side * (rx + 2)} ${CY + 1} ${CX + side * (rx + 0.6)} ${CY + 4.5}`, stroke: 'rgb(90 40 20 / 0.35)', 'stroke-width': 0.9, fill: 'none' }),
    ]),
    svg('path', { d: headPath(face.head), fill: face.skin, ...outline }),
    // Light from the upper left: shade the right side and under the brow, warm the cheeks.
    svg(
      'g',
      { 'clip-path': `url(#${clip})` },
      svg('rect', { x: CX - rx, y: CY - ry, width: rx * 2, height: ry * 2, fill: `url(#${shade})` }),
      svg('ellipse', { cx: CX - 9.5, cy: CY + 8, rx: 5, ry: 3, fill: 'rgb(215 90 80 / 0.13)' }),
      svg('ellipse', { cx: CX + 9.5, cy: CY + 8, rx: 5, ry: 3, fill: 'rgb(215 90 80 / 0.13)' })
    ),
    facialHair(face),
    hairParts(face),
    hairTop,
    brows(face.brows, face.hair === 'bald' ? '#3a2c22' : face.hairColour),
    eyes(face.eyes, irisColour(face)),
    nose(face.nose),
    mouth(face.mouth),
    glasses(face.glasses, face.head)
  );
}
