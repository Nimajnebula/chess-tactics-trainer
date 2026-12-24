// The master games you follow in Opening practice: names, the small files, and the words.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Chess } from '../js/vendor/chess.js';
import { positionKey } from '../js/opening-book.js';
import { readMasters, mastersAt } from '../js/master-moves.js';
import { FILES, KEEP, GAMES_DIR, fileOf, sayName, sayEvent, weight, isName, packGames, readGames, gameUrl, loadGames } from '../js/master-games.js';
import { followHtml, COMMON } from '../js/opening-practice.js';

const after = (...sans) => { const c = new Chess(); sans.forEach((s) => c.move(s)); return c.fen(); };
const at = (p) => new URL(`../${p}`, import.meta.url);
const game = (o = {}) => ({ white: 'Ana Alpha', black: 'Bo Beta', year: 2024, result: 0, event: 'Test Cup', round: 'abcd1234', id: 'efgh5678', ...o });

for (const [raw, said] of [['Carlsen, Magnus', 'Magnus Carlsen'], ['Magnus Carlsen', 'Magnus Carlsen'], ['GM Caruana,  Fabiano', 'Fabiano Caruana'], ['Praggnanandhaa R', 'Praggnanandhaa R'], ['Gukesh', 'Gukesh'], ['', '']]) {
  test(`a player's name reads the way people say it: "${raw}"`, () => assert.equal(sayName(raw), said));
}
for (const [raw, year, said] of [['Norway Chess 2024 | Open', 2024, 'Norway Chess'], ['2026 Greg Hjorth Open', '2026', 'Greg Hjorth Open'], ['Tata Steel 2023: Masters', 2023, 'Tata Steel: Masters'], ['Open 2024', '????', 'Open 2024'], ['2024', 2024, '2024'], ['Club 20245', 2024, 'Club 20245'], ['Tata Steel Masters - Round 13', 2021, 'Tata Steel Masters'], ['Magnus Invitational - Day 12', 2020, 'Magnus Invitational'], ['Superbet Poland (2/5)', 2023, 'Superbet Poland']]) {
  test(`an event is named without the year next to it: "${raw}"`, () => assert.equal(sayEvent(raw, year), said));
}

test('long games come before fast ones, then the highest rated players', () => {
  assert.ok(weight(4700, 5400) > weight(5700, 900) && weight(5700, 5400) > weight(4700, 5400) && weight(5700, null) > weight(4700, 900));
  assert.ok(weight(4700, 5400, 'Tata Steel') > weight(5700, 5400, 'FIDE Online Olympiad'));
});
test('nicknames are not players\' names', () => {
  for (const x of ['Magnus Carlsen', 'Jan-Krzysztof Duda', 'Gukesh D']) assert.ok(isName(x), x);
  for (const x of ['penguingm1', 'GMHess', 'Elshan 1985', '? ?', '']) assert.ok(!isName(x), x);
});
test('games come back from a file as they went in, each stored once', () => {
  const g = game(), h = game({ white: 'Cy Gamma', result: 1, id: 'other678' });
  const raw = JSON.parse(JSON.stringify(packGames(new Map([['b', [g, h]], ['a', [h]]]))));
  assert.equal(raw.games.length, 2);
  assert.deepEqual(readGames(raw, 'b'), [{ white: 'Ana Alpha', black: 'Bo Beta', year: 2024, result: '1-0', event: 'Test Cup', id: 'abcd1234/efgh5678' }, { white: 'Cy Gamma', black: 'Bo Beta', year: 2024, result: '½-½', event: 'Test Cup', id: 'abcd1234/other678' }]);
  assert.deepEqual(readGames(raw, 'zzz'), []);
  assert.match(raw.license, /CC BY-SA 4\.0/);
});
test('only the file with the position is loaded, once, and again after a failure', async () => {
  const fen = after('e4', 'a5', 'Ke2'), asked = [];
  const raw = packGames(new Map([[positionKey(fen), [game()]]]));
  await assert.rejects(loadGames(fen, async () => ({ ok: false })));
  await new Promise((r) => setTimeout(r));
  const get = async (url) => { asked.push(url); return { ok: true, json: async () => raw }; };
  assert.equal((await loadGames(fen, get))[0].white, 'Ana Alpha');
  await loadGames(fen, get);
  assert.deepEqual(asked, [`${GAMES_DIR}/${fileOf(positionKey(fen))}.json`]);
});
test('a link opens the game at the position on the board', () => {
  assert.equal(gameUrl({ id: 'abcd1234/efgh5678' }, 6), 'https://lichess.org/broadcast/-/-/abcd1234/efgh5678#6');
  assert.equal(gameUrl({ id: 'abcd1234/efgh5678' }), 'https://lichess.org/broadcast/-/-/abcd1234/efgh5678');
});

