// The calling card: a finger-painted smiley with running drips.
// Built from a few strokes, then roughened with an SVG displacement filter so
// the edges read as paint rather than clean vector lines. Purely decorative.

import { svg } from './ui.js';

let instance = 0; // filter ids must be unique per document

// [x, y, length, width] of each drip, placed on the ring, eyes and mouth.
const DRIPS = [
  [23, 110, 30, 3.5],
  [58, 163, 54, 4.5],
  [82, 174, 28, 3.5],
  [104, 176, 70, 5],
  [128, 171, 22, 3.5],
  [150, 158, 42, 4],
  [176, 114, 18, 3],
  [79, 138, 22, 3.5],
  [119, 140, 38, 4],
  [76, 92, 14, 3],
  [125, 91, 26, 3.5],
];

function drip([x, y, len, w]) {
  // A thin, slightly wavering run that ends in a heavier bead.
  const d = `M${x} ${y} C${x + 0.7} ${y + len * 0.4} ${x - 0.9} ${y + len * 0.7} ${x + 0.3} ${y + len}`;
  return [
    svg('path', { d, 'stroke-width': w }),
    svg('ellipse', { cx: x + 0.3, cy: y + len + w * 0.2, rx: w * 0.75, ry: w * 0.95, stroke: 'none' }),
  ];
}

/** Returns a <span class="…"> containing the SVG. Colour comes from CSS `color`. */
export function smiley(className = 'smiley') {
  const id = `paint-${++instance}`;
  const image = svg(
    'svg',
    { viewBox: '0 0 200 260', 'aria-hidden': 'true', focusable: 'false' },
    svg(
      'defs',
      {},
      svg(
        'filter',
        { id, x: '-10%', y: '-10%', width: '120%', height: '120%' },
        svg('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.035', numOctaves: 3, seed: 7 }),
        svg('feDisplacementMap', { in: 'SourceGraphic', scale: 5 })
      )
    ),
    svg(
      'g',
      {
        filter: `url(#${id})`,
        fill: 'currentColor',
        stroke: 'currentColor',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      // Ring: drawn in one pass that overshoots where it started.
      svg('path', {
        d: 'M100 23 C143 22 178 57 177 100 C176 144 142 178 99 177 C56 176 22 143 23 99 C24 58 56 24 106 21',
        fill: 'none',
        'stroke-width': 12,
      }),
      // A second, thinner pass: the ring was painted, not stamped.
      svg('path', {
        d: 'M60 40 C82 25 128 24 152 44 C171 62 176 86 172 112',
        fill: 'none',
        'stroke-width': 6,
        transform: 'translate(1.5 -2)',
      }),
      // Eyes: tall ovals, set high.
      svg('ellipse', { cx: 76, cy: 76, rx: 7.5, ry: 17, transform: 'rotate(-4 76 76)', stroke: 'none' }),
      svg('ellipse', { cx: 124, cy: 75, rx: 7.5, ry: 17, transform: 'rotate(5 124 75)', stroke: 'none' }),
      // Smile: one wide stroke, paint pooling at both ends.
      svg('path', { d: 'M49 102 C60 152 140 154 151 100', fill: 'none', 'stroke-width': 12 }),
      svg('circle', { cx: 49, cy: 101, r: 7, stroke: 'none' }),
      svg('circle', { cx: 151, cy: 99, r: 7, stroke: 'none' }),
      DRIPS.map(drip)
    )
  );
  const wrap = document.createElement('span');
  wrap.className = className;
  wrap.setAttribute('aria-hidden', 'true');
  wrap.append(image);
  return wrap;
}
