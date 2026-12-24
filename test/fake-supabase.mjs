// A small stand-in for a Supabase project: email and password sign-in (Auth) and the
// REST API for the three account tables, with each row visible only to its owner (like the
// row level security in supabase/accounts.sql). Used by the unit and browser tests.

export function fakeSupabase({ confirmEmail = false, tokenLife = 3600 } = {}) {
  const users = new Map(); // email -> { id, email, password }
  const tokens = new Map(); // access token -> user id
  const refresh = new Map(); // refresh token -> user id
  const tables = { user_puzzles: [], user_games: [], user_profiles: [] };
  const shared = []; // shared_puzzles, each with the owner the database notes privately
  const log = [];
  const keys = new Map(); // user id -> their recovery key
  const connections = []; // { user_id, site, user }, as supabase/connect.sql keeps them
  const codeOf = (uid) => `WS-0000000${uid.slice(-1)}`;
  const mine = (uid) => ({ connections: connections.filter((c) => c.user_id === uid).map(({ site, user }) => ({ site, user })), code: codeOf(uid) });
  const connect = (uid, site, user) => {
    const at = connections.findIndex((c) => c.user_id === uid && c.site === site);
    if (at >= 0) connections.splice(at, 1);
    connections.push({ user_id: uid, site, user });
    return mine(uid);
  };
  // supabase/friends.sql, in short: the same answers for the same calls.
  const friendships = []; // { id, asker, asked, site, user, state }
  const namesOf = (uid) => connections.filter((c) => c.user_id === uid).map(({ site, user }) => ({ site, user }));
  const other = (f, uid) => (f.asker === uid ? f.asked : f.asker);
  function friendsPage(uid) {
    const pals = friendships.filter((f) => f.state === 'friends' && [f.asker, f.asked].includes(uid));
    const moves = pals.flatMap((f) => tables.user_games.filter((g) => g.user_id === other(f, uid) && Array.isArray(g.data.brilliant))
      .filter((g) => namesOf(g.user_id).some((n) => n.user.toLowerCase() === g.data.user?.toLowerCase()))
      .flatMap(({ data: g }) => g.brilliant.map((b) => ({ friend: f.id, site: g.site, date: g.date, side: g.userColor, user: g.user, user_elo: g.myRating, opponent: g.opponent, opponent_elo: g.oppRating,
        time_class: g.timeClass, time_control: g.timeControl, fen: b.fen, solution: b.solution, last_move: b.lastMove, move_no: b.moveNo, win: b.win, mate: b.mate }))));
    return {
      friends: pals.map((f) => ({ id: f.id, names: namesOf(other(f, uid)) })), moves: moves.sort((a, b) => b.date - a.date),
      asking: friendships.filter((f) => f.asked === uid && f.state === 'pending').map((f) => ({ id: f.id, names: namesOf(f.asker) })),
      sent: friendships.filter((f) => f.asker === uid && ['pending', 'declined'].includes(f.state)).map((f) => ({ id: f.id, names: [{ site: f.site, user: f.user }] })),
    };
  }
  function friendCall(uid, fn, body) {
    const at = friendships.findIndex((f) => f.id === body.which), f = friendships[at];
    if (fn === 'ask_friend') {
      if (!namesOf(uid).length) return { error: 'no_account' };
      const them = connections.find((c) => c.site === body.which && c.user.toLowerCase() === body.player.toLowerCase());
      if (!them) return { error: 'no_player' };
      if (them.user_id === uid) return { error: 'yourself' };
      const pair = friendships.find((x) => [x.asker, x.asked].includes(uid) && [x.asker, x.asked].includes(them.user_id));
      if (pair?.state === 'friends') return { error: 'already' };
      if (!pair) friendships.push({ id: `f${++n}`, asker: uid, asked: them.user_id, site: them.site, user: them.user, state: 'pending' });
      else if (pair.asked === uid) pair.state = 'friends';
    }
    if (fn === 'answer_friend' && f?.asked === uid && f.state === 'pending') f.state = body.yes ? 'friends' : 'declined';
    if (fn === 'remove_friend' && f && [f.asker, f.asked].includes(uid)) friendships.splice(at, 1);
    return friendsPage(uid);
  }
  let clock = Date.UTC(2026, 11, 17, 12);
  let n = 0;
  const now = () => new Date((clock += 1000)).toISOString();
  const reply = (status, body) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const session = (u) => {
    const access = `at-${++n}`, ref = `rt-${n}`;
    tokens.set(access, u.id);
    refresh.set(ref, u.id);
    return { access_token: access, refresh_token: ref, expires_in: tokenLife, token_type: 'bearer', user: { id: u.id, email: u.email } };
  };

  async function handle(url, init = {}) {
    const u = new URL(url);
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    log.push({ method, path: u.pathname + u.search, body });
    if (!headers.apikey) return reply(401, { message: 'No API key found in request' });

    if (u.pathname === '/auth/v1/signup') {
      if (users.has(body.email)) return reply(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' });
      if (String(body.password).length < 6) return reply(422, { code: 422, error_code: 'weak_password', msg: 'Password should be at least 6 characters.' });
      const user = { id: `00000000-0000-4000-8000-${String(users.size + 1).padStart(12, '0')}`, email: body.email, password: body.password, confirmed: !confirmEmail };
      users.set(body.email, user);
      return reply(200, confirmEmail ? { id: user.id, email: user.email } : session(user));
    }
    if (u.pathname === '/auth/v1/token') {
      const grant = u.searchParams.get('grant_type');
      if (grant === 'password') {
        const user = users.get(body.email);
        if (!user || user.password !== body.password) return reply(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        if (!user.confirmed) return reply(400, { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
        return reply(200, session(user));
      }
      if (grant === 'refresh_token') {
        const id = refresh.get(body.refresh_token);
        if (!id) return reply(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' });
        refresh.delete(body.refresh_token);
        return reply(200, session([...users.values()].find((x) => x.id === id)));
      }
    }
    if (u.pathname === '/auth/v1/logout') {
      tokens.delete(String(headers.authorization || '').replace('Bearer ', ''));
      return reply(204);
    }

    // supabase/recovery.sql: one key per player, used up when it resets a password.
    if (u.pathname === '/rest/v1/rpc/make_recovery_key' || u.pathname === '/rest/v1/rpc/reset_password') {
      if (api.noKeys) return reply(404, { code: 'PGRST202', message: 'Could not find the function in the schema cache' });
      const makeKey = (uid) => { const key = `WMWMWMWMWMWMWMW${String(++n).padStart(5, '2')}`.replace(/(.{4})(?=.)/g, '$1-'); keys.set(uid, key.replace(/-/g, '')); return key; };
      if (u.pathname.endsWith('make_recovery_key')) {
        const uid = tokens.get(String(headers.authorization || '').replace('Bearer ', ''));
        return uid ? reply(200, { key: makeKey(uid) }) : reply(401, { code: 'PGRST301', message: 'JWT expired' });
      }
      const user = [...users.values()].find((x) => x.email.toLowerCase() === body.address.trim().toLowerCase());
      if (body.new_password.length < 6) return reply(200, { error: 'short' });
      if (!user || !keys.has(user.id) || keys.get(user.id) !== body.recovery_key.toUpperCase().replace(/[^A-Z0-9]/g, '')) return reply(200, { error: 'wrong' });
      user.password = body.new_password;
      for (const map of [tokens, refresh]) for (const [k, id] of map) if (id === user.id) map.delete(k);
      return reply(200, { key: makeKey(user.id) });
    }

    // The delete_my_account() function: the player who calls it, and all their rows (the cascade).
    if (u.pathname === '/rest/v1/rpc/delete_my_account') {
      if (api.noDelete) return reply(404, { code: 'PGRST202', message: 'Could not find the function public.delete_my_account in the schema cache' });
      const uid = tokens.get(String(headers.authorization || '').replace('Bearer ', ''));
      if (!uid) return reply(401, { code: 'PGRST301', message: 'JWT expired' });
      for (const [email, user] of users) if (user.id === uid) users.delete(email);
      for (const t of Object.values(tables)) t.splice(0, t.length, ...t.filter((r) => r.user_id !== uid));
      connections.splice(0, connections.length, ...connections.filter((c) => c.user_id !== uid));
      shared.splice(0, shared.length, ...shared.filter((r) => r.owner !== uid));
      for (const map of [tokens, refresh]) for (const [k, id] of map) if (id === uid) map.delete(k);
      return reply(204);
    }

    // supabase/connect.sql. `api.chesscom` holds the profiles ({ name: location }) and `api.lichess`
    // the one-time codes Lichess would accept ({ code: username }).
    const fn = u.pathname.match(/^\/rest\/v1\/rpc\/(my_chess_accounts|connect_chesscom|connect_lichess|disconnect_chess)$/)?.[1];
    if (fn) {
      if (api.noConnect) return reply(404, { code: 'PGRST202', message: 'Could not find the function in the schema cache' });
      const uid = tokens.get(String(headers.authorization || '').replace('Bearer ', ''));
      if (!uid) return reply(401, { code: 'PGRST301', message: 'JWT expired' });
      if (fn === 'my_chess_accounts') return reply(200, mine(uid));
      if (fn === 'connect_chesscom') {
        const name = body.username.toLowerCase();
        if (!(name in api.chesscom)) return reply(200, { error: 'no_player' });
        return reply(200, api.chesscom[name].includes(codeOf(uid)) ? connect(uid, 'chesscom', name) : { error: 'no_code' });
      }
      if (fn === 'connect_lichess') {
        const user = api.lichess[body.code];
        delete api.lichess[body.code];
        return reply(200, user && body.verifier?.length >= 43 ? connect(uid, 'lichess', user) : { error: 'refused' });
      }
      if (mine(uid).connections.length < 2) return reply(200, { error: 'last_one' });
      connections.splice(connections.findIndex((c) => c.user_id === uid && c.site === body.which), 1);
      return reply(200, mine(uid));
    }

    const friendFn = u.pathname.match(/^\/rest\/v1\/rpc\/(my_friends|ask_friend|answer_friend|remove_friend)$/)?.[1];
    if (friendFn) {
      if (api.noFriends) return reply(404, { code: 'PGRST202', message: 'Could not find the function in the schema cache' });
      const uid = tokens.get(String(headers.authorization || '').replace('Bearer ', ''));
      if (!uid) return reply(401, { code: 'PGRST301', message: 'JWT expired' });
      return reply(200, friendCall(uid, friendFn, body));
    }

    if (u.pathname === '/rest/v1/shared_puzzles') {
      const bearer = String(headers.authorization || '').replace('Bearer ', '');
      if (bearer && !tokens.has(bearer)) return reply(401, { code: 'PGRST301', message: 'JWT expired' });
      if (method === 'GET') return reply(200, shared.map(({ owner, ...row }) => row));
      if (method === 'POST') {
        if (!mine(tokens.get(bearer) || '-').connections.length) return reply(401, { code: '42501', message: 'new row violates row-level security policy' });
        for (const row of body) if (!shared.some((r) => r.fen === row.fen)) shared.push({ ...row, id: shared.length + 1, created_at: now(), owner: tokens.get(bearer) || null });
        return reply(201);
      }
      return reply(204);
    }

    const m = u.pathname.match(/^\/rest\/v1\/(\w+)$/);
    if (m) {
      const table = tables[m[1]];
      if (!table) return reply(404, { code: '42P01', message: `relation "public.${m[1]}" does not exist` });
      const uid = tokens.get(String(headers.authorization || '').replace('Bearer ', ''));
      if (!uid) return reply(401, { code: 'PGRST301', message: 'JWT expired' });
      if (method === 'GET') {
        let rows = table.filter((r) => r.user_id === uid);
        const since = u.searchParams.get('updated_at');
        if (since) rows = rows.filter((r) => r.updated_at >= since.replace(/^gte\./, ''));
        rows.sort((a, b) => a.updated_at.localeCompare(b.updated_at) || String(a.id).localeCompare(String(b.id)));
        const off = +(u.searchParams.get('offset') || 0), lim = +(u.searchParams.get('limit') || 1e9);
        const cols = (u.searchParams.get('select') || '*').split(',');
        return reply(200, rows.slice(off, off + lim).map((r) => (cols[0] === '*' ? r : Object.fromEntries(cols.map((c) => [c, r[c]])))));
      }
      if (method === 'POST') {
        const keyCols = (u.searchParams.get('on_conflict') || '').split(',');
        for (const row of body) {
          if (row.user_id !== uid) return reply(403, { code: '42501', message: 'new row violates row-level security policy' });
          const at = table.findIndex((r) => keyCols.every((k) => r[k] === row[k]));
          const stored = { ...row, updated_at: now() };
          if (at >= 0) table[at] = stored; else table.push(stored);
        }
        return reply(201);
      }
    }
    return reply(404, { message: 'not found' });
  }

  const api = {
    noDelete: false, noConnect: false, noKeys: false, keys, noFriends: false, friendships, chesscom: {}, lichess: {}, connections, connect,
    users, tables, shared, log, tokens,
    fetch: (url, init) => handle(String(url), init),
    // For the browser tests: answers a Playwright route with the same fake.
    async route(route) {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const res = await handle(req.url(), { method: req.method(), headers: req.headers(), body: req.postData() || undefined });
      return route.fulfill({ status: res.status, headers: { ...cors, 'content-type': 'application/json' }, body: await res.text() });
    },
  };
  return api;
}

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
