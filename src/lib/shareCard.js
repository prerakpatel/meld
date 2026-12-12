// The share: a medal for how cleanly you played, a 🧩 piece per word found,
// what it cost (misses and paid hints), and one sticker for something you
// actually did. Spoiler-free by construction: it's built from counts, flags
// and an anonymous order of events, never a word.
//
// It goes out two ways: stacked text for messages, and a 1080x1350 card
// image (Instagram post size, reads well in a chat too) drawn on a canvas.

export const CARD_W = 1080;
export const CARD_H = 1350;

const C = {
  bone: '#EDE8DF',
  ink: '#2A241D',
  soft: '#6B5F4F',
  coral: '#F8704E',
  coralLight: '#FB9A7F',
  coralDeep: '#c24d34',
  coralMist: '#FBEAE5',
  mossDeep: '#545C36',
  mossMist: '#EFF6E9',
  gold: '#F6D98B',
  sky: '#DCEBF5',
  tile: '#FCF7ED',
  dashed: '#C9B998',
  charcoal: '#1a1a1a',
  muted: '#a39c93',
};

// The card's paper and ink, by mode. Medal faces, coral pieces and sticker
// colors are the same in both.
const INK = {
  light: {
    bg: C.bone, text: C.charcoal, ink: C.ink, soft: C.soft, muted: C.muted,
    line: C.charcoal, dashed: C.dashed, chip: '#fff', cross: C.charcoal,
    link: C.coralDeep, stickerShadow: 'rgba(26,26,26,0.15)',
  },
  dark: {
    bg: '#1B1713', text: '#F3ECE0', ink: '#EFE7DA', soft: '#BDB09C', muted: '#948878',
    line: '#CFC0A6', dashed: '#5E5243', chip: '#2E2720', cross: '#F3ECE0',
    link: '#FF9A7C', stickerShadow: 'rgba(0,0,0,0.45)',
  },
};

const F = {
  display: '"Alfa Slab One", Rockwell, serif',
  slab: '"Zilla Slab", Rockwell, serif',
  sans: 'Inter, system-ui, sans-serif',
  emoji: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif',
};

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// Wins rank by moves (words + misses + paid hints): 5 is perfect.
const MEDALS = [
  { max: 5, emoji: '🥇', face: '#E9B949', rim: '#B8871E' },
  { max: 6, emoji: '🥈', face: '#D5D9DE', rim: '#8E959D' },
  { max: 8, emoji: '🥉', face: '#D9965E', rim: '#9C5F2E' },
  { max: Infinity, emoji: '🏅', face: C.coral, rim: C.coralDeep },
];

const STREAK_MILESTONES = [365, 200, 100, 50, 30, 14, 7];

// Turns the game's state into everything the share needs.
export function summarizeRound({ day, now, log, foundCount, totalWords, meldsLeft, totalMelds, hintsUsed, keystoneFound, streak }) {
  const won = foundCount === totalWords;

  // What the round cost, in order. Without a log (games saved before the
  // log existed) the order is unknown, so rebuild it from the counts.
  let costs;
  let events = log;
  if (log) {
    costs = log.filter(e => e[0] === 'x' || e[0] === 'h').map(e => e[0]);
  } else {
    const spent = totalMelds - meldsLeft;
    const paid = Math.min(hintsUsed, spent);
    costs = [...Array(spent - paid).fill('x'), ...Array(paid).fill('h')];
    events = null;
  }
  const misses = costs.filter(c => c === 'x').length;
  const paidHints = costs.length - misses;
  const anyHint = log ? log.some(e => e[0] === 'h' || e[0] === 'f') : hintsUsed > 0;
  const moves = foundCount + costs.length;
  const medal = won ? MEDALS.find(m => moves <= m.max) : null;

  return {
    day,
    dateLabel: now ? `${MONTHS[now.getMonth()]} ${now.getDate()}` : '',
    won,
    foundCount,
    totalWords,
    costs,
    misses,
    paidHints,
    moves,
    medal,
    sticker: pickSticker({ won, foundCount, totalWords, events, misses, anyHint, meldsLeft, keystoneFound, streak }),
  };
}

