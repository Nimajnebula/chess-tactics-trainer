// Runs supabase/setup.sql, accounts.sql, connect.sql and feedback.sql on a real, throwaway PostgreSQL (with a small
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
} catch (e) { check(false, e.stack); } finally {
  try { asPg(bin('pg_ctl'), ['-D', data, '-m', 'immediate', 'stop']); } catch {}
  rmSync(dir, { recursive: true, force: true });
}
console.log(ok ? 'PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
