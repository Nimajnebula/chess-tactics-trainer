// Runs supabase/setup.sql, accounts.sql, connect.sql, friends.sql, recovery.sql, feedback.sql and community.sql on a real, throwaway PostgreSQL (with a small
// stand-in for Supabase's roles and auth.uid()) and checks who can see, claim and delete what.
// Run: node test/database.mjs   (needs PostgreSQL 14 or newer installed; as root it runs as "postgres")
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const versions = existsSync('/usr/lib/postgresql') ? readdirSync('/usr/lib/postgresql').sort((a, b) => b - a) : [];
const bin = (name) => (versions.length ? `/usr/lib/postgresql/${versions[0]}/bin/${name}` : name);
const dir = mkdtempSync(join(tmpdir(), 'tactics-db-'));
chmodSync(dir, 0o777);
const data = join(dir, 'data');
const root = process.getuid?.() === 0;
const asPg = (cmd, args) => (root ? execFileSync('runuser', ['-u', 'postgres', '--', cmd, ...args], { stdio: 'pipe', cwd: dir }) : execFileSync(cmd, args, { stdio: 'pipe', cwd: dir }));

let ok = true;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) ok = false; };
const run = (sql) => spawnSync('psql', ['-h', dir, '-U', 'postgres', '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8' });
const sql = (text) => { const r = run(text); if (r.status) throw new Error(r.stderr); return r.stdout.trim(); };
const file = (name) => readFileSync(new URL(`../supabase/${name}`, import.meta.url), 'utf8');

const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b';
// What the site's public key can do, signed out (uid null) or signed in.
const as = (uid, text) => `set role ${uid ? 'authenticated' : 'anon'}; set request.jwt.claim.sub = '${uid || ''}'; ${text}`;
const fen = (n) => `6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 ${n}`;
const add = (n) => `insert into public.shared_puzzles (fen, solution, category, side) values ('${fen(n)}', '["a1a8"]', 'blunder', 'w') on conflict (fen) do nothing;`;
const left = () => sql("select string_agg(split_part(fen, ' ', 6), ',' order by id) from public.shared_puzzles;");
const refused = (text) => /permission denied|row-level security|Not signed in/.test(run(text).stderr);