// One sticker for something the player actually did, rarest first.
function pickSticker({ won, foundCount, totalWords, events, misses, anyHint, meldsLeft, streak }) {
  if (!won) {
    return foundCount === totalWords - 1
      ? { emoji: '🫶', label: 'So close', color: C.coralMist }
      : { emoji: '🌱', label: 'Back tomorrow', color: C.mossMist };
  }
  const milestone = STREAK_MILESTONES.find(m => streak === m);
  if (milestone) return { emoji: '📅', label: `${milestone}-day streak`, color: C.sky };
  if (misses === 0 && !anyHint) return { emoji: '🎯', label: 'No misses', color: C.coralMist };
  if (meldsLeft === 1) return { emoji: '🧗', label: 'Clutch', text: 'Clutch, won on my last meld', color: C.mossMist };

  const words = events ? events.filter(e => e[0] === 'w') : [];
  if (words.length && words[0][1]) return { emoji: '🔑', label: 'Keystone first', color: C.gold };
  if (events && misses > 0) {
    // Missed, then found at least the last three words without slipping.
    const tail = events.slice(-3);
    if (tail.length === 3 && tail.every(e => e[0] === 'w')) return { emoji: '🔁', label: 'Bounce back', color: C.sky };
  }
  if (words.length && words[words.length - 1][1]) return { emoji: '🗝️', label: 'Saved the keystone', color: C.gold };
  if (misses === 0) return { emoji: '🎯', label: 'No misses', color: C.coralMist };
  if (!anyHint) return { emoji: '💪', label: 'Hint-free', color: C.coralMist };

  const last = events?.[events.length - 1]?.[2];
  if (last) {
    const h = new Date(last).getHours();
    if (h < 8) return { emoji: '🌅', label: 'Early bird', color: C.sky };
    if (h >= 23) return { emoji: '🦉', label: 'Night owl', color: C.sky };
  }
  return { emoji: '☕', label: 'Melded', color: C.mossMist };
}

// Stacked text for messages: one idea per line, readable at a glance.
export function shareTextFor(r) {
  const lines = [`MELD #${r.day}${r.medal ? ` ${r.medal.emoji}` : ''}`];
  lines.push('🧩'.repeat(r.foundCount));
  if (r.costs.length) lines.push(r.costs.map(c => (c === 'x' ? '❌' : '💡')).join(''));
  lines.push(`${r.sticker.emoji} ${r.sticker.text ?? r.sticker.label}`);
  if (r.won) {
    lines.push(`${r.totalWords} words · ${r.moves} moves`);
    lines.push('Your turn?');
  } else {
    lines.push(`${r.foundCount} of ${r.totalWords}. Can you finish?`);
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------- drawing

// Canvas has no reliable letter-spacing on older Safari, so tracked caps are
// laid out glyph by glyph.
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

function measureTracked(ctx, text, spacing) {
  const chars = [...text];
  return chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + spacing * (chars.length - 1);
}

// One jigsaw piece: a knob out on the right, a socket on the left, so the
// row locks together. The ends of the row stay flat.
function piecePath(ctx, x, y, s, t, first, last) {
  ctx.beginPath();
  ctx.moveTo(x, y + s);
  if (first) {
    ctx.lineTo(x, y);
  } else {
    ctx.lineTo(x, y + s / 2 + t);
    ctx.arc(x, y + s / 2, t, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(x + s, y);
  if (last) {
    ctx.lineTo(x + s, y + s);
  } else {
    ctx.lineTo(x + s, y + s / 2 - t);
    ctx.arc(x + s, y + s / 2, t, -Math.PI / 2, Math.PI / 2, false);
    ctx.lineTo(x + s, y + s);
  }
  ctx.closePath();
}

async function ensureFonts() {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`96px ${F.display}`),
      document.fonts.load(`700 96px ${F.slab}`),
      document.fonts.load(`700 30px ${F.sans}`),
    ]);
  } catch {
    // Fallback fonts still make a perfectly readable card.
  }
}

