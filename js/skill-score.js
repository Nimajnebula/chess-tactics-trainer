// Turns what your games say about one skill into a rating from 0 to 100, the way Aimchess frames
// it: against players of your own strength. 50 is typical for your rating and speed, and 70 means
// better than about 70% of them. Two corrections keep it honest:
//   - each game is compared with what is typical for its speed, your rating, the opponent's
//     rating, your color and how deep the import looked, so bullet games or strong opponents don't drag a rating down;
//   - a handful of games is mostly luck, so a rating starts at 50 and moves away from it only as
//     far as the number of games supports.
// Pure, no DOM. The peer numbers are in js/skill-peers.js.
import { PEERS } from './skill-peers.js';

// How to read each area from a game's record (js/skill-stats.js): value(sk) -> [total, count] or
// null. up: true when more is better.
const pair = (key) => (sk) => (sk?.[key]?.[1] ? sk[key] : null);
const FLAG = 0.5;
const one = (key) => (sk) => (Number.isFinite(sk?.[key]) ? [sk[key], 1] : null);
export const AREA_VALUES = {
  tactics: { up: true, value: pair('tac') },
  safety: { up: false, value: pair('safe') },
  opening: { up: true, value: one('op') },
  positional: { up: false, value: pair('pos') },
  // Points scored in endgames beyond what the position you entered them with was worth.
  endgame: { up: true, value: (sk) => (sk?.end ? [sk.end[0] - sk.end[1], 1] : null) },
  converting: { up: true, value: one('conv') },
  defense: { up: true, value: one('def') },
  // The lead on the clock, less half the chances you still had whenever your flag fell.
  time: { up: true, value: (sk) => (Number.isFinite(sk?.clk) ? [sk.clk - FLAG * (sk.flag || 0), 1] : null) },
};

/* ---------- Ratings on one scale ---------- */
// Chess.com ratings and the Lichess ratings of the same players. Bullet and blitz: ChessGoals'
// published comparison. Rapid: ChessDojo's 2024 comparison (Lichess classical, its nearest speed).
const TO_LICHESS = {
  bullet: [[400, 1000], [1000, 1370], [1320, 1600], [1650, 1840], [1980, 2070], [2310, 2300], [2900, 2720]],
  blitz: [[400, 1000], [1200, 1530], [1450, 1730], [1700, 1930], [1950, 2140], [2200, 2340], [2650, 2700]],
  rapid: [[550, 1250], [950, 1500], [1350, 1730], [1750, 1970], [2050, 2150], [2275, 2310], [2550, 2470]],
};
export function toLichess(rating, speed = 'blitz') {
  const t = TO_LICHESS[speed] || TO_LICHESS.blitz;
  let i = 1;
  while (i < t.length - 1 && rating > t[i][0]) i++;
  const [[x0, y0], [x1, y1]] = [t[i - 1], t[i]];
  return Math.round(y0 + ((rating - x0) * (y1 - y0)) / (x1 - x0));
}

// The speed whose peers a game is compared with (slower games than rapid count as rapid).
export const peerSpeed = (timeClass) => ({ ultraBullet: 'bullet', bullet: 'bullet', blitz: 'blitz' }[timeClass] || (timeClass ? 'rapid' : 'blitz'));

export const PEER_NODES = 6000; // how much Stockfish searched per position in the peer games
export const RATING_RANGE = [1000, 2600]; // the ratings the peer games cover; outside it, the nearest end counts
const clamp = (x, [lo, hi]) => Math.max(lo, Math.min(hi, x));

// Where a saved game sits among the peers: { speed, rating, gap, black }. fallback: the rating to
// use for a game that carries none.
export function placeOf(g, fallback = null) {
  const speed = peerSpeed(g.timeClass);
  const onLichess = /lichess/i.test(g.site || '');
  const conv = (r) => (onLichess ? r : toLichess(r, speed));
  const mine = Number.isFinite(g.myRating) ? conv(g.myRating) : fallback;
  if (mine == null) return null;
  const gap = Number.isFinite(g.myRating) && Number.isFinite(g.oppRating) ? conv(g.oppRating) - mine : 0;
  return { speed, rating: clamp(mine, RATING_RANGE), gap: clamp(gap, [-600, 600]), black: g.userColor === 'b' ? 1 : 0 };
}

// The typical value for a player in this place.
export const typical = (peer, at) => peer.at[at.speed] + (peer.nodes || 0) * Math.log((at.nodes || PEER_NODES) / PEER_NODES) + (peer.rating * (at.rating - 1600)) / 400 + (peer.gap * at.gap) / 400 + peer.black * (at.black ? 1 : 0);

// The share of a normal population below z (Zelen and Severo's approximation).
export function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = 0.3989422804 * Math.exp((-z * z) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - tail : tail;
}

// obs: [{ v: [total, count], at }]. Returns null without any, else
// { score 0..100, z, trust 0..1 (how much of the rating is your games rather than the starting 50),
//   you, peers (average values), n (count) }.
export function skillScore(obs, { up, peer }) {
  let n = 0, total = 0, expected = 0;
  for (const { v, at } of obs) { n += v[1]; total += v[0]; expected += v[1] * typical(peer, at); }
  if (!n) return null;
  const you = total / n, peers = expected / n;
  const spread = peer.between ** 2;
  const trust = spread / (spread + peer.within ** 2 / n);
  const z = ((up ? 1 : -1) * (you - peers)) / peer.between;
  // The expected share of peers below you, given how sure the games make us.
  const score = Math.round(100 * normalCdf((trust * z) / Math.sqrt(2 - trust)));
  return { score: clamp(score, [1, 99]), z, trust, you, peers, n };
}

export const scoreArea = (key, obs) => skillScore(obs, { ...AREA_VALUES[key], peer: PEERS[key] });