try {
  asPg(bin('initdb'), ['-D', data, '-U', 'postgres', '-A', 'trust']);
  asPg(bin('pg_ctl'), ['-D', data, '-w', '-l', join(dir, 'log'), '-o', `-k ${dir} -c listen_addresses=''`, 'start']);
  sql(`create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`);
  sql(file('setup.sql'));
  sql(as(null, add(1)));
  sql(file('accounts.sql'));
  sql(file('setup.sql')); sql(file('accounts.sql'));
  check(left() === '1', 'both files run, and run again, without touching shared puzzles');

  sql(`insert into auth.users values ('${A}'), ('${B}');`);
  sql(as(A, add(2) + add(3) + `insert into public.user_puzzles (id, data) values ('p', '{}');`));
  sql(as(B, add(3) + add(4) + `insert into public.user_puzzles (id, data) values ('p', '{}');`));
  sql(as(null, add(5)));
  check(left() === '1,2,3,4,5', 'signed in or out, players can share; a position already there is skipped');
  check(sql(as(null, 'select count(*) from public.shared_puzzles;')) === '5', 'everyone can read them');
  check(sql('select count(*) from public.shared_puzzle_owners;') === '3', 'the database notes the owner of the three shared while signed in');
  check([null, A, B].every((u) => refused(as(u, 'select * from public.shared_puzzle_owners;'))), 'nobody can read who shared a puzzle');
  check(refused(as(B, `insert into public.shared_puzzle_owners select id, '${B}' from public.shared_puzzles where fen = '${fen(1)}';`)), 'nobody can claim a puzzle');
  check(refused(as(B, `update public.shared_puzzle_owners set user_id = '${B}';`)), 'or take one over');
  check(refused(as(B, 'delete from public.shared_puzzle_owners;')) && refused(as(B, 'delete from public.shared_puzzles;')), 'or delete one directly');
  check(refused(as(null, 'select public.delete_my_account();')), 'signed out, there is no account to delete');
  check(sql(as(B, 'select count(*) from public.user_puzzles;')) === '1', 'players see only their own saved puzzles');

  sql(as(A, 'select public.delete_my_account();'));
  check(left() === '1,4,5', 'deleting an account deletes the puzzles it shared, and no others');
  check(sql('select string_agg(user_id::text, \',\') from public.user_puzzles;') === B && sql('select id from auth.users;') === B, 'and its saved puzzles and sign-in, and nobody else\'s');
  check(run(as(A, add(6))).status !== 0 && left() === '1,4,5', 'another device still signed in to it can\'t share again');
  sql(`delete from public.shared_puzzles where fen = '${fen(5)}';`);
  check(left() === '1,4', 'the site owner can still delete puzzles by hand');
  sql(`delete from auth.users where id = '${B}';`);
  check(left() === '1', 'an account deleted from the Supabase dashboard takes its shared puzzles too');

  /* ---------- connect.sql: proving whose chess account it is ----------
     Supabase's http extension is not in a plain PostgreSQL, so a stand-in with the same types
     answers from a table and notes what was asked. */
  sql(`create schema extensions; grant usage on schema extensions to anon, authenticated;
    create type extensions.http_header as (field varchar, value varchar);
    create type extensions.http_request as (method text, uri varchar, headers extensions.http_header[], content_type varchar, content varchar);
    create type extensions.http_response as (status int, content_type varchar, headers extensions.http_header[], content varchar);
    create table extensions.answers (method text, uri text, status int, content text, primary key (method, uri));
    create table extensions.asked (n serial, method text, uri text, headers text, content text);
    create function extensions.http_set_curlopt(varchar, varchar) returns boolean language sql as 'select true';
    create function extensions.urlencode(s varchar) returns text language sql as $f$ select replace(replace(s, ':', '%3A'), '/', '%2F') $f$;
    create function extensions.http(r extensions.http_request) returns extensions.http_response language plpgsql as $f$
    declare a extensions.answers;
    begin
      insert into extensions.asked (method, uri, headers, content) values (r.method, r.uri, r.headers::text, r.content);
      select * into a from extensions.answers x where x.method = r.method and x.uri = r.uri;
      if not found then raise exception 'Could not resolve host'; end if;
      return row(a.status, 'application/json', null, a.content)::extensions.http_response;
    end $f$;`);
  const connect = file('connect.sql').replace(/^create extension.*$/m, '');
  const answer = (method, uri, status, body) => sql(`insert into extensions.answers values ('${method}', '${uri}', ${status}, '${typeof body === 'string' ? body : JSON.stringify(body)}')
    on conflict (method, uri) do update set status = excluded.status, content = excluded.content;`);
  const player = (n) => `https://api.chess.com/pub/player/${n}`;
  check(sql(connect).endsWith('NOT REACHABLE|NOT REACHABLE'), 'the script says so when the chess sites can not be reached');
  answer('GET', player('erik'), 200, { username: 'erik' });
  answer('GET', 'https://lichess.org/api/account', 401, { error: 'No such token' });
  check(sql(connect).endsWith('ok|ok'), 'and prints ok for both when they can');
  sql(file('setup.sql')); sql(file('accounts.sql')); sql(connect);
  check(refused(as(null, add(9))), 'running setup.sql again does not reopen sharing to everyone');

  const C = '00000000-0000-4000-8000-00000000000c', D = '00000000-0000-4000-8000-00000000000d';
  sql(`insert into auth.users values ('${C}'), ('${D}');`);
  const call = (uid, fn) => JSON.parse(sql(as(uid, `select public.${fn};`)));
  const rested = () => sql("update public.chess_codes set tried_at = null;");
  check(['my_chess_accounts()', "connect_chesscom('x')", "connect_lichess('a','b')", "disconnect_chess('lichess')"].every((f) => refused(as(null, `select public.${f};`))), 'signed out, nothing can be connected');
  check(['chess_connections', 'chess_codes'].every((t) => refused(as(C, `select * from public.${t};`)) && refused(as(C, `delete from public.${t};`))) && refused(as(C, `insert into public.chess_connections (user_id, site, username) values ('${C}', 'chesscom', 'hikaru');`)), 'nobody can write a connection, or read a code, directly');
  check(refused(as(C, "select private.ask('GET', 'https://example.com');")), 'or use the database to call other addresses');
  const codeC = call(C, 'my_chess_accounts()').code, codeD = call(D, 'my_chess_accounts()').code;
  check(/^WS-[0-9A-F]{8}$/.test(codeC) && codeC !== codeD && call(C, 'my_chess_accounts()').code === codeC, `each player has a code of their own that stays the same (${codeC})`);
  check(refused(as(C, add(9))), 'signed in without a connected account, nothing can be shared');

  answer('GET', player('testuser'), 200, { username: 'testuser', location: 'Ohio' });
  check(call(C, "connect_chesscom('TestUser')").error === 'no_code', 'a profile without the code is not yours');
  check(call(C, "connect_chesscom('TestUser')").error === 'too_fast', 'and tries are spaced out');
  rested(); answer('GET', player('testuser'), 200, { username: 'testuser', location: `Ohio ${codeD}` });
  check(call(C, "connect_chesscom('testuser')").error === 'no_code', "another player's code does not count");
  rested(); answer('GET', player('testuser'), 200, { username: 'testuser', location: `ohio ${codeC.toLowerCase()}` });
  check(call(C, "connect_chesscom('TestUser')").connections[0].user === 'testuser', 'with the code in it, the account is connected');
  rested(); check(call(C, "connect_chesscom('../titled/GM')").error === 'no_player', 'only a username can be asked about');
  answer('GET', player('nobody'), 404, { code: 0 });
  rested(); check(call(C, "connect_chesscom('nobody')").error === 'no_player', 'an unknown player is said to be one');
  rested(); check(call(C, "connect_chesscom('timeout')").error === 'unreachable', 'and a site that does not answer too');
  check(call(C, 'my_chess_accounts()').connections.length === 1 && call(D, 'my_chess_accounts()').connections.length === 0, 'none of that loses the connection, or gives it to anyone else');

  const verifier = 'v'.repeat(43), lichess = `connect_lichess('liu_abc', '${verifier}')`;
  answer('POST', 'https://lichess.org/api/token', 400, { error: 'invalid_grant' });
  rested(); check(call(C, lichess).error === 'refused', 'a code Lichess refuses connects nothing');
  answer('POST', 'https://lichess.org/api/token', 200, { access_token: 'lio_secret' });
  answer('GET', 'https://lichess.org/api/account', 200, { id: 'lichessme', username: 'LichessMe' });
  answer('DELETE', 'https://lichess.org/api/token', 204, '');
  rested(); check(JSON.stringify(call(C, lichess).connections) === '[{"site":"chesscom","user":"testuser"},{"site":"lichess","user":"LichessMe"}]', 'one Lichess accepts connects the account it is for');
  const asked = sql('select method, headers, content from extensions.asked order by n desc limit 3;');
  check(/^DELETE.*Bearer lio_secret/.test(asked) && /redirect_uri=https%3A%2F%2Fnimajnebula\.github\.io%2Fchess-tactics-trainer%2F/.test(asked), 'for this site only, and the key is thrown away');
  check(!sql('select string_agg(c::text, \'\') from public.chess_connections c;').includes('lio_secret'), 'and never stored');
  rested(); check(call(C, "connect_lichess('a&client_id=other', 'x')").error === 'refused', 'nothing else can be slipped into the request');

  sql(as(C, add(9)));
  check(left().endsWith('9'), 'a connected player can share');
  check(call(C, "disconnect_chess('chesscom')").connections.length === 1 && call(C, "disconnect_chess('lichess')").error === 'last_one', 'one of two can be removed, the last can not');
  check(sql(as(D, `insert into public.user_puzzles (id, data) values ('p', '{}'); select count(*) from public.user_puzzles;`)) === '1', 'an account with nothing connected still reaches its saved puzzles');
  sql(as(C, 'select public.delete_my_account();'));
  check(sql('select count(*) from public.chess_connections;') === '0' && sql('select count(*) from public.chess_codes;') === '1', 'deleting the account deletes its connections and code');
  /* ---------- feedback.sql: the Feedback button ---------- */
  sql(file('feedback.sql'));
  const note = (text, cols = '', vals = '') => `insert into public.feedback (message${cols}) values ('${text}'${vals});`;
  sql(as(null, note('signed out', ', name, page, position, device', `, 'Ann', '#train', '${fen(1)}', 'phone'`)));
  sql(as(D, note('signed in')));
  sql(file('feedback.sql'));
  const notes = () => sql("select string_agg(message || ':' || coalesce(user_id::text, '-'), ',' order by id) from public.feedback;");
  check(notes() === `signed out:-,signed in:${D}`, 'anyone can send feedback, the database notes the account, and running the file again keeps it');
  check([null, D].every((u) => ['select * from public.feedback;', "update public.feedback set message = 'x';", 'delete from public.feedback;'].every((q) => refused(as(u, q)))), 'nobody can read, change or delete feedback with the site\'s key');
  check(refused(as(null, note('x', ', user_id', `, '${D}'`))) && refused(as(null, note('x', ', created_at', ", '2020-01-01'"))), 'or send it in another name or time');
  check(['   ', 'x'.repeat(2001)].every((t) => /check constraint/.test(run(as(null, note(t))).stderr)), 'an empty or huge message is refused');
  sql(as(D, 'select public.delete_my_account();'));
  check(notes() === 'signed out:-', 'deleting an account deletes the feedback it sent');
  sql(as(null, `insert into public.feedback (message) select 'm' from generate_series(1, 99);`));
  check(/Too many messages/.test(run(as(null, note('one more'))).stderr), 'after 100 messages in an hour the rest are refused');
  sql("update public.feedback set created_at = now() - interval '2 hours';");
  check(run(as(null, note('later'))).status === 0, 'and an hour later they go through again');

  /* ---------- friends.sql: who sees whose brilliant moves ---------- */
  sql(`delete from auth.users;`);
  check(sql(file('friends.sql')) === 'ready' && sql(file('friends.sql')) === 'ready', 'friends.sql runs, and runs again');
  const [E, F, H, I] = ['e', 'f', '1', '2'].map((x) => `00000000-0000-4000-8000-00000000000${x}`);
  sql(`insert into auth.users values ('${E}'), ('${F}'), ('${H}'), ('${I}');
    insert into public.chess_connections (user_id, site, username) values ('${E}', 'chesscom', 'Emma'), ('${E}', 'lichess', 'emma_li'), ('${F}', 'chesscom', 'Finn'), ('${H}', 'lichess', 'Hana');`);
  const move = (n) => ({ ply: 20, moveNo: 11, fen: fen(n), lastMove: null, san: 'Ra8#', solution: ['a1a8'], win: 80, mate: 1 });
  const save = (uid, id, g) => sql(as(uid, `insert into public.user_games (id, data) values ('${id}', '${JSON.stringify(g)}') on conflict (user_id, id) do update set data = excluded.data;`));
  const G = (o) => ({ site: 'Chess.com', user: 'emma', opponent: 'Rival', userColor: 'w', date: 1000, myRating: 1500, url: 'https://secret.example', curve: [[5, 50]], result: 'loss', ...o });
  save(E, 'g1', G({ brilliant: [move(11)] }));
  save(E, 'g2', G({ brilliant: [move(12)], date: 3000, site: 'Lichess', user: 'EMMA_LI' }));
  save(E, 'g3', G({ brilliant: false })); save(E, 'g4', G({}));
  save(E, 'g5', G({ brilliant: [move(13)], user: 'hikaru' })); save(E, 'g6', G({ brilliant: [move(14)], user: undefined }));
  save(F, 'g1', G({ user: 'finn', brilliant: [move(21)] }));
  save(H, 'g1', G({ user: 'hana', site: 'Lichess', brilliant: [move(31)] }));
  const ask = (uid, name, site = 'chesscom') => call(uid, `ask_friend('${site}', '${name}')`);
  const mine = (uid) => call(uid, 'my_friends()');
  const seen = (uid) => mine(uid).moves.map((m) => m.fen).filter((f) => f?.length < 100).map((f) => f.split(' ')[5]).join();
  const calls = ['my_friends()', "ask_friend('chesscom', 'finn')", `answer_friend('${E}', true)`, `remove_friend('${E}')`];
  check(calls.every((f) => refused(as(null, `select public.${f};`))), 'signed out, there are no friends to see');
  check(['friendships', 'friend_lookups'].every((t) => [null, E].every((u) => refused(as(u, `select * from public.${t};`)) && refused(as(u, `delete from public.${t};`)))), 'nobody reads or changes the tables directly');
  check(refused(as(E, `insert into public.friendships (asker, asked, site, username, state) values ('${E}', '${F}', 'chesscom', 'x', 'friends');`)) && refused(as(E, `select private.friends_page('${F}');`)), 'or makes themselves a friend');
  check(ask(I, 'emma').error === 'no_account', 'without a connected chess account nobody can ask');
  check(ask(E, 'nobody').error === 'no_player' && ask(E, "x''; --").error === 'no_player' && ask(E, 'finn', 'lichess').error === 'no_player', 'only the name on that site finds a player');
  check(ask(E, 'EMMA').error === 'yourself', 'not yourself');
  const first = ask(F, 'emma');
  check(first.sent.length === 1 && first.sent[0].names[0].user === 'Emma' && first.friends.length === 0 && first.moves.length === 0, 'asking shows nothing until the other says yes');
  check(!JSON.stringify(first).includes('emma_li'), 'and does not tell their other name');
  const req = mine(E).asking;
  check(req.length === 1 && req[0].names[0].user === 'Finn' && seen(E) === '', 'the other sees who asks');
  check(call(F, `answer_friend('${req[0].id}', true)`).friends.length === 0 && call(H, `answer_friend('${req[0].id}', true)`).friends.length === 0 && mine(E).friends.length === 0, 'only the one who was asked can say yes');
  const yes = call(E, `answer_friend('${req[0].id}', true)`);
  check(yes.friends[0].names[0].user === 'Finn' && yes.asking.length === 0 && seen(E) === '21', 'after a yes you see their brilliant moves');
  check(seen(F) === '12,11', "and they see yours, newest first, from your own games only (not another player's)");
  const text = JSON.stringify(mine(F));
  check(!/secret|curve|loss|hikaru/.test(text) && !text.includes(E), 'no game link, result, or account id goes along');
  check(seen(H) === '' && mine(H).friends.length === 0, 'nobody else sees them');
  check(ask(F, 'emma_li', 'lichess').error === 'already', 'friends once, whichever name is used');
  save(E, 'g7', G({ brilliant: { a: 1 }, date: 'soon' })); save(E, 'g8', G({ brilliant: ['x', 5, null, { fen: 'y'.repeat(9000) }], date: 'soon' })); save(E, 'g9', G({ brilliant: [{}], date: {} }));
  check(mine(F).moves.length === 3, 'a badly saved game does not break the page of a friend');
  call(F, `remove_friend('${yes.friends[0].id}')`);
  check(seen(E) === '' && seen(F) === '' && mine(E).friends.length === 0, 'removing a friend ends it for both, at once');

  ask(H, 'emma');
  const no = mine(E).asking[0].id;
  check(call(E, `answer_friend('${no}', false)`).asking.length === 0 && mine(H).sent.length === 1, 'a no is not told to the one who asked');
  check(ask(H, 'emma').sent.length === 1 && mine(E).asking.length === 0, 'asking again does not bother them again');
  check(call(H, `remove_friend('${no}')`).sent.length === 0 && ask(H, 'emma').sent.length === 1 && mine(E).asking.length === 0, 'nor does taking it back first');
  check(ask(E, 'hana', 'lichess').friends.length === 1 && seen(H) === '12,11', 'but the one who said no can still ask, and then they are friends');
  ask(F, 'hana', 'lichess');
  check(call(F, `remove_friend('${mine(F).sent[0].id}')`).sent.length === 0 && mine(H).asking.length === 0, 'a request can be taken back');
  ask(F, 'hana', 'lichess');
  check(ask(H, 'finn').friends.length === 2, 'asking someone who asked you makes you friends');
  check(call(I, `remove_friend('${mine(H).friends[0].id}')`).friends.length === 0 && mine(H).friends.length === 2, 'a stranger can not end a friendship');
  sql(`update public.friend_lookups set n = 60 where user_id = '${F}';`);
  check(ask(F, 'emma').error === 'too_many', 'names can not be tried without end');
  sql(`update public.friend_lookups set day = day - 1 where user_id = '${F}';`);
  check(ask(F, 'emma').sent.length === 1, 'the next day starts again');
  sql(as(E, 'select public.delete_my_account();'));
  check(mine(H).friends.length === 1 && seen(H) === '21' && mine(F).sent.length === 0, 'deleting an account ends its friendships and takes its moves along');

  /* ---------- recovery.sql: a new password with a recovery key ----------
     Supabase's own sign-in tables have these columns. */
  sql('alter table auth.users add column email text, add column encrypted_password text, add column updated_at timestamptz; create table auth.sessions (user_id uuid references auth.users (id) on delete cascade);');
  check(sql(file('recovery.sql')).endsWith('ready'), 'recovery.sql runs, and says ready');
  const J = '00000000-0000-4000-8000-0000000000aa', K = '00000000-0000-4000-8000-0000000000ab';
  sql(`insert into auth.users (id, email, encrypted_password) values ('${J}', 'jo@example.com', 'x'), ('${K}', 'kim@example.com', 'y'); insert into auth.sessions values ('${J}'), ('${J}'), ('${K}');`);
  const keyOf = (uid) => JSON.parse(sql(as(uid, 'select public.make_recovery_key();'))).key;
  const reset = (email, key, pw) => JSON.parse(sql(as(null, `select public.reset_password('${email}', '${key}', '${pw}');`)));
  const password = (uid, pw) => sql(`select encrypted_password = extensions.crypt('${pw}', encrypted_password) and encrypted_password like '$2a$10$%' from auth.users where id = '${uid}';`) === 't';
  const keyJ = keyOf(J), keyK = keyOf(K);
  check(/^([2-9A-HJ-NP-Z]{4}-){4}[2-9A-HJ-NP-Z]{4}$/.test(keyJ) && keyJ !== keyK, `each player gets a key of their own (${keyJ})`);
  check(refused(as(null, 'select public.make_recovery_key();')), 'signed out, no key can be made');
  check([null, K].every((u) => refused(as(u, 'select * from public.recovery_keys;')) && refused(as(u, `select private.recovery_key_for('jo@example.com');`)) && refused(as(u, `select private.new_recovery_key('${J}');`))), "nobody can read the keys or make one for someone else");
  check(!sql('select string_agg(k::text, \'\') from public.recovery_keys k;').includes(keyJ.replace(/-/g, '')) && !sql('select string_agg(k::text, \'\') from public.recovery_keys k;').includes(keyJ), 'and the key itself is not kept');
  check([reset('jo@example.com', keyK, 'better22'), reset('kim@example.com', keyJ, 'better22'), reset('no@example.com', keyJ, 'better22'), reset('jo@example.com', '', 'better22')].every((r) => r.error === 'wrong' && !r.key), 'the wrong key, email or none at all get the same answer');
  check(reset('jo@example.com', keyJ, 'abc').error === 'short' && reset('jo@example.com', keyJ, 'a'.repeat(73)).error === 'long' && sql(`select encrypted_password from auth.users where id = '${J}';`) === 'x', 'a password that is too short or long changes nothing, and the key still works');
  const next = reset(' Jo@Example.com', keyJ.toLowerCase().replace(/-/g, ' '), 'better22').key;
  check(password(J, 'better22') && sql(`select encrypted_password from auth.users where id = '${K}';`) === 'y', 'the right key sets the new password, for that player only');
  check(sql(`select string_agg(user_id::text, ',') from auth.sessions;`) === K, 'and signs their devices out, and nobody else\'s');
  check(reset('jo@example.com', keyJ, 'third333').error === 'wrong' && !!reset('jo@example.com', next, 'third333').key && password(J, 'third333'), 'a key works once, and gives the next');
  const byHand = sql("select private.recovery_key_for('KIM@example.com');");
  check(reset('kim@example.com', keyK, 'better22').error === 'wrong' && !!reset('kim@example.com', byHand, 'better22').key, 'the site owner can make one for someone who lost theirs');
  check(sql("select private.recovery_key_for('no@example.com');") === 'No account has that email.', 'and is told when the email is unknown');
  sql(file('recovery.sql'));
  const kept = keyOf(J); sql(file('recovery.sql'));
  check(!!reset('jo@example.com', kept, 'fifth555').key, 'running the script again keeps the keys');
  sql(as(J, 'select public.delete_my_account();'));
  check(sql('select string_agg(user_id::text, \',\') from public.recovery_keys;') === K, 'deleting the account deletes its key');

  /* ---------- community.sql: the totals at the bottom of Today ---------- */
  sql('alter table auth.users add column created_at timestamptz default now(); delete from auth.users; delete from public.shared_puzzles; delete from public.user_puzzles;');
  const [L, M, N, O] = ['b1', 'b2', 'b3', 'b4'].map((x) => `00000000-0000-4000-8000-0000000000${x}`);
  sql(`insert into auth.users (id, created_at) values ('${L}', now() - interval '40 days'), ('${M}', now() - interval '40 days'), ('${N}', now() - interval '20 days'), ('${O}', now() - interval '40 days');
    insert into public.chess_connections (user_id, site, username) values ('${L}', 'lichess', 'Lea'), ('${M}', 'chesscom', 'Max'), ('${N}', 'chesscom', 'Nia'), ('${O}', 'chesscom', 'Oz');`);
  sql(as(L, `insert into public.user_puzzles (id, data) values ('a', '{"solved": 3}'), ('b', '{"solved": 1}'), ('c', '{"solved": 0}'), ('d', '{"solved": "9"}'), ('e', '{"solved": -5}'), ('f', '{"deleted": true}');`));
  check(sql(file('community.sql')) === 'ready', 'community.sql runs, and says ready');
  const web = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const numbers = (n, solved = 0, uid = null) => JSON.parse(sql(as(uid, `select public.site_numbers('${web(n)}', ${solved});`)));
  const leave = (n, uid) => sql(as(uid, `select public.site_leave('${web(n)}');`));
  const x1 = numbers(1);
  check(x1.solved === 4 && x1.online === 0 && x1.shared === 0 && x1.change === null, `the count starts with what is saved in accounts: ${JSON.stringify(x1)}`);
  check(numbers(1, 2).solved === 6 && numbers(2, 1, L).solved === 7, 'signed out or in, solved puzzles add up');
  sql('create table public.site_visitors (id uuid);');
  sql(file('community.sql'));
  check(numbers(1).solved === 7, 'running the file again neither loses nor doubles the count');
  check(sql("select to_regclass('public.site_visitors') is null;") === 't', 'and takes away the list of browsers the first version kept');
  check(numbers(1, -100).solved === 7 && numbers(1, 1000000).solved === 57, 'nobody can lower it, or add more than 50 at once');
  check(numbers(1).online === 1 && numbers(5).online === 1, 'signed-out visitors see who is online and do not count');
  check(numbers(3, 0, L).online === 1 && numbers(2, 0, L).online === 1, 'an account counts once, on however many devices');
  check(numbers(4, 0, M).online === 2 && numbers(1).online === 2, 'two accounts are two players online');
  leave(2, L);
  check(numbers(1).online === 2, 'closing one of two pages leaves the player online');
  leave(3, M); leave(4, L);
  check(numbers(1).online === 2, 'nobody can take another player off');
  leave(3, L);
  check(numbers(1).online === 1, 'closing the last one takes them off at once');
  check(refused(as(null, `select public.site_leave('${web(4)}');`)), 'signed out there is nothing to leave');
  check(JSON.parse(sql(as(M, 'select public.site_numbers(null, 0);'))).online === 1 && JSON.parse(sql(as(L, 'select public.site_numbers(null, 0);'))).online === 1, 'a signed-in player who is not active is not added');
  sql(`update public.online_pages set seen_at = now() - interval '121 seconds';`);
  check(numbers(1).online === 0 && sql('select count(*) from public.online_pages;') === '0', 'two minutes after the last call a player is off, and forgotten');
  for (let i = 0; i < 25; i++) numbers(100 + i, 0, L);
  check(sql('select count(*) from public.online_pages;') === '20', 'one account can not fill the table');
  check(numbers(1, 0, '00000000-0000-4000-8000-0000000000ff').online === 1, 'a deleted account still signed in somewhere gets the numbers and does not count');
  sql(`update public.site_totals set in_hour = 4990, hour = date_trunc('hour', now());`);
  check(numbers(1, 50).solved === 67 && numbers(1, 50).solved === 67, 'a script can not run the count up without end');
  sql(`update public.site_totals set hour = hour - interval '1 hour';`);
  check(numbers(1, 5).solved === 72, 'the next hour counts again');
  sql(`insert into public.shared_puzzles (fen, solution, category, side, created_at) values ('${fen(41)}', '["a1a8"]', 'blunder', 'w', '2026-12-23'), ('${fen(42)}', '["a1a8"]', 'blunder', 'w', '2026-12-20'), ('${fen(43)}', '["a1a8"]', 'master', 'w', '2026-12-23');`);
  check(numbers(1).shared === 1, 'shared counts the puzzles the site shows: from players\' games, since the clear');
  check(['online_pages', 'site_totals', 'rating_changes'].every((t) => [null, L].every((u) => refused(as(u, `select * from public.${t};`)) && refused(as(u, `delete from public.${t};`)) && refused(as(u, `insert into public.${t} default values;`)))), 'nobody reads or changes the tables directly');
  check(refused(as(L, `select private.first_month_change('${L}');`)), 'or asks for one player\'s rating change');

  // Games of one player: n of them from `from` days before today, one an hour, all with one rating.
  const played = (uid, key, n, from, o) => sql(as(uid, `insert into public.user_games (id, data) select '${key}' || i, jsonb_build_object('date', floor(extract(epoch from now() - interval '${from} days') * 1000) + i * 3600000) || '${JSON.stringify(o)}' from generate_series(1, ${n}) i on conflict (user_id, id) do update set data = excluded.data;`));
  const practiced = (uid, ...ago) => sql(as(uid, `insert into public.user_profiles (data) select jsonb_build_object('days', jsonb_agg(to_char(now() - n * interval '1 day', 'YYYY-MM-DD'))) from unnest(array[${ago}]) n on conflict (user_id) do update set data = excluded.data;`));
  const change = (uid) => sql(`select private.first_month_change('${uid}');`);
  const lea = { site: 'Lichess', user: 'lea', timeClass: 'blitz' };
  played(L, 'before', 6, 45, { ...lea, myRating: 1500 });
  played(L, 'during', 24, 38, { ...lea, myRating: 1900 });
  played(L, 'late', 5, 20, { ...lea, myRating: 1540 });
  practiced(L, 39, 38, 30, 20);
  check(change(L) === '', '29 games in the first month are too few');
  played(L, 'late', 6, 20, { ...lea, myRating: 1540 });
  check(change(L) === '40', 'with 30 the last five before are compared with the last five of the month');
  played(L, 'after', 9, 5, { ...lea, myRating: 2500 });
  played(L, 'other', 40, 30, { ...lea, user: 'hikaru', myRating: 3200 });
  played(L, 'rapid', 20, 30, { ...lea, timeClass: 'rapid', myRating: 2000 });
  played(L, 'bad', 40, 30, { ...lea, myRating: 'x' }); played(L, 'worse', 5, 30, { ...lea, date: {} });
  check(change(L) === '40', 'later games, other players, other speeds and damaged games change nothing');
  practiced(L, 39, 38, 30, 60, 5);
  check(change(L) === '', 'someone who hardly practiced that month does not count');
  practiced(L, 39, 38, 30, 20);
  for (const [uid, user] of [[M, 'max'], [N, 'nia']]) {
    const g = { site: 'Chess.com', user, timeClass: 'rapid' };
    played(uid, 'before', 5, 45, { ...g, myRating: 1000 }); played(uid, 'during', 30, 39, { ...g, myRating: 990 }); practiced(uid, 39, 38, 37, 36, 19, 18, 17, 16);
  }
  check(change(M) === '-10' && change(N) === '', 'a loss counts too, and a month that is not over does not');
  sql('delete from public.rating_changes;');
  for (let i = 0; i < 5; i++) numbers(1);
  check(sql('select string_agg(coalesce(points::text, \'-\'), \',\' order by user_id) from public.rating_changes;') === '40,-10,-', 'each call looks at one more player, until all with a month here are done');
  check(numbers(1).change === null, 'with two players there is no average to show');
  sql(`insert into auth.users (id, created_at) select ('20000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, now() from generate_series(1, 98) i;
    insert into public.rating_changes (user_id, points) select id, 15 from auth.users where id::text like '2%' and id::text not like '%98';`);
  check(numbers(1).change === null, 'nor with 99');
  sql(`insert into public.rating_changes (user_id, points) select id, 15 from auth.users where id::text like '2%98';`);
  check(numbers(1).change === 15, 'with 100 there is, counting those who lost points');
  numbers(3, 0, M);
  sql(as(L, 'select public.delete_my_account();'));
  check(sql(`select count(*) from public.online_pages where user_id = '${L}';`) === '0' && numbers(1).online === 1 && numbers(1).change === null && sql('select count(*) from public.rating_changes;') === '100', 'deleting an account takes its rating change along, and takes it off the players online');
} catch (e) { check(false, e.stack); } finally {
  try { asPg(bin('pg_ctl'), ['-D', data, '-m', 'immediate', 'stop']); } catch {}
  rmSync(dir, { recursive: true, force: true });
}
console.log(ok ? 'PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