// `dark` draws the night version, matching the game's dark mode: the
// stickers, medal and coral pieces stay the same; the paper and ink flip.
export async function drawShareCard(canvas, r, { dark = false } = {}) {
  const P = dark ? INK.dark : INK.light;
  await ensureFonts();
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  const cx = CARD_W / 2;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';

  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Wordmark and day
  ctx.fillStyle = P.text;
  ctx.font = `84px ${F.display}`;
  tracked(ctx, 'MELD', cx, 200, 3, 'center');
  ctx.font = `700 26px ${F.sans}`;
  const sp = 6;
  const dayPart = `#${r.day}`;
  const datePart = r.dateLabel ? ` · ${r.dateLabel}` : '';
  let lx = cx - (measureTracked(ctx, dayPart + datePart, sp)) / 2;
  ctx.fillStyle = C.coral;
  lx += tracked(ctx, dayPart, lx, 256, sp) + sp;
  ctx.fillStyle = P.muted;
  if (datePart) tracked(ctx, datePart, lx, 256, sp);

  // Hero: the medal with the move count stamped on it, or a dashed coin
  // with words found on a loss.
  const mx = cx, my = 500, mr = 104;
  if (r.medal) {
    const ribbon = (pts, fill) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = P.line;
      ctx.stroke();
    };
    ribbon([[mx - 55, my - 210], [mx - 15, my - 90], [mx - 45, my - 80], [mx - 90, my - 210]], C.coral);
    ribbon([[mx + 55, my - 210], [mx + 15, my - 90], [mx + 45, my - 80], [mx + 90, my - 210]], C.mossDeep);
    ctx.fillStyle = P.line;
    ctx.beginPath();
    ctx.arc(mx + 6, my + 6, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = r.medal.face;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.save();
    ctx.setLineDash([2, 10]);
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = r.medal.rim;
    ctx.beginPath();
    ctx.arc(mx, my, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = C.charcoal;
    ctx.textAlign = 'center';
    ctx.font = `120px ${F.display}`;
    ctx.fillText(String(r.moves), mx, my + 42);
  } else {
    ctx.save();
    ctx.setLineDash([14, 12]);
    ctx.lineWidth = 6;
    ctx.strokeStyle = P.dashed;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = P.text;
    ctx.textAlign = 'center';
    ctx.font = `92px ${F.display}`;
    ctx.fillText(`${r.foundCount}/${r.totalWords}`, mx, my + 34);
  }

  // Caption
  ctx.fillStyle = P.ink;
  ctx.font = `700 52px ${F.slab}`;
  ctx.fillText(r.won ? `${r.totalWords} words · ${r.moves} moves` : `${r.foundCount} of ${r.totalWords} words`, cx, 690);

  // Jigsaw strip: a piece per word, found ones locked in, missing ones as
  // dashed outlines that never snapped.
  const s = 150, t = 30, gap = 12;
  const stripW = r.totalWords * s + (r.totalWords - 1) * gap;
  const sx = cx - stripW / 2, sy = 770;
  for (let i = 0; i < r.totalWords; i++) {
    const x = sx + i * (s + gap);
    const first = i === 0, last = i === r.totalWords - 1;
    if (i < r.foundCount) {
      ctx.save();
      ctx.translate(6, 8);
      piecePath(ctx, x, sy, s, t, first, last);
      ctx.fillStyle = P.line;
      ctx.fill();
      ctx.restore();
    }
  }
  for (let i = 0; i < r.totalWords; i++) {
    const x = sx + i * (s + gap);
    piecePath(ctx, x, sy, s, t, i === 0, i === r.totalWords - 1);
    if (i < r.foundCount) {
      ctx.fillStyle = i % 2 ? C.coralLight : C.coral;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = P.line;
      ctx.setLineDash([]);
      ctx.stroke();
    } else {
      ctx.save();
      ctx.setLineDash([14, 10]);
      ctx.lineWidth = 5;
      ctx.strokeStyle = P.dashed;
      ctx.stroke();
      ctx.restore();
    }
  }

  // What it cost: a chip per miss (✕) or paid hint (💡), in order.
  const chip = 72, cg = 16;
  const cw = r.costs.length * chip + Math.max(0, r.costs.length - 1) * cg;
  r.costs.forEach((c, i) => {
    const x = cx - cw / 2 + i * (chip + cg) + chip / 2, y = 1030;
    ctx.beginPath();
    ctx.arc(x, y, chip / 2, 0, Math.PI * 2);
    // Hints sit on gold so the bulb never melts into the background.
    ctx.fillStyle = c === 'x' ? P.chip : C.gold;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = P.line;
    ctx.stroke();
    if (c === 'x') {
      ctx.beginPath();
      ctx.moveTo(x - 12, y - 12);
      ctx.lineTo(x + 12, y + 12);
      ctx.moveTo(x + 12, y - 12);
      ctx.lineTo(x - 12, y + 12);
      ctx.lineWidth = 5;
      ctx.strokeStyle = P.cross;
      ctx.stroke();
    } else {
      ctx.font = `36px ${F.emoji}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = C.charcoal;
      ctx.fillText('💡', x, y + 13);
    }
  });

  // Sticker, slapped on at an angle.
  const st = r.sticker;
  ctx.save();
  ctx.translate(895, 520);
  ctx.rotate((9 * Math.PI) / 180);
  ctx.fillStyle = P.stickerShadow;
  ctx.beginPath();
  ctx.arc(0, 12, 119, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = P.line;
  ctx.beginPath();
  ctx.arc(0, 0, 119, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(0, 0, 115, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = st.color;
  ctx.beginPath();
  ctx.arc(0, 0, 103, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `80px ${F.emoji}`;
  ctx.fillText(st.emoji, 0, 6);
  ctx.fillStyle = C.charcoal;
  const words = st.label.split(' ');
  const labelLines = words.length > 1 && st.label.length > 9
    ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
    : [st.label];
  let fs = 30;
  ctx.font = `700 ${fs}px ${F.slab}`;
  while (labelLines.some(l => ctx.measureText(l).width > 170) && fs > 20) {
    fs -= 2;
    ctx.font = `700 ${fs}px ${F.slab}`;
  }
  labelLines.forEach((l, i) => ctx.fillText(l, 0, 46 + i * (fs + 2)));
  ctx.restore();

  // Footer
  ctx.font = `700 30px ${F.sans}`;
  const a = 'Your turn? ', b = 'meld.bythesquare.app';
  const fw = ctx.measureText(a + b).width;
  ctx.textAlign = 'left';
  ctx.fillStyle = P.soft;
  ctx.fillText(a, cx - fw / 2, CARD_H - 70);
  ctx.fillStyle = P.link;
  ctx.fillText(b, cx - fw / 2 + ctx.measureText(a).width, CARD_H - 70);

  return canvas;
}

export function cardBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
  });
}
