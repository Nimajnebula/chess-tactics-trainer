// Both players of a puzzle, for the line under the card's top row: White's and Black's names,
// with their ratings shown only once the puzzle is over (solved or shown), so a rating gap
// can't hint at who is winning.
import { titleBadge, opponentTitle, userTitle, cleanTitle } from './titles.js';

const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : null);
const tag = (pgn, k) => (String(pgn || '').match(new RegExp(`\\[${k} "([^"]*)"\\]`)) || [])[1] || '';

// The ratings in a PGN's WhiteElo and BlackElo tags: { whiteElo, blackElo } with the known ones.
export function pgnElos(pgn) {
  const out = {};
  const w = num(tag(pgn, 'WhiteElo')), b = num(tag(pgn, 'BlackElo'));
  if (w) out.whiteElo = w;
  if (b) out.blackElo = b;
  return out;
}

// [white, black], each { color, name, elo, title, you }.
// game: the saved game record (for puzzles made before ratings were saved with each puzzle).
// me: the user's own name, when the puzzle doesn't carry it.
export function puzzlePlayers(p, { game = null, me = '' } = {}) {
  if (!p) return [];
  if (p.category === 'basic') return []; // a made-up position: nobody played it
  // Shared puzzles (move of the day, other players'): the names they were shared with, if any.
  if (p.daily || p.weekly || p.community) {
    const pl = p.players;
    // The move of the day always shows its players line: White and Black when the row was
    // shared before names were kept (and isn't one of your own positions).
    if (!pl?.w?.name && !pl?.b?.name) return p.daily ? [{ color: 'w', name: 'White', elo: null, title: '', you: false }, { color: 'b', name: 'Black', elo: null, title: '', you: false }] : [];
    const side = (c) => ({ color: c, name: pl[c]?.name || (c === 'w' ? 'White' : 'Black'), elo: num(pl[c]?.elo), title: cleanTitle(pl[c]?.title), you: false });
    return [side('w'), side('b')];
  }
  if (p.category === 'master') {
    return [
      { color: 'w', name: p.white || 'White', elo: num(p.whiteElo), title: cleanTitle(p.whiteTitle), you: false },
      { color: 'b', name: p.black || 'Black', elo: num(p.blackElo), title: cleanTitle(p.blackTitle), you: false },
    ];
  }
  const mine = p.userColor === 'b' ? 'b' : 'w';
  const you = { color: mine, name: p.user || game?.user || me || 'You', elo: num(p.myRating ?? game?.myRating), title: userTitle(p, game), you: true };
  const them = { color: mine === 'w' ? 'b' : 'w', name: p.opponent || 'Opponent', elo: num(p.oppRating ?? game?.oppRating), title: opponentTitle(p), you: false };
  return mine === 'w' ? [you, them] : [them, you];
}

const FRACTIONS = { 15: '¼', 30: '½', 45: '¾' };
const SPEEDS = { ultrabullet: 'UltraBullet', bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical', daily: 'Daily', correspondence: 'Correspondence' };

// A time control as players write it: "180+2" -> "3+2", "600" -> "10+0", "30+0" -> "½+0",
// "1/86400" -> "1 day per move". Anything else gives ''.
export function formatTimeControl(tc) {
  const s = String(tc ?? '').trim();
  const daily = s.match(/^1\/(\d+)$/);
  if (daily) {
    const days = Math.round(+daily[1] / 86400);
    return days >= 1 ? `${days} day${days === 1 ? '' : 's'} per move` : '';
  }
  const m = s.match(/^(\d+)(?:\+(\d+))?$/);
  if (!m) return '';
  const base = +m[1];
  const min = FRACTIONS[base] || (base % 60 === 0 ? String(base / 60) : String(Math.round(base / 6) / 10));
  return `${min}+${+(m[2] || 0)}`;
}

// "Blitz · 3+2", "Rapid", "10+0", or '' when nothing is known.
export function timeControlLabel(p, game = null) {
  const speed = SPEEDS[String(p?.timeClass || game?.timeClass || '').toLowerCase()] || '';
  return [speed, formatTimeControl(p?.timeControl || game?.timeControl)].filter(Boolean).join(' · ');
}

// The site a puzzle's or game's game was played on, for its label: read from the game's own link
// or id first (the one thing that can't be wrong), then the saved label. "Lichess", "Chess.com",
// or the saved label as it is (PGN, a shared puzzle...).
export function siteOf(p) {
  const where = `${p?.gameUrl || p?.url || ''} ${String(p?.gameId || p?.id || '').replace(/^master:/, '')}`;
  if (/lichess\.org|(^|\s)lichess:/i.test(where)) return 'Lichess';
  if (/chess\.com|(^|\s)chesscom:/i.test(where)) return 'Chess.com';
  if (/^lichess$/i.test(p?.site || '')) return 'Lichess';
  if (/^chess\.com$/i.test(p?.site || '')) return 'Chess.com';
  return p?.site || '';
}

// Whether a puzzle from your own games is missing details that its site can give again.
export function needsDetails(p, game = null) {
  if (!p || p.weekly || p.category === 'master') return false;
  if (!/lichess|chess\.com/i.test(`${p.site} ${p.gameUrl}`)) return false;
  return num(p.myRating ?? game?.myRating) == null || num(p.oppRating ?? game?.oppRating) == null || !(p.timeControl || game?.timeControl);
}

// The players line. done: show the ratings and the time control.
export function playersHtml(p, { done = false, esc, game, me } = {}) {
  const list = puzzlePlayers(p, { game, me });
  if (!list.length) return '';
  const tc = done ? timeControlLabel(p, game) : '';
  const one = (x) => `<span class="pl ${x.color}${x.you ? ' you' : ''}"><i class="pz-dot" aria-hidden="true"></i>`
    + `<span class="nm">${titleBadge(x.title)}${esc(x.name)}</span>`
    + `${done && x.elo ? ` <b class="elo" title="Rating">${x.elo}</b>` : ''}</span>`;
  return `<p class="pz-players" aria-label="Players">${one(list[0])}<span class="vs">vs</span>${one(list[1])}`
    + `${tc ? `<span class="tc" title="Time control">${esc(tc)}</span>` : ''}</p>`;
}
