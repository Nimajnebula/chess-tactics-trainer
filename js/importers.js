// Pull a player's recent games straight from Chess.com or Lichess (no login needed).

import { cleanTitle } from './titles.js';

const lower = (s) => (s || '').trim().toLowerCase();
// { [key]: title } when the title is a known one, else nothing (so games stay small).
const titleField = (key, t) => (cleanTitle(t) ? { [key]: cleanTitle(t) } : {});

async function getJson(url, init) {
  const res = await fetch(url, init);
  if (res.status === 404) throw new Error('No player with that username was found.');
  if (res.status === 429) throw new Error('The site is rate-limiting requests. Wait a minute and try again.');
  if (!res.ok) throw new Error(`Request failed (${res.status}).`);
  return res;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The most games one import takes: the newest 500 (some players have tens of thousands).
export const MAX_GAMES = 500;

// One game from Chess.com's archive in this site's form, seen from `username`'s side.
function chessComGame(g, username, titled = new Map()) {
  const isWhite = lower(g.white?.username) === lower(username);
  const mine = (isWhite ? g.white : g.black)?.result;
  const theirs = (isWhite ? g.black : g.white)?.result;
  return {
    id: `chesscom:${g.uuid || g.url}`,
    site: 'Chess.com',
    url: g.url,
    pgn: g.pgn,
    date: g.end_time ? g.end_time * 1000 : null,
    timeClass: g.time_class,
    ...(g.time_control ? { timeControl: String(g.time_control) } : {}),
    userColor: isWhite ? 'w' : 'b',
    user: (isWhite ? g.white?.username : g.black?.username) || username,
    opponent: isWhite ? g.black?.username : g.white?.username,
    opponentTitle: cleanTitle(titled.get(lower(isWhite ? g.black?.username : g.white?.username))),
    ...titleField('userTitle', titled.get(lower(isWhite ? g.white?.username : g.black?.username))),
    ...ratings((isWhite ? g.white : g.black)?.rating, (isWhite ? g.black : g.white)?.rating),
    result: mine,
    how: mine === 'win' ? theirs : mine, // checkmated, resigned, timeout, agreed, ...
    opening: { url: g.eco || '', eco: (g.pgn.match(/\[ECO "([^"]*)"\]/) || [])[1] || '' },
    ...accuraciesOf(g),
  };
}

// Chess.com: list monthly archives, then walk back from the newest month. For big imports
// (over 100 games) a few months download at once. `onGames(batch)`
// receives each month's games as soon as they arrive, so analysis can start early.
// titled: Map(lowercase username -> title) from Chess.com's titled-player lists, for opponent titles.
// since: only games that ended after this time (ms), for checking a linked account for new games.
export async function chessComGames(username, { max = 10, timeClass = 'all', signal, onGames, titled = new Map(), since = null } = {}) {
  const user = lower(username);
  max = Math.min(max, MAX_GAMES);
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(user)}`;
  const { archives = [] } = await (await getJson(`${base}/games/archives`, { signal })).json();
  const months = [...archives].reverse().filter((url) => !since || monthEnd(url) > since);
  const parallel = max > 100 ? 4 : 1;
  const month = async (url) => {
    for (let tries = 0; ; tries++) {
      try {
        return (await (await getJson(url, { signal })).json()).games || [];
      } catch (err) {
        // Several downloads at once can hit Chess.com's rate limit: wait and try again.
        if (parallel === 1 || tries >= 3 || !/rate-limiting/.test(err.message)) throw err;
        await sleep(1500 * (tries + 1));
      }
    }
  };
  const games = [];
  for (let m = 0; m < months.length && games.length < max; m += parallel) {
    const chunk = await Promise.all(months.slice(m, m + parallel).map(month));
    for (const list of chunk) {
      const batch = [];
      for (const g of [...list].reverse()) {
        if (games.length >= max) break;
        if (g.rules !== 'chess' || !g.pgn) continue;
        if (since && (g.end_time || 0) * 1000 <= since) continue;
        if (timeClass !== 'all' && g.time_class !== timeClass) continue;
        const isWhite = lower(g.white?.username) === user;
        // Neither name matches: taking a side would save someone else's moves and rating as theirs.
        if (!isWhite && lower(g.black?.username) !== user) continue;
        const game = chessComGame(g, username, titled);
        games.push(game);
        batch.push(game);
      }
      if (batch.length) onGames?.(batch);
    }
  }
  return games;
}

// The end of the month a Chess.com archive URL (.../games/2026/12) covers, in ms (UTC).
export function monthEnd(url) {
  const m = String(url).match(/\/(\d{4})\/(\d{1,2})\/?$/);
  return m ? Date.UTC(+m[1], +m[2], 1) : Infinity;
}

// Checks that a player exists, and returns the name with the site's own capitals.
// Resolves { site, user } or throws with a message to show.
export async function lookupPlayer(site, username, { signal, fetchFn = fetch } = {}) {
  const user = lower(username);
  const url = site === 'lichess'
    ? `https://lichess.org/api/user/${encodeURIComponent(user)}`
    : `https://api.chess.com/pub/player/${encodeURIComponent(user)}`;
  const res = await fetchFn(url, { signal });
  if (res.status === 404) throw new Error(`No ${site === 'lichess' ? 'Lichess' : 'Chess.com'} player is called "${username.trim()}".`);
  if (res.status === 429) throw new Error('The site is rate-limiting requests. Wait a minute and try again.');
  if (!res.ok) throw new Error(`Could not check that username (${res.status}).`);
  const data = await res.json();
  if (data?.disabled || data?.closed) throw new Error('That account is closed.');
  return { site, user: (site === 'lichess' ? data.username : data.username || data.name) || username.trim() };
}

// { myRating, oppRating } with only the numbers that are known.
export function ratings(mine, theirs) {
  const out = {};
  if (Number.isFinite(+mine) && +mine > 0) out.myRating = +mine;
  if (Number.isFinite(+theirs) && +theirs > 0) out.oppRating = +theirs;
  return out;
}

// Ratings from PGN tags (WhiteElo, BlackElo) for the given side.
export function pgnRatings(pgn, userColor) {
  const tag = (k) => ((pgn || '').match(new RegExp(`\\[${k} "(\\d+)"\\]`)) || [])[1];
  const w = tag('WhiteElo'), b = tag('BlackElo');
  return userColor === 'w' ? ratings(w, b) : ratings(b, w);
}

const LICHESS_PERF = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', daily: 'correspondence', classical: 'classical' };

// How many games a Lichess player has (for the progress estimate). Null if unknown.
export async function lichessGameCount(username, timeClass = 'all', { signal } = {}) {
  try {
    const res = await fetch(`https://lichess.org/api/user/${encodeURIComponent(lower(username))}`, { signal });
    if (!res.ok) return null;
    const u = await res.json();
    const perf = LICHESS_PERF[timeClass];
    const n = perf ? u.perfs?.[perf]?.games : u.count?.all;
    return Number.isFinite(n) ? n : null;
  } catch { return null; }
}

function lichessGame(g, user) {
  if (g.variant !== 'standard' || !g.pgn) return null;
  const isWhite = lower(g.players?.white?.user?.name) === user;
  if (!isWhite && lower(g.players?.black?.user?.name) !== user) return null;
  const opp = isWhite ? g.players?.black : g.players?.white;
  return {
    id: `lichess:${g.id}`,
    site: 'Lichess',
    url: `https://lichess.org/${g.id}${isWhite ? '' : '/black'}`,
    pgn: g.pgn,
    date: g.createdAt || null,
    timeClass: g.speed,
    ...lichessClock(g),
    userColor: isWhite ? 'w' : 'b',
    user: (isWhite ? g.players?.white : g.players?.black)?.user?.name || user,
    opponent: opp?.user?.name || (opp?.aiLevel ? `Stockfish level ${opp.aiLevel}` : 'Anonymous'),
    opponentTitle: cleanTitle(opp?.user?.title),
    ...titleField('userTitle', (isWhite ? g.players?.white : g.players?.black)?.user?.title),
    ...ratings((isWhite ? g.players?.white : g.players?.black)?.rating, opp?.rating),
    result: g.winner ? (g.winner === (isWhite ? 'white' : 'black') ? 'win' : 'loss') : ['created', 'started', 'aborted', 'noStart', 'unknownFinish'].includes(g.status) ? null : 'draw',
    how: g.status, // mate, resign, outoftime, draw, ...
    opening: g.opening ? { eco: g.opening.eco || '', name: g.opening.name || '', ...(g.opening.ply ? { ply: g.opening.ply } : {}) } : null,
    // Lichess's own analysis, if the game was analyzed there: one score per move, from White's side.
    ...(Array.isArray(g.analysis) && g.analysis.length ? { evals: g.analysis.map((a) => ({ eval: a.eval, mate: a.mate })) } : {}),
    // Lichess's own accuracy and average centipawn loss, when the game has its server analysis.
    ...lichessStats(g),
  };
}

// Lichess: one streaming NDJSON export, newest first. Games reach `onGames` as they stream in.
// since: only games started after this time (ms).
export async function lichessGames(username, { max = 10, timeClass = 'all', signal, onGames, since = null } = {}) {
  const user = lower(username);
  const q = new URLSearchParams({ pgnInJson: 'true', clocks: 'true', evals: 'true', opening: 'true', accuracy: 'true' });
  q.set('max', String(Math.min(max, MAX_GAMES)));
  if (since) q.set('since', String(Math.floor(since)));
  const perf = LICHESS_PERF[timeClass];
  if (perf) q.set('perfType', perf);
  const res = await getJson(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?${q}`, {
    headers: { Accept: 'application/x-ndjson' },
    signal,
  });
  const games = [];
  const take = (lines) => {
    const batch = [];
    for (const line of lines) {
      if (!line.trim()) continue;
      const g = lichessGame(JSON.parse(line), user);
      if (g) { games.push(g); batch.push(g); }
    }
    if (batch.length) onGames?.(batch);
  };
  if (res.body?.getReader) {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const cut = buf.lastIndexOf('\n');
      if (cut < 0) continue;
      take(buf.slice(0, cut).split('\n'));
      buf = buf.slice(cut + 1);
    }
    take([buf + dec.decode()]);
  } else {
    take((await res.text()).split('\n'));
  }
  return games;
}

// Games pasted as PGN text (fallback / offline). The player is matched by name in the headers.
export function pgnGames(text, username) {
  // (the caller keeps at most MAX_GAMES of these)
  const user = lower(username);
  // Lichess broadcasts write comments back to back ("{ [%eval 0.3] } { Inaccuracy. }"), which the
  // PGN reader rejects, so each run of comments is merged into one.
  const chunks = text.replace(/\r/g, '').split(/\n\s*\n(?=\[Event )/).map((s) => s.trim().replace(/\}\s*\{/g, ' ')).filter(Boolean);
  return chunks.map((pgn, i) => {
    const tag = (k) => (pgn.match(new RegExp(`\\[${k} "([^"]*)"\\]`)) || [])[1] || '';
    const isWhite = !user || lower(tag('White')) === user;
    return {
      id: `pgn:${hash(pgn)}`,
      site: /lichess/i.test(tag('Site')) ? 'Lichess' : /chess\.com/i.test(tag('Site')) ? 'Chess.com' : 'PGN',
      url: /^https?:/.test(tag('Link') || tag('Site')) ? tag('Link') || tag('Site') : null,
      pgn,
      date: Date.parse(tag('UTCDate').replace(/\./g, '-') || tag('Date').replace(/\./g, '-')) || null,
      timeClass: null,
      ...(/^[\d+/]+$/.test(tag('TimeControl')) ? { timeControl: tag('TimeControl') } : {}),
      userColor: isWhite ? 'w' : 'b',
      ...(tag(isWhite ? 'White' : 'Black') ? { user: tag(isWhite ? 'White' : 'Black') } : {}),
      opponent: isWhite ? tag('Black') : tag('White'),
      opponentTitle: cleanTitle(isWhite ? tag('BlackTitle') : tag('WhiteTitle')),
      ...titleField('userTitle', isWhite ? tag('WhiteTitle') : tag('BlackTitle')),
      ...pgnRatings(pgn, isWhite ? 'w' : 'b'),
      how: tag('Termination'),
    };
  });
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

// Chess.com's own accuracy for a game, once someone has run Game Review on it there:
// { accuracies: { w, b } } to spread into a game, or nothing.
export function accuraciesOf(g) {
  const a = g?.accuracies;
  return Number.isFinite(a?.white) && Number.isFinite(a?.black) ? { accuracies: { w: a.white, b: a.black, site: 'Chess.com' } } : {};
}

// Lichess's own numbers from a game export (players.white.analysis): { accuracies, acpl }.
export function lichessStats(g) {
  const w = g?.players?.white?.analysis, b = g?.players?.black?.analysis;
  const out = {};
  if (Number.isFinite(w?.accuracy) && Number.isFinite(b?.accuracy)) out.accuracies = { w: w.accuracy, b: b.accuracy, site: 'Lichess' };
  if (Number.isFinite(w?.acpl) && Number.isFinite(b?.acpl)) out.acpl = { w: w.acpl, b: b.acpl, site: 'Lichess' };
  return out;
}

// A Lichess game's clock in Chess.com's form: { timeControl: "180+2" } (seconds + increment),
// or "1/<seconds>" for correspondence. Nothing when the game has neither.
export function lichessClock(g) {
  if (g?.clock && Number.isFinite(+g.clock.initial)) return { timeControl: `${+g.clock.initial}+${+g.clock.increment || 0}` };
  if (Number.isFinite(+g?.daysPerTurn) && +g.daysPerTurn > 0) return { timeControl: `1/${+g.daysPerTurn * 86400}` };
  return {};
}

// Ratings and time control of the game a puzzle came from, looked up again on the site, for
// puzzles saved before these were kept. p: { site, gameUrl, gameId, date, userColor }.
// user: the player's username on that site (Chess.com's game lists are per player).
// Returns { myRating, oppRating, timeControl, timeClass } with what was found, or null.
export async function lookupGameDetails(p, { user = '', signal, fetchFn = fetch } = {}) {
  const pick = (g, white, black, tc, speed) => {
    if (!g) return null;
    const out = { ...ratings(p.userColor === 'b' ? black : white, p.userColor === 'b' ? white : black) };
    if (tc) out.timeControl = String(tc);
    if (speed) out.timeClass = speed;
    return Object.keys(out).length ? out : null;
  };
  const url = p?.gameUrl || '';
  const liId = p?.gameId?.startsWith('lichess:') ? p.gameId.slice(8) : (url.match(/lichess\.org\/(\w{8})/) || [])[1];
  if (liId) {
    const res = await fetchFn(`https://lichess.org/game/export/${liId}?moves=false&clocks=false&evals=false&opening=false`, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const g = await res.json();
    return pick(g, g.players?.white?.rating, g.players?.black?.rating, lichessClock(g).timeControl, g.speed);
  }
  if (/chess\.com\//.test(url) && user && p.date) {
    const d = new Date(p.date);
    // The game is listed in the month it ended: try that month, then the next one.
    for (const k of [0, 1]) {
      const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1));
      const res = await fetchFn(`https://api.chess.com/pub/player/${encodeURIComponent(lower(user))}/games/${m.getUTCFullYear()}/${String(m.getUTCMonth() + 1).padStart(2, '0')}`, { signal });
      if (!res.ok) continue;
      const { games = [] } = await res.json();
      const g = games.find((x) => x.url === url);
      if (g) return pick(g, g.white?.rating, g.black?.rating, g.time_control, g.time_class);
    }
  }
  return null;
}

