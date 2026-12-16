// Pull a player's recent games straight from Chess.com or Lichess (no login needed).

const lower = (s) => (s || '').trim().toLowerCase();

async function getJson(url, init) {
  const res = await fetch(url, init);
  if (res.status === 404) throw new Error('No player with that username was found.');
  if (res.status === 429) throw new Error('The site is rate-limiting requests. Wait a minute and try again.');
  if (!res.ok) throw new Error(`Request failed (${res.status}).`);
  return res;
}

// Chess.com: list monthly archives, then walk back from the newest month.
export async function chessComGames(username, { max = 10, timeClass = 'all', signal } = {}) {
  const user = lower(username);
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(user)}`;
  const { archives = [] } = await (await getJson(`${base}/games/archives`, { signal })).json();
  const games = [];
  for (const url of [...archives].reverse()) {
    if (games.length >= max) break;
    const { games: month = [] } = await (await getJson(url, { signal })).json();
    for (const g of [...month].reverse()) {
      if (g.rules !== 'chess' || !g.pgn) continue;
      if (timeClass !== 'all' && g.time_class !== timeClass) continue;
      const isWhite = lower(g.white?.username) === user;
      const mine = (isWhite ? g.white : g.black)?.result;
      const theirs = (isWhite ? g.black : g.white)?.result;
      games.push({
        id: `chesscom:${g.uuid || g.url}`,
        site: 'Chess.com',
        url: g.url,
        pgn: g.pgn,
        date: g.end_time ? g.end_time * 1000 : null,
        timeClass: g.time_class,
        userColor: isWhite ? 'w' : 'b',
        opponent: isWhite ? g.black?.username : g.white?.username,
        result: mine,
        how: mine === 'win' ? theirs : mine, // checkmated, resigned, timeout, agreed, ...
        opening: { url: g.eco || '', eco: (g.pgn.match(/\[ECO "([^"]*)"\]/) || [])[1] || '' },
      });
      if (games.length >= max) break;
    }
  }
  return games;
}

// Lichess: one streaming NDJSON export, newest first.
export async function lichessGames(username, { max = 10, timeClass = 'all', signal } = {}) {
  const user = lower(username);
  const q = new URLSearchParams({ max: String(max), pgnInJson: 'true', clocks: 'false', evals: 'false', opening: 'true' });
  const perf = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', daily: 'correspondence', classical: 'classical' }[timeClass];
  if (perf) q.set('perfType', perf);
  const res = await getJson(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?${q}`, {
    headers: { Accept: 'application/x-ndjson' },
    signal,
  });
  const text = await res.text();
  const games = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const g = JSON.parse(line);
    if (g.variant !== 'standard' || !g.pgn) continue;
    const isWhite = lower(g.players?.white?.user?.name) === user;
    const opp = isWhite ? g.players?.black : g.players?.white;
    games.push({
      id: `lichess:${g.id}`,
      site: 'Lichess',
      url: `https://lichess.org/${g.id}${isWhite ? '' : '/black'}`,
      pgn: g.pgn,
      date: g.createdAt || null,
      timeClass: g.speed,
      userColor: isWhite ? 'w' : 'b',
      opponent: opp?.user?.name || (opp?.aiLevel ? `Stockfish level ${opp.aiLevel}` : 'Anonymous'),
      result: g.winner ? (g.winner === (isWhite ? 'white' : 'black') ? 'win' : 'loss') : ['created', 'started', 'aborted', 'noStart', 'unknownFinish'].includes(g.status) ? null : 'draw',
      how: g.status, // mate, resign, outoftime, draw, ...
      opening: g.opening ? { eco: g.opening.eco || '', name: g.opening.name || '' } : null,
    });
  }
  return games;
}

// Games pasted as PGN text (fallback / offline). The player is matched by name in the headers.
export function pgnGames(text, username) {
  const user = lower(username);
  const chunks = text.replace(/\r/g, '').split(/\n\s*\n(?=\[Event )/).map((s) => s.trim()).filter(Boolean);
  return chunks.map((pgn, i) => {
    const tag = (k) => (pgn.match(new RegExp(`\\[${k} "([^"]*)"\\]`)) || [])[1] || '';
    const isWhite = !user || lower(tag('White')) === user;
    return {
      id: `pgn:${hash(pgn)}`,
      site: tag('Site').includes('lichess') ? 'Lichess' : tag('Site').includes('chess.com') ? 'Chess.com' : 'PGN',
      url: /^https?:/.test(tag('Link') || tag('Site')) ? tag('Link') || tag('Site') : null,
      pgn,
      date: Date.parse(tag('UTCDate').replace(/\./g, '-') || tag('Date').replace(/\./g, '-')) || null,
      timeClass: null,
      userColor: isWhite ? 'w' : 'b',
      opponent: isWhite ? tag('Black') : tag('White'),
      how: tag('Termination'),
    };
  });
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
