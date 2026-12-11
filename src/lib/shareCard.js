// The share card: a spoiler-free 1080x1350 result image (Instagram post
// size, and it reads well in Messages/WhatsApp too). It carries the verdict,
// words found, melds left and whether the keystone fell — never a word.
// Drawn on a canvas so it needs no server and no extra dependency.

export const CARD_W = 1080;
export const CARD_H = 1350;

const C = {
  bone: '#EDE8DF',
  ink: '#2A241D',
  soft: '#6B5F4F',
  coral: '#F8704E',
  coralDeep: '#c24d34',
  coralMist: '#FBEAE5',
  coralEdge: '#F0C9BE',
  tile: '#FCF7ED',
  edge: '#D8C9AE',
  charcoal: '#1a1a1a',
  muted: '#a39c93',
  dotOff: '#E0D2BB',
};

const F = {
  display: '"Alfa Slab One", Rockwell, serif',
  slab: '"Zilla Slab", Rockwell, serif',
  sans: 'Inter, system-ui, sans-serif',
};

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

// One word for how the day went. A win is graded by melds left (the same
// ladder the old share line used); a loss by how far you got.
export function verdictFor({ won, meldsLeft, foundCount }) {
  if (!won) return foundCount >= 3 ? 'So close' : 'Out of melds';
  if (meldsLeft >= 4) return 'Flawless';
  if (meldsLeft === 3) return 'Clean';
  if (meldsLeft === 2) return 'Steady';
  return 'Clutch';
}

// The plain-text fallback (copy, or apps that drop the image). No emoji
// grid: just the verdict and the two numbers that matter.
export function shareTextFor({ day, won, foundCount, totalWords, meldsLeft, totalMelds }) {
  const verdict = verdictFor({ won, meldsLeft, foundCount });
  const detail = won
    ? meldsLeft >= totalMelds ? `All ${totalWords} words, no melds spent` : `All ${totalWords} words · ${meldsLeft} of ${totalMelds} melds to spare`
    : `Found ${foundCount} of ${totalWords} words`;
  return `MELD #${day} · ${verdict}\n${detail}`;
}

// Canvas has no reliable letter-spacing on older Safari, so tracked caps are
// laid out glyph by glyph. `align` is 'left' | 'center' | 'right'.
function tracked(ctx, text, x, y, spacing, align = 'left') {
  const chars = [...text];
  const widths = chars.map(ch => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const prev = ctx.textAlign;
  ctx.textAlign = 'left';
  chars.forEach((ch, i) => {
    ctx.fillText(ch, cx, y);
    cx += widths[i] + spacing;
  });
  ctx.textAlign = prev;
  return total;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function ensureFonts() {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`96px ${F.display}`),
      document.fonts.load(`700 96px ${F.slab}`),
      document.fonts.load(`600 30px ${F.sans}`),
      document.fonts.load(`700 30px ${F.sans}`),
    ]);
  } catch {
    // Fallback fonts still make a perfectly readable card.
  }
}