// One of your analyzed games again with its moves, so it can be gone through. The saved record has
// no PGN: they would fill the browser's storage. game: { id, url, date, user, userColor }.
export async function fetchGame(game, { user = game?.user, signal, fetchFn = fetch } = {}) {
  const ok = async (res) => {
    if (!res.ok) throw new Error(res.status === 429 ? 'The site is busy. Wait a minute and try again.' : 'That game could not be found on its site.');
    return res.json();
  };
  const li = game?.id?.startsWith('lichess:') ? game.id.slice(8) : (game?.url?.match(/lichess\.org\/(\w{8})/) || [])[1];
  if (li) {
    const g = await ok(await fetchFn(`https://lichess.org/game/export/${li}?pgnInJson=true&clocks=true&evals=true&opening=true&accuracy=true`, { signal, headers: { Accept: 'application/json' } }));
    const side = game.userColor === 'b' ? g.players?.black : g.players?.white;
    const found = lichessGame(g, lower(side?.user?.name));
    if (found) return { ...found, id: game.id };
  } else if (/chess\.com\//.test(game?.url || '') && user && game.date) {
    const d = new Date(game.date);
    for (const k of [0, 1]) {
      const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1));
      if (m > Date.now()) break;
      const { games = [] } = await ok(await fetchFn(`https://api.chess.com/pub/player/${encodeURIComponent(lower(user))}/games/${m.getUTCFullYear()}/${String(m.getUTCMonth() + 1).padStart(2, '0')}`, { signal }));
      const g = games.find((x) => x.url === game.url);
      if (g?.pgn) return { ...chessComGame(g, user), id: game.id };
    }
  }
  throw new Error('The moves of this game are not saved, so it can\'t be opened.');
}

