// The "Share" panel under a result: a picture of the case file (for group
// chats and stories), the same thing as text, and, for single files, a
// challenge your friends can replay with the exact same case.

import { el, svg } from './ui.js';
import { BAR_CELLS, isLocalAddress } from './share.js';
import { qrMatrix, qrPath } from './qr.js';

const W = 1080;
const H = 1350;
const C = {
  desk: '#14110e',
  lamp: 'rgba(201, 150, 74, 0.16)',
  paperLight: '#efe3c3',
  paper: '#e4d3a8',
  paperShade: '#cdb680',
  ink: '#2a2014',
  muted: '#6f5d42',
  red: '#a3201b',
  footer: '#9b907b',
};
const F = {
  display: "Didot, 'Bodoni 72', 'Bodoni MT', Georgia, serif",
  body: "Baskerville, 'Libre Baskerville', Georgia, serif",
  type: "'American Typewriter', 'Courier New', monospace",
};

/**
 * Draw a result as a manila case file.
 *   card = { tab, title, subtitle, rows: [{ label, value, points }], total?: { num, unit }, stamp, footer, qr? }
 * `qr` is a link: drawn as a scannable code in the folder's top corner.
 */
export function drawCard(card) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Desk with a pool of lamplight.
  ctx.fillStyle = C.desk;
  ctx.fillRect(0, 0, W, H);
  const lamp = ctx.createRadialGradient(W / 2, 80, 40, W / 2, 80, 900);
  lamp.addColorStop(0, C.lamp);
  lamp.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, W, H);

  // The folder, very slightly askew.
  const x = 90;
  const y = 170;
  const w = 900;
  const h = 1060;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate((-0.6 * Math.PI) / 180);
  ctx.translate(-W / 2, -H / 2);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = C.paperLight;
  roundRect(ctx, x, y - 62, 380, 80, [14, 26, 0, 0]);
  ctx.fill();
  const body = ctx.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, C.paperLight);
  body.addColorStop(0.45, C.paper);
  body.addColorStop(1.0, C.paperShade);
  ctx.fillStyle = body;
  roundRect(ctx, x, y, w, h, [0, 4, 4, 4]);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Tab label.
  ctx.fillStyle = C.muted;
  ctx.font = `26px ${F.type}`;
  spaced(ctx, card.tab.toUpperCase(), x + 32, y - 18, 3);

  // Wordmark.
  const left = x + 70;
  ctx.fillStyle = C.muted;
  ctx.font = `italic 30px ${F.display}`;
  ctx.fillText('the', left, y + 92);
  ctx.fillStyle = C.ink;
  ctx.font = `40px ${F.display}`;
  spaced(ctx, 'MINDCASE', left, y + 134, 13);

  // QR code to replay the case, pinned in the top corner like an evidence tag.
  const qrSize = 190;
  if (card.qr) drawQr(ctx, card.qr, x + w - 70 - qrSize, y + 60, qrSize);
  const textW = w - 140 - (card.qr ? qrSize + 30 : 0);

  // Title and subtitle.
  ctx.fillStyle = C.ink;
  shrinkToFit(ctx, card.title, textW, 88, 48, F.display);
  ctx.fillText(fit(ctx, card.title, textW), left, y + 268);
  if (card.subtitle) {
    ctx.fillStyle = C.muted;
    ctx.font = `italic 36px ${F.body}`;
    ctx.fillText(fit(ctx, card.subtitle, textW), left, y + 322);
  }

  // Rows: label, value, and a bar of ten cells.
  const right = x + w - 70;
  const cell = 12;
  const cellW = (right - left - cell * (BAR_CELLS - 1)) / BAR_CELLS;
  let rowY = y + 430;
  const rowH = card.rows.length > 3 ? 112 : 130;
  for (const row of card.rows) {
    ctx.fillStyle = C.ink;
    ctx.font = `44px ${F.body}`;
    ctx.fillText(fit(ctx, row.label, right - left - 260), left, rowY);
    ctx.font = `32px ${F.type}`;
    ctx.textAlign = 'right';
    ctx.fillText(row.value, right, rowY);
    ctx.textAlign = 'left';
    const filled = Math.round((row.points / 100) * BAR_CELLS);
    for (let i = 0; i < BAR_CELLS; i++) {
      const cx = left + i * (cellW + cell);
      if (i < filled) {
        ctx.fillStyle = C.ink;
        ctx.fillRect(cx, rowY + 24, cellW, 18);
      } else {
        ctx.strokeStyle = C.muted;
        ctx.lineWidth = 2;
        ctx.strokeRect(cx + 1, rowY + 25, cellW - 2, 16);
      }
    }
    rowY += rowH;
  }

  // Total.
  if (card.total) {
    ctx.fillStyle = C.ink;
    ctx.font = `170px ${F.display}`;
    ctx.fillText(card.total.num, left - 6, y + h - 90);
    const numW = ctx.measureText(card.total.num).width;
    ctx.fillStyle = C.muted;
    ctx.font = `28px ${F.type}`;
    spaced(ctx, card.total.unit.toUpperCase(), left + numW + 18, y + h - 96, 3);
  }

  // Rubber stamp.
  if (card.stamp) stamp(ctx, card.stamp, right - 150, y + h - 150);
  ctx.restore();

  // Footer on the desk.
  ctx.fillStyle = C.footer;
  ctx.font = `26px ${F.type}`;
  ctx.textAlign = 'center';
  ctx.fillText(card.footer ?? '', W / 2, H - 48);
  ctx.textAlign = 'left';
  return canvas;
}

