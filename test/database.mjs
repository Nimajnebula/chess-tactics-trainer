// Runs supabase/setup.sql and supabase/accounts.sql on a real, throwaway PostgreSQL (with a small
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
} catch (e) { check(false, e.stack); } finally {
  try { asPg(bin('pg_ctl'), ['-D', data, '-m', 'immediate', 'stop']); } catch {}
  rmSync(dir, { recursive: true, force: true });
}
console.log(ok ? 'PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
