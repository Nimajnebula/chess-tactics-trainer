// Both players of a puzzle, for the line under the card's top row: White's and Black's names,
// with their ratings shown only once the puzzle is over (solved or shown), so a rating gap
// can't hint at who is winning.
import { titleBadge, opponentTitle, cleanTitle } from './titles.js';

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
  if (!p || p.weekly || p.community) return []; // shared puzzles leave names out on purpose
  if (p.category === 'master') {
    return [
      { color: 'w', name: p.white || 'White', elo: num(p.whiteElo), title: cleanTitle(p.whiteTitle), you: false },
      { color: 'b', name: p.black || 'Black', elo: num(p.blackElo), title: cleanTitle(p.blackTitle), you: false },
    ];
  }
  const mine = p.userColor === 'b' ? 'b' : 'w';
  const you = { color: mine, name: p.user || game?.user || me || 'You', elo: num(p.myRating ?? game?.myRating), title: '', you: true };
  const them = { color: mine === 'w' ? 'b' : 'w', name: p.opponent || 'Opponent', elo: num(p.oppRating ?? game?.oppRating), title: opponentTitle(p), you: false };
  return mine === 'w' ? [you, them] : [them, you];
}

// The players line. done: show the ratings.
export function playersHtml(p, { done = false, esc, game, me } = {}) {
  const list = puzzlePlayers(p, { game, me });
  if (!list.length) return '';
  const one = (x) => `<span class="pl ${x.color}${x.you ? ' you' : ''}"><i class="pz-dot" aria-hidden="true"></i>`
    + `<span class="nm">${titleBadge(x.title)}${esc(x.name)}</span>`
    + `${done && x.elo ? ` <b class="elo" title="Rating">${x.elo}</b>` : ''}</span>`;
  return `<p class="pz-players" aria-label="Players">${one(list[0])}<span class="vs">vs</span>${one(list[1])}</p>`;
}