function drawQr(ctx, text, x, y, size) {
  let matrix;
  try {
    matrix = qrMatrix(text);
  } catch {
    return;
  }
  const quiet = 2;
  const unit = size / (matrix.length + quiet * 2);
  ctx.fillStyle = '#fbf8f1';
  roundRect(ctx, x, y, size, size, 6);
  ctx.fill();
  ctx.fillStyle = C.ink;
  matrix.forEach((row, r) =>
    row.forEach((on, c) => {
      if (on) ctx.fillRect(x + (c + quiet) * unit, y + (r + quiet) * unit, unit + 0.4, unit + 0.4);
    })
  );
  ctx.fillStyle = C.muted;
  ctx.font = `20px ${F.type}`;
  ctx.textAlign = 'center';
  spaced(ctx, 'SCAN TO PLAY', x + size / 2 - 78, y + size + 30, 2);
  ctx.textAlign = 'left';
}

/** The QR code as an inline SVG (dark modules on a light tag). */
export function qrSvg(text, label) {
  const matrix = qrMatrix(text);
  const n = matrix.length + 4;
  return svg(
    'svg',
    { class: 'qr', viewBox: `0 0 ${n} ${n}`, role: 'img', 'aria-label': label, 'shape-rendering': 'crispEdges' },
    svg('rect', { width: n, height: n, rx: 1, class: 'qr-bg' }),
    svg('path', { d: qrPath(matrix, 2), class: 'qr-ink' })
  );
}

function roundRect(ctx, x, y, w, h, radii) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, radii);
  else ctx.rect(x, y, w, h);
}

// Letter-spaced text drawn one character at a time (ctx.letterSpacing is
// not available in every browser yet).
function spaced(ctx, text, x, y, spacing) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

// Step the font size down (to `min`) until the text fits.
function shrinkToFit(ctx, text, max, size, min, family) {
  ctx.font = `${size}px ${family}`;
  while (size > min && ctx.measureText(text).width > max) {
    size -= 4;
    ctx.font = `${size}px ${family}`;
  }
}

// Last resort: shorten text with an ellipsis until it fits.
function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function stamp(ctx, text, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-8 * Math.PI) / 180);
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = C.red;
  ctx.fillStyle = C.red;
  ctx.font = `34px ${F.type}`;
  const label = text.toUpperCase();
  const spacing = 6;
  const textW = [...label].reduce((sum, ch) => sum + ctx.measureText(ch).width + spacing, -spacing);
  const bw = textW + 56;
  const bh = 78;
  ctx.lineWidth = 4;
  ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
  ctx.lineWidth = 2;
  ctx.strokeRect(-bw / 2 + 8, -bh / 2 + 8, bw - 16, bh - 16);
  spaced(ctx, label, -textW / 2, 12, spacing);
  ctx.restore();
}

// ---- Sharing ----------------------------------------------------------------