const text = (h) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const shown = { white: 'Ana <Alpha>', black: 'Bo Beta', year: 2024, result: '1-0', event: 'Test Cup', id: 'abcd1234/efgh5678' };
test('it says how many games you are following, and names them', () => {
  const html = followHtml({ count: 8655, ply: 6, games: [shown] });
  assert.match(text(html), /You're following 8,655 master games Ana &#60;Alpha&#62; – Bo Beta 1-0, Test Cup, 2024/);
  assert.match(text(followHtml({ count: 1, ply: 6, games: [] })), /1 master game$/);
});
test('at the end it says where you left them', () => assert.match(text(followHtml({ count: 12, ply: 8, games: [shown] }, { until: '5. O-O' })), /You followed 12 master games until 5\. O-O/));
test('looking around, the count stays with the table above', () => {
  assert.doesNotMatch(text(followHtml({ count: 12, ply: 8, games: [shown] }, 'see')), /12/);
  assert.equal(followHtml({ count: 12, ply: 8, games: [] }, 'see'), '');
});
test('with no master games there is nothing to say', () => { assert.equal(followHtml(null), ''); assert.equal(followHtml({ count: 0, games: [] }), ''); });
test('a year already in the event\'s name is not said twice', () => assert.doesNotMatch(text(followHtml({ count: 9, ply: 2, games: [{ ...shown, event: 'Cup 2024/25' }] })), /25, 2024/));

/* ---------- The files that ship ---------- */
const db = readMasters(JSON.parse(fs.readFileSync(at('data/openings/masters.json'), 'utf8')));
const files = fs.readdirSync(at(GAMES_DIR));
const read = (name) => JSON.parse(fs.readFileSync(at(`${GAMES_DIR}/${name}.json`), 'utf8'));
test('the files are many and small, so a move loads next to nothing', () => {
  assert.equal(files.length, FILES);
  for (const f of files) assert.ok(fs.statSync(at(`${GAMES_DIR}/${f}`)).size < 60000, f);
});
test('every position with games named is one the counts know, in the right file', () => {
  let named = 0;
  for (const f of files) {
    const raw = read(f.replace('.json', ''));
    for (const [key, list] of Object.entries(raw.at)) {
      named++;
      assert.ok(db.at.has(key) && `${fileOf(key)}.json` === f && list.length <= KEEP, key);
    }
    for (const [w, b, year, r, e, id] of raw.games) assert.ok(raw.names[w] && raw.names[b] && raw.names[e] && year > 2000 && year <= db.to && [0, 1, 2].includes(r) && /^\w{8}\/\w{8}$/.test(id), `${f} ${id}`);
  }
  assert.ok(named > db.at.size * 0.95, `${named} of ${db.at.size}`);
});
for (const { name, line } of COMMON) test(`${name}: master games to follow from its first position`, () => {
  const fen = after(...line);
  assert.ok(mastersAt(db, fen).games > 100);
  assert.equal(readGames(read(fileOf(positionKey(fen))), positionKey(fen)).length, KEEP);
});
