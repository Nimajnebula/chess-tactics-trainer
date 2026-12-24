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
  const mails = []; // addresses a confirmation email went to
  const connections = []; // { user_id, site, user }, as supabase/connect.sql keeps them
  const codeOf = (uid) => `WS-0000000${uid.slice(-1)}`;
  const mine = (uid) => ({ connections: connections.filter((c) => c.user_id === uid).map(({ site, user }) => ({ site, user })), code: codeOf(uid) });
  const connect = (uid, site, user) => {
    const at = connections.findIndex((c) => c.user_id === uid && c.site === site);
    if (at >= 0) connections.splice(at, 1);
    connections.push({ user_id: uid, site, user });
    return mine(uid);
  };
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
      // As Supabase does with confirming on: a confirmed address gets a made-up user and no email,
      // one still waiting gets its email again.
      if (users.has(body.email) && confirmEmail) {
        const had = users.get(body.email);
        if (!had.confirmed) mails.push(body.email);
        return reply(200, { id: had.confirmed ? 'made-up' : had.id, email: body.email, identities: had.confirmed ? [] : [{ id: had.id }] });
      }
      if (users.has(body.email)) return reply(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' });
      if (String(body.password).length < 6) return reply(422, { code: 422, error_code: 'weak_password', msg: 'Password should be at least 6 characters.' });
      const user = { id: `00000000-0000-4000-8000-${String(users.size + 1).padStart(12, '0')}`, email: body.email, password: body.password, confirmed: !confirmEmail };
      users.set(body.email, user);
      if (confirmEmail) mails.push(user.email);
      return reply(200, confirmEmail ? { id: user.id, email: user.email, identities: [{ id: user.id }] } : session(user));
    }
    if (u.pathname === '/auth/v1/resend') {
      if (api.mailLimit) return reply(429, { code: 429, error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' });
      if (body.type === 'signup' && users.get(body.email)?.confirmed === false) mails.push(body.email);
      return reply(200, {});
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
    noDelete: false, noConnect: false, mailLimit: false, mails, chesscom: {}, lichess: {}, connections, connect,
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
