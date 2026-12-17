// The Train page's "members' lounge" parts: greeting, stat cards, puzzle title and the up-next strip.
// Pure functions, so they can be tested in Node without a browser.
const DAY = 86400000;
const FILES = 'abcdefgh';

// Local calendar day, as YYYY-MM-DD.
export function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function partOfDay(t) {
  const h = new Date(t).getHours();
  return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : 'evening';
}

// "TUESDAY EVENING": the small line above the Train greeting.
export function eyebrow(t) {
  const day = new Date(t).toLocaleDateString('en-US', { weekday: 'long' });
  return `${day} ${partOfDay(t)}`;
}

// Days in a row with at least one review, counting back from today (or from yesterday,
// so a streak is not lost before today's first puzzle).
export function streak(days, now = Date.now()) {
  const set = new Set(days);
  let t = now;
  if (!set.has(dayKey(t))) t -= DAY;
  let n = 0;
  // Step back a day at a time; noon avoids daylight-saving edges.
  const noon = new Date(t); noon.setHours(12, 0, 0, 0);
  for (let d = noon.getTime(); set.has(dayKey(d)); d -= DAY) n++;
  return n;
}

// Numbers for the stat cards.
export function stats(puzzles, days = [], now = Date.now()) {
  const attempts = puzzles.reduce((s, p) => s + (p.attempts || 0), 0);
  const solved = puzzles.reduce((s, p) => s + (p.solved || 0), 0);
  const reviewDays = new Set(days);
  for (const p of puzzles) if (p.last) reviewDays.add(dayKey(p.last));
  return {
    fresh: puzzles.filter((p) => !p.attempts).length,
    total: puzzles.length,
    streak: streak(reviewDays, now),
    solvedPct: attempts ? Math.round((100 * solved) / attempts) : null,
  };
}

// The big greeting line on the Train page.
export function headline({ fresh, total }, name = '', now = Date.now()) {
  const hi = `Good ${partOfDay(now)}${name ? `, ${name}` : ''}.`;
  if (!total) return `${hi} Let's find the tactics in your games.`;
  if (!fresh) return `${hi} Ready for a puzzle?`;
  return `${hi} ${fresh} new puzzle${fresh === 1 ? '' : 's'} to try.`;
}

const SIDE = { w: 'White', b: 'Black' };
// The puzzle card's title: who moves and what to look for.
export function titleFor(p) {
  const side = SIDE[p.userColor] || 'White';
  if (p.category === 'missed_win') return `${side} to play and win`;
  if (p.category === 'blunder') return `${side} to play: find a better move`;
  if (p.category === 'positional') return `${side} to play: find the quiet move`;
  return `${p.player || side} to play`;
}

// The next few puzzles after the one on the board.
export function upNext(queue, currentId, n = 5) {
  return queue.filter((p) => p.id !== currentId).slice(0, n);
}

// A small static board for the up-next strip.
export function miniBoardHtml(fen, orientation = 'w', lastMove = null) {
  const rows = String(fen).split(' ')[0].split('/');
  const grid = rows.map((row) => {
    const out = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) out.push(null);
      else out.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase());
    }
    return out;
  });
  const lm = lastMove ? [lastMove.slice(0, 2), lastMove.slice(2, 4)] : [];
  const ranks = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const files = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  let html = '';
  for (const r of ranks) {
    for (const f of files) {
      const sq = FILES[f] + (8 - r);
      const dark = (f + (8 - r)) % 2 === 1 ? ' dark' : '';
      const last = lm.includes(sq) ? ' last' : '';
      const pc = grid[r]?.[f];
      html += `<i class="ms${dark}${last}">${pc ? `<b class="pc ${pc}"></b>` : ''}</i>`;
    }
  }
  return `<div class="mini" aria-hidden="true">${html}</div>`;
}

// The position after a list of moves (SAN) from the start, for opening thumbnails.
import { Chess } from './vendor/chess.js';
export function positionAfter(sans = []) {
  const c = new Chess();
  let last = null;
  for (const san of sans) {
    try { const m = c.move(san); last = m.from + m.to; } catch { break; }
  }
  return { fen: c.fen(), lastMove: last };
}

// Colour for a percentage where 50 is level: good, even or bad.
export const tone = (pct) => (pct == null ? 'none' : pct >= 55 ? 'good' : pct < 45 ? 'bad' : 'even');