// The moves and clock times of many saved games at once, for games imported before clock times were
// kept. Lichess answers a hundred games in one request; Chess.com answers a month at a time.
// userOf(game): whose game list to ask Chess.com for. onGame(game, { pgn, timeControl }) for each
// one found, onMiss(game) for each one that wasn't.
export async function fetchClocks(games, { userOf = (g) => g.user, onGame, onMiss = () => {}, keepGoing = () => true, fetchFn = fetch } = {}) {
  const liId = (g) => (g.id?.startsWith('lichess:') ? g.id.slice(8) : (g.url?.match(/lichess\.org\/(\w{8})/) || [])[1]);
  const li = games.filter(liId), cc = games.filter((g) => !liId(g));
  for (let k = 0; k < li.length && keepGoing(); k += 100) {
    const part = li.slice(k, k + 100);
    let found = new Map();
    try {
      const res = await fetchFn('https://lichess.org/api/games/export/_ids?pgnInJson=true&clocks=true', { method: 'POST', body: part.map(liId).join(','), headers: { Accept: 'application/x-ndjson', 'Content-Type': 'text/plain' } });
      if (!res.ok) throw new Error(`Lichess answered ${res.status}`);
      found = new Map((await res.text()).split('\n').filter((x) => x.trim()).map((x) => JSON.parse(x)).map((g) => [g.id, g]));
    } catch (err) { console.warn(err); }
    for (const g of part) {
      const x = found.get(liId(g));
      if (x?.pgn) onGame(g, { pgn: x.pgn, ...lichessClock(x) }); else onMiss(g);
    }
  }
  const months = new Map(); // one month answers for every game in it
  const once = (url, opts) => {
    if (!months.has(url)) months.set(url, fetchFn(url, opts).then(async (r) => ({ ok: r.ok, status: r.status, body: r.ok ? await r.json() : null })));
    return months.get(url).then((r) => ({ ok: r.ok, status: r.status, json: async () => r.body }));
  };
  for (const g of cc) {
    if (!keepGoing()) return;
    let x;
    try { x = await fetchGame(g, { user: userOf(g), fetchFn: once }); } catch (err) { console.warn(err); onMiss(g); continue; }
    onGame(g, x);
  }
}