export async function drawShareCard(canvas, r) {
  await ensureFonts();
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  const cx = CARD_W / 2;
  ctx.textBaseline = 'alphabetic';

  // Page
  ctx.fillStyle = C.bone;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Ticket, letterpress style: charcoal outline + hard down-right shadow.
  const tx = 110, ty = 150, tw = 860, th = 1040, tr = 56;
  ctx.fillStyle = C.charcoal;
  roundRect(ctx, tx + 14, ty + 18, tw, th, tr);
  ctx.fill();
  ctx.fillStyle = C.tile;
  roundRect(ctx, tx, ty, tw, th, tr);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = C.charcoal;
  ctx.stroke();

  // Wordmark
  ctx.fillStyle = C.charcoal;
  ctx.font = `96px ${F.display}`;
  tracked(ctx, 'MELD', cx, ty + 190, 4, 'center');

  // #day · date
  ctx.font = `700 28px ${F.sans}`;
  const dayPart = `#${r.day}`;
  const datePart = ` · ${r.dateLabel}`;
  const sp = 6;
  const measure = s => [...s].reduce((a, ch) => a + ctx.measureText(ch).width, 0) + sp * ([...s].length - 1);
  const full = measure(dayPart) + sp + measure(datePart);
  let lx = cx - full / 2;
  ctx.fillStyle = C.coral;
  lx += tracked(ctx, dayPart, lx, ty + 252, sp) + sp;
  ctx.fillStyle = C.muted;
  tracked(ctx, datePart, lx, ty + 252, sp);

  // Verdict — the hero
  const verdict = verdictFor(r);
  ctx.fillStyle = C.ink;
  ctx.textAlign = 'center';
  let vSize = 110;
  ctx.font = `700 ${vSize}px ${F.slab}`;
  while (ctx.measureText(verdict).width > tw - 140 && vSize > 60) {
    vSize -= 4;
    ctx.font = `700 ${vSize}px ${F.slab}`;
  }
  ctx.fillText(verdict, cx, ty + 432);

  // Dashed rule
  ctx.save();
  ctx.setLineDash([12, 8]);
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(tx + 74, ty + 512);
  ctx.lineTo(tx + tw - 74, ty + 512);
  ctx.stroke();
  ctx.restore();

  // Words found (left)
  const left = tx + 74, right = tx + tw - 74, statY = ty + 680;
  ctx.textAlign = 'left';
  ctx.font = `116px ${F.display}`;
  ctx.fillStyle = C.coral;
  const nW = ctx.measureText(String(r.foundCount)).width;
  ctx.fillText(String(r.foundCount), left, statY);
  ctx.fillStyle = C.edge;
  ctx.fillText(`/${r.totalWords}`, left + nW, statY);
  ctx.font = `700 26px ${F.sans}`;
  ctx.fillStyle = C.muted;
  tracked(ctx, 'WORDS FOUND', left, statY + 54, 6);

  // Melds left (right): the same dots as the in-game header.
  const kept = r.won ? r.meldsLeft : 0;
  const dot = 54, gap = 26;
  for (let i = 0; i < r.totalMelds; i++) {
    const x = right - dot / 2 - (r.totalMelds - 1 - i) * (dot + gap);
    const on = i < kept;
    ctx.fillStyle = on ? C.coral : C.dotOff;
    ctx.beginPath();
    ctx.arc(x, statY - 44, on ? dot / 2 : (dot / 2) * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = C.muted;
  tracked(ctx, 'MELDS LEFT', right, statY + 54, 6, 'right');

  // Keystone pill — found or missed, never named.
  const pillText = r.keystoneFound ? 'Keystone found' : 'Keystone missed';
  ctx.font = `700 30px ${F.sans}`;
  const icon = 22, iconGap = 16;
  const pw = ctx.measureText(pillText).width + icon + iconGap + 64;
  const ph = 72, px = cx - pw / 2, py = ty + 790;
  roundRect(ctx, px, py, pw, ph, ph / 2);
  ctx.fillStyle = r.keystoneFound ? C.coralMist : C.tile;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = r.keystoneFound ? C.coralEdge : C.edge;
  ctx.stroke();
  const ink = r.keystoneFound ? C.coralDeep : C.muted;
  // Diamond
  const ix = px + 32 + icon / 2, iy = py + ph / 2;
  ctx.beginPath();
  ctx.moveTo(ix, iy - icon / 2);
  ctx.lineTo(ix + icon / 2, iy);
  ctx.lineTo(ix, iy + icon / 2);
  ctx.lineTo(ix - icon / 2, iy);
  ctx.closePath();
  if (r.keystoneFound) {
    ctx.fillStyle = ink;
    ctx.fill();
  } else {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.fillText(pillText, ix + icon / 2 + iconGap, py + ph / 2 + 11);

  // Streak (only when there is one worth bragging about)
  ctx.textAlign = 'center';
  if (r.streak > 1) {
    ctx.font = `600 30px ${F.sans}`;
    ctx.fillStyle = C.soft;
    ctx.fillText(`${r.streak}-day streak`, cx, ty + 960);
  }

  // Link
  ctx.font = `600 28px ${F.sans}`;
  ctx.fillStyle = C.soft;
  ctx.fillText("Play today's at meld.bythesquare.app", cx, CARD_H - 70);

  return canvas;
}

export function cardBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
  });
}

export function dateLabelFor(now) {
  return `${MONTHS[now.getMonth()]} ${now.getDate()}`;
}
