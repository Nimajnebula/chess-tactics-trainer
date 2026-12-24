// Friends: the names, the words, and a friend's brilliant move as a puzzle. Pure, so it can be tested
// in Node; js/friends-view.js puts it on the page and supabase/friends.sql decides who sees what.
import { fromShared, hash } from './daily.js';

const SITE = { chesscom: 'Chess.com', lichess: 'Lichess' };
const NAME = /^[A-Za-z0-9_-]{2,40}$/;

// { id, names: [{ site, user }] } from the database -> { id, name, names }, or null when it makes no
// sense. The Chess.com name comes first, as everywhere on the site.
export function person(row) {
  const names = (Array.isArray(row?.names) ? row.names : []).filter((n) => SITE[n?.site] && NAME.test(n.user || ''));
  return row?.id ? { id: String(row.id), name: names[0]?.user || 'A player', names: names.map((n) => ({ site: n.site, siteName: SITE[n.site], user: n.user })) } : null;
}

// One move as the database gives it -> a puzzle for the Train board, or null. A friend's browser
// wrote it, so the position and every move are checked like any shared puzzle (fromShared).
export function friendPuzzle(row, friends) {
  const by = friends.find((f) => f.id === row?.friend);
  if (!by || typeof row.win !== 'number' || !(row.win >= 0 && row.win <= 100)) return null;
  const me = { name: row.user, elo: row.user_elo, title: row.user_title }, them = { name: row.opponent, elo: row.opponent_elo, title: row.opponent_title };
  const [w, b] = row.side === 'w' ? [me, them] : [them, me];
  const p = fromShared({ fen: row.fen, solution: row.solution, category: 'positional', side: row.side, themes: [], last_move: row.last_move, mate: row.mate, move_no: row.move_no, best_win: row.win,
    white: w.name, black: b.name, white_elo: w.elo, black_elo: b.elo, white_title: w.title, black_title: b.title, time_class: row.time_class, time_control: row.time_control, site: row.site });
  if (!p) return null;
  const id = `friend:${hash(`${p.fen}|${p.solution.join(' ')}`).toString(36)}`;
  const date = Number.isFinite(row.date) && row.date > 0 && row.date < 8.64e15 ? row.date : null;
  return { ...p, id, gameId: id, category: 'brilliant', community: true, friend: by.id, by: by.name, opponent: p.players?.[row.side === 'w' ? 'b' : 'w']?.name || null, date };
}

// Everything the page shows, checked. progress: { id: { attempts, solved } } for puzzles played here.
export function readPage(data, progress = {}) {
  const people = (list) => (Array.isArray(list) ? list : []).map(person).filter(Boolean);
  const friends = people(data?.friends).sort((a, b) => a.name.localeCompare(b.name));
  const seen = new Set();
  const moves = (Array.isArray(data?.moves) ? data.moves : []).map((r) => friendPuzzle(r, friends))
    .filter((p) => p && !seen.has(p.id) && seen.add(p.id))
    .map((p) => ({ ...p, attempts: progress[p.id]?.attempts || 0, solved: progress[p.id]?.solved || 0 }))
    .sort((a, b) => (b.date || 0) - (a.date || 0));
  return { friends, asking: people(data?.asking), sent: people(data?.sent), moves };
}

export const toFind = (moves) => moves.filter((p) => !p.solved);

/* ---------- Words. Before a puzzle is solved they never name the move or how it stands. ---------- */
export const foundLine = (p) => `${p.by} found a brilliant move here. Can you?`;
export const doneLine = (p) => `${p.by} played ${p.bestSan} in the game.`;
export const newsText = ({ asking, moves }) => {
  const fresh = moves.filter((p) => !p.attempts).length;
  return asking.length ? { n: asking.length, text: `friend request${asking.length === 1 ? '' : 's'}` }
    : fresh ? { n: fresh, text: `brilliant move${fresh === 1 ? '' : 's'} by friends` } : null;
};
export const feedText = (moves) => {
  const left = toFind(moves).length;
  return left ? `${left} still to find.` : 'You have found them all.';
};

// What the database answers when a request can't be sent, in plain words.
export const FRIEND_ERRORS = {
  no_account: 'Connect your own Chess.com or Lichess account first, so your friends know it is you.',
  no_player: 'Nobody here has connected that account yet. Check the name and the site, or ask them to join.',
  yourself: 'That is your own account.',
  already: 'You are friends already.',
  too_many: 'That is a lot of names for one day. Try again tomorrow.',
};