const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or no permission: the hidden-textarea fallback.
    const area = el('textarea', { readonly: true, style: { position: 'fixed', opacity: '0' } });
    area.value = text;
    document.body.append(area);
    area.select();
    const ok = document.execCommand?.('copy') ?? false;
    area.remove();
    return ok;
  }
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The share panel.
 *   card       what drawCard() needs
 *   text       the text version
 *   filename   for "Save image"
 *   challenge  optional { code, link } for single files
 */
export function shareSheet({ card, text, filename, challenge }) {
  const canvas = drawCard(card);
  const status = el('p', { class: 'status share-status', role: 'status' });
  const say = (msg, ok = true) => {
    status.textContent = msg;
    status.className = `status share-status ${ok ? 'ok' : 'bad'}`;
  };

  const share = async () => {
    const blob = await toBlob(canvas);
    const file = blob && new File([blob], filename, { type: 'image/png' });
    try {
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
      else if (navigator.share) await navigator.share({ text });
      else return say((await copyText(text)) ? 'Copied. Paste it in any chat.' : 'Could not copy.', true);
    } catch (err) {
      if (err?.name !== 'AbortError') say('Sharing failed. Try Copy text or Save image.', false);
    }
  };

  return el(
    'section',
    { class: 'share' },
    el('h2', {}, 'Share'),
    el(
      'div',
      { class: 'share-body' },
      el('img', { class: 'share-preview', src: canvas.toDataURL('image/png'), alt: `Picture of the result: ${text.replace(/\n/g, '. ')}`, width: W / 4, height: H / 4 }),
      el(
        'div',
        { class: 'share-side' },
        el('pre', { class: 'share-text' }, text),
        el(
          'div',
          { class: 'actions' },
          navigator.share ? el('button', { class: 'btn', type: 'button', onclick: share }, 'Share') : null,
          el('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => say((await copyText(text)) ? 'Text copied.' : 'Could not copy.', true) }, 'Copy text'),
          el('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => download(await toBlob(canvas), filename) }, 'Save image')
        ),
        challenge ? challengeBox(challenge, say) : null,
        status
      )
    )
  );
}

// The challenge as a ticket: the code in big type, split into the groups you
// read aloud, a QR code to scan from your screen, and the ways to send it.
function challengeBox(challenge, say) {
  const local = isLocalAddress(location.hostname);
  const copy = (text, done) => async () => say((await copyText(text)) ? done : 'Could not copy.', true);
  const send = async () => {
    try {
      await navigator.share({ title: 'Mindcase challenge', text: challenge.shareText, url: challenge.link });
    } catch (err) {
      if (err?.name !== 'AbortError') say('Sharing failed. Try Copy link.', false);
    }
  };
  const groups = challenge.parts.flatMap((part, i) => [
    i ? el('span', { class: 'sep', 'aria-hidden': 'true' }, '-') : null,
    el('span', { class: `seg seg-${i}` }, part),
  ]);
  return el(
    'div',
    { class: 'challenge-box' },
    el('h3', {}, 'Challenge a friend'),
    el('p', {}, 'They get the same case, same settings, and see your score at the end.'),
    el(
      'div',
      { class: 'ticket' },
      el(
        'div',
        { class: 'ticket-main' },
        el('p', { class: 'ticket-label mono' }, 'Case code'),
        el('p', { class: 'challenge-code mono', 'aria-label': `Case code ${challenge.code}` }, groups),
        el('p', { class: 'ticket-meta' }, challenge.meta)
      ),
      challenge.qr ? el('div', { class: 'ticket-qr' }, qrSvg(challenge.qr, 'QR code: scan to open this challenge'), el('span', { class: 'mono' }, 'Scan to play')) : null
    ),
    el(
      'div',
      { class: 'actions' },
      navigator.share && !local ? el('button', { class: 'btn', type: 'button', onclick: send }, 'Send challenge') : null,
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: copy(challenge.link, 'Challenge link copied.') }, 'Copy link'),
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: copy(challenge.code, 'Code copied.') }, 'Copy code')
    ),
    local
      ? el('p', { class: 'hint' }, 'This link only opens on this computer until Mindcase is online. For now, friends type the code on their Cases page.')
      : null
  );
}