// Look a Lichess game up again, for its accuracy once it has been analyzed on Lichess.
// Returns { accuracies, acpl } (either may be missing) or null.
export async function lichessGameStats(game, { signal } = {}) {
  const id = game?.id?.startsWith('lichess:') ? game.id.slice(8) : (game?.url?.match(/lichess\.org\/(\w{8})/) || [])[1];
  if (!id) return null;
  const res = await getJson(`https://lichess.org/game/export/${id}?evals=true&accuracy=true&moves=false&clocks=false`, { signal, headers: { Accept: 'application/json' } });
  const st = lichessStats(await res.json());
  return st.accuracies || st.acpl ? st : null;
}

// Look a Chess.com game up again for its accuracy (it appears once the game has been reviewed
// on Chess.com, which may be after it was imported). game: { url, pgn, date, userColor }.
// Returns { w, b } or null.
export async function chessComAccuracies(game, { signal } = {}) {
  if (!game?.url || !/chess\.com\//.test(game.url)) return null;
  const tag = (k) => (game.pgn?.match(new RegExp(`\\[${k} "([^"]*)"\\]`)) || [])[1] || '';
  const user = game.userColor === 'b' ? tag('Black') : tag('White');
  const end = tag('EndDate') || tag('UTCDate') || tag('Date');
  const m = end.match(/^(\d{4})\.(\d{2})/);
  const when = m ? [m[1], m[2]] : game.date ? [String(new Date(game.date).getUTCFullYear()), String(new Date(game.date).getUTCMonth() + 1).padStart(2, '0')] : null;
  if (!user || !when) return null;
  const res = await getJson(`https://api.chess.com/pub/player/${encodeURIComponent(lower(user))}/games/${when[0]}/${when[1]}`, { signal });
  const { games = [] } = await res.json();
  const found = games.find((g) => g.url === game.url);
  return accuraciesOf(found).accuracies || null;
}
