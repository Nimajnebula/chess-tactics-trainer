// The lessons after a missed move: why it fails, playing the position out, your week, the menus of
// the Masters page and the sections, and the site on a phone's home screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { Chess } = await import('../js/vendor/chess.js');
const { punishment } = await import('../js/punish.js');
const { PLAY, goalOf, goalText, canPlayOut, outcomeOf, overText, slipText } = await import('../js/playout.js');
const W = await import('../js/week.js');
const { installWay, installHtml } = await import('../js/app-install.js');
const { shelfOf, shelvesHtml } = await import('../js/masters-view.js');
const { submenuHtml } = await import('../js/submenu.js');
const { basicPuzzles } = await import('../js/basics.js');
const { nodeEngine } = await import('./node-engine.mjs');
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const html = read('index.html'), css = read('css/app.css'), app = read('js/app.js');

/* ---------- Why not? ---------- */
const FORK = 'q3k3/5ppp/8/3N4/8/8/5PPP/6K1 w - - 0 1';
test('a wrong move that allows mate: the answer, that it is checkmate, and an arrow to the king', () => {
  const r = punishment(FORK, 'd5b4', { pv: ['a8a1'], mate: 1 });
  assert.equal(r.san, 'Nb4');
  assert.equal(r.reply, 'a8a1');
  assert.match(r.text, /^Black answers Qa1#, which is checkmate\. The king is shut in/);
  assert.deepEqual(r.arrows, [['a1', 'g1']]);
});
test('a wrong move that hangs a piece: the answer takes it', () => {
  const r = punishment('4k3/8/8/3q4/8/8/8/3QK1N1 w - - 0 1', 'd1d4', { pv: ['d5d4', 'g1f3', 'd4b2', 'f3d2', 'e8d7'], cp: 900 });
  assert.equal(r.replySan, 'Qxd4');
  assert.match(r.text, /^Black answers Qxd4, which takes the undefended queen on d4/);
});
test('a wrong move that loses nothing says so', () => {
  const r = punishment('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'e1d1', { pv: ['e8d7', 'd1d2'], cp: -10 });
  assert.match(r.text, /^Black answers Kd7/);
  assert.match(r.text, /Nothing is lost at once, but your best chance is gone\.$/);
});
test('Black\'s wrong move is answered by White', () => {
  const r = punishment('6k1/5ppp/8/8/8/r7/5PPP/3R2K1 b - - 0 1', 'a3b3', { pv: ['d1d8'], mate: 1 });
  assert.match(r.text, /^White answers Rd8#/);
});
test('a move that stalemates needs no answer', () => {
  const r = punishment('k7/8/1K6/8/8/8/8/2Q5 w - - 0 1', 'c1c7', null);
  assert.equal(r.reply, null);
  assert.equal(r.text, 'Qc7 ends the game right here: stalemate, a draw.');
});
test('without an answer from Stockfish it says there is none, and does not throw', () => {
  assert.match(punishment(FORK, 'd5b4', null).text, /no answer to show/);
  assert.match(punishment(FORK, 'd5b4', { pv: [] }).text, /no answer to show/);
});
test('it never names the right move, on every basic puzzle and several wrong moves', async () => {
  const engine = await nodeEngine();
  try {
    let seen = 0;
    for (const p of basicPuzzles()) {
      const moves = new Chess(p.fen).moves({ verbose: true }).filter((m) => m.lan !== p.solution[0]);
      for (const m of moves.filter((_, i) => i % 6 === 0)) {
        const probe = new Chess(p.fen); probe.move(m.san);
        const line = probe.isGameOver() ? null : (await engine.analyse(probe.fen(), { depth: 8 })).lines[0];
        const r = punishment(p.fen, m.lan, line);
        seen++;
        assert.ok(r.text.length > 10 && /[.]$/.test(r.text), r.text);
        const words = r.text.split(' ').slice(3).join(' '); // after "Black answers Xx, "
        if (!r.replySan.startsWith(p.bestSan.replace(/[+#]/g, ''))) assert.ok(!r.text.startsWith(p.bestSan) && !words.includes('best move'), `${p.id} ${m.san}: ${r.text}`);
        if (r.reply) new Chess(r.after).move(r.replySan); // a legal answer
      }
    }
    assert.ok(seen >= 15);
  } finally { engine.terminate(); }
});
test('the button only comes after a wrong move, and the answer locks nothing for good', () => {
  assert.match(app, /cur\.wrong \? '<button type="button" id="p-why" class="txt">Why not\?<\/button>'/);
  assert.match(app, /function advance\(uci\) \{\n  cur\.wrong = null;/);
  assert.match(app, /id="p-back" class="btn primary"/);
});

/* ---------- Play it out ---------- */
test('the goal is to win from 70% up, else to hold', () => {
  assert.equal(goalOf(100), 'win'); assert.equal(goalOf(70), 'win'); assert.equal(goalOf(69), 'hold'); assert.equal(goalOf(50), 'hold');
});
test('there is nothing to play out after checkmate, stalemate or bare kings', () => {
  assert.equal(canPlayOut(new Chess('3R2k1/5ppp/8/8/8/8/r4PPP/6K1 b - - 1 1')), false);
  assert.equal(canPlayOut(new Chess('k7/2Q5/1K6/8/8/8/8/8 b - - 0 1')), false);
  assert.equal(canPlayOut(new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1')), false);
  assert.equal(canPlayOut(new Chess(FORK)), true);
});
const at = (fen, x) => outcomeOf({ goal: 'win', chess: new Chess(fen), me: 'w', moves: 3, win: 99, ...x });
test('checkmate wins, being mated loses', () => {
  assert.deepEqual(at('3R2k1/5ppp/8/8/8/8/r4PPP/6K1 b - - 1 1'), { state: 'won', reason: 'checkmate' });
  assert.deepEqual(at('6k1/5ppp/8/8/8/8/5PPP/r5K1 w - - 1 1'), { state: 'lost', reason: 'checkmated' });
});
test('a draw is a loss when you had to win, and fine when you had to hold', () => {
  const stale = 'k7/2Q5/1K6/8/8/8/8/8 b - - 0 1', bare = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';
  assert.deepEqual(at(stale), { state: 'lost', reason: 'stalemate' });
  assert.deepEqual(at(stale, { goal: 'hold' }), { state: 'won', reason: 'stalemate' });
  assert.deepEqual(at(bare), { state: 'lost', reason: 'draw' });
  assert.deepEqual(at(bare, { goal: 'hold' }), { state: 'won', reason: 'draw' });
});
test('Stockfish resigns after ten of your moves, not before, and only when you are clearly winning', () => {
  assert.equal(at(FORK, { moves: 9 }).state, 'playing');
  assert.deepEqual(at(FORK, { moves: 10 }), { state: 'won', reason: 'resigned' });
  assert.equal(at(FORK, { moves: 10, win: 90 }).state, 'playing');
  assert.equal(at(FORK, { moves: 10, win: null }).state, 'playing');
});
test('holding for ten moves is enough while you are not in trouble', () => {
  assert.deepEqual(at(FORK, { goal: 'hold', moves: 10, win: 48 }), { state: 'won', reason: 'held' });
  assert.equal(at(FORK, { goal: 'hold', moves: 10, win: 20 }).state, 'playing');
});
test('it is judged on your turn only, once Stockfish has answered', () => {
  assert.equal(at(FORK.replace(' w ', ' b '), { moves: 12 }).state, 'playing');
});
test('every ending has a headline and a line', () => {
  for (const goal of ['win', 'hold']) for (const reason of ['checkmate', 'resigned', 'held', 'checkmated', 'stalemate', 'draw']) {
    const [head, line] = overText({ state: goal === 'hold' ? 'won' : 'lost', reason }, goal, 1);
    assert.ok(head && line && !/undefined/.test(head + line), `${goal} ${reason}`);
  }
  assert.match(overText({ state: 'won', reason: 'checkmate' }, 'win', 1)[1], /in 1 move\./);
  assert.match(goalText('win'), new RegExp(`${PLAY.moves} moves`));
});
test('a slip is named when the goal gets away, and small changes are not', () => {
  assert.match(slipText({ goal: 'win', before: 95, now: 50, san: 'Kf1' }), /^Kf1 let the win slip/);
  assert.equal(slipText({ goal: 'win', before: 95, now: 80, san: 'Kf1' }), '');
  assert.equal(slipText({ goal: 'win', before: 62, now: 58, san: 'Kf1' }), '');
  assert.match(slipText({ goal: 'hold', before: 50, now: 10, san: 'Kf1' }), /^Kf1 puts you in trouble/);
  assert.equal(slipText({ goal: 'hold', before: null, now: 10, san: 'Kf1' }), '');
});

/* ---------- Your week ---------- */
const NOW = new Date(2026, 11, 24, 15).getTime(), DAY = 86400000;
const MATE = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
const game = (id, days, result, x = {}) => ({ id, date: NOW - days * DAY, result, site: 'Chess.com', opponent: `R${id}`, userColor: 'w', ...x });
const puz = (g, x = {}) => ({ id: `${g.id}#1`, gameId: g.id, date: g.date, category: 'missed_win', fen: FORK, solution: ['d5c7', 'e8d7', 'c7a8'], bestSan: 'Nc7+', playedSan: 'Nf4', moveNo: 20, userColor: 'w', bestWin: 95, playedWin: 40, mate: null, box: 0, ...x });
test('a week is seven whole days, today included, and the ones before follow on', () => {
  const a = W.weekRange(0, NOW), b = W.weekRange(1, NOW);
  assert.equal(new Date(a.from).toString(), new Date(2026, 11, 18).toString());
  assert.equal(new Date(a.to).toString(), new Date(2026, 11, 25).toString());
  assert.equal(b.to, a.from);
  assert.equal(new Date(a.base).toString(), new Date(2026, 10, 20).toString());
});
test('the dates in words, across a month too', () => {
  assert.equal(W.rangeText(W.weekRange(0, NOW)), 'December 18 to 24');
  assert.equal(W.rangeText(W.weekRange(3, NOW)), 'November 27 to December 3');
});
test('points go to the most expensive mistake of each game that was not won', () => {
  const gs = [game('a', 1, 'loss'), game('b', 2, 'draw'), game('c', 3, 'win'), game('d', 4, 'loss')];
  const ps = [puz(gs[0]), puz(gs[0], { id: 'a#2', fen: MATE, solution: ['h5f7'], mate: 1, bestWin: 60, playedWin: 50 }), puz(gs[1]), puz(gs[2]), puz(gs[3], { fen: MATE, solution: ['h5f7'], bestSan: 'Qxf7#', mate: 1, moveNo: 4 })];
  const c = W.costs(gs, ps);
  assert.deepEqual(c.map((x) => [x.title, x.points, x.games]), [['Missing knight forks', 1.5, ['a', 'b']], ['Missing checkmates', 1, ['d']]]);
  assert.deepEqual(c[0].puzzles, ['a#1', 'b#1']);
});
test('a loss on time without a mistake goes to the clock; one with nothing found is left out', () => {
  const gs = [game('a', 1, 'loss', { how: 'timeout' }), game('b', 1, 'loss', { how: 'resigned' })];
  assert.deepEqual(W.costs(gs, []).map((x) => [x.key, x.points]), [['clock', 1]]);
});
test('a mistake with no named tactic counts as its part of the game', () => {
  const quiet = puz(game('a', 1, 'loss'), { category: 'positional', moveNo: 8, fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', solution: ['g1f3'] });
  assert.equal(W.causeOf(quiet).title, 'Slips in the opening');
  assert.equal(W.causeOf({ ...quiet, moveNo: 30 }).title, 'Slips in the middlegame');
  assert.equal(W.causeOf({ ...quiet, moveNo: 40, fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', solution: ['e1d2'] }).title, 'Slips in the endgame');
});
const weeks = (nowRes, oldRes, nx = {}, ox = {}) => ({
  games: [...nowRes.map((r, i) => game(`n${i}`, i * 0.5, r, nx)), ...oldRes.map((r, i) => game(`o${i}`, 10 + i, r, ox))], puzzles: [],
});
test('what got better: points and the opening, the biggest change first', () => {
  const r = W.weekReport({ ...weeks(['win', 'win', 'win', 'loss'], ['loss', 'loss', 'win', 'loss'], { at15: 60 }, { at15: 50 }), now: NOW });
  assert.deepEqual(r.better.map((x) => x.key), ['points', 'opening']);
  assert.equal(r.better[0].text, 'You took 75% of them, up from 25%.');
  assert.equal(r.better[1].text, '60% winning chances after move 15, up from 50%.');
});
test('fewer big mistakes a game is an improvement too', () => {
  const w = weeks(['win', 'win', 'win'], ['win', 'win', 'win']);
  w.puzzles = w.games.slice(3).map((g) => puz(g));
  assert.deepEqual(W.weekReport({ ...w, now: NOW }).better.map((x) => x.text), ['0 a game, down from 1.']);
});
test('chances taken and slips come from the skill records', () => {
  const r = W.weekReport({ ...weeks(['win', 'win', 'win'], ['win', 'win', 'win'], { sk: { tac: [1.6, 2], safe: [0, 20] } }, { sk: { tac: [0.8, 2], safe: [1, 20] } }), now: NOW });
  assert.deepEqual(r.better.map((x) => x.key).sort(), ['chances', 'slips']);
});
test('getting worse is never called better, and too few games say nothing', () => {
  assert.deepEqual(W.weekReport({ ...weeks(['loss', 'loss', 'loss'], ['win', 'win', 'win']), now: NOW }).better, []);
  const few = W.weekReport({ ...weeks(['win', 'win'], ['loss', 'loss', 'loss']), now: NOW });
  assert.deepEqual([few.better, few.compared], [[], false]);
});
test('three puzzles: the ones that cost points, then the same mistake before, then the rest of the week', () => {
  const gs = [game('a', 1, 'loss'), game('b', 2, 'win'), game('z', 20, 'loss')];
  const other = puz(gs[1], { fen: MATE, solution: ['h5f7'], mate: 1 });
  const r = W.weekReport({ games: gs, puzzles: [other, puz(gs[2]), puz(gs[0])], now: NOW });
  assert.deepEqual(r.fix.map((p) => p.gameId), ['a', 'z', 'b']);
});
test('solved ones go last, and unrelated old puzzles are not offered', () => {
  const gs = [game('a', 1, 'loss'), game('y', 15, 'loss'), game('z', 20, 'loss')];
  const r = W.weekReport({ games: gs, puzzles: [puz(gs[0], { box: 2 }), puz(gs[1], { fen: MATE, solution: ['h5f7'], mate: 1 }), puz(gs[2])], now: NOW });
  assert.deepEqual(r.fix.map((p) => p.gameId), ['z', 'a']);
});
test('master and basic puzzles are not part of your week', () => {
  const g = game('a', 1, 'loss');
  const r = W.weekReport({ games: [g], puzzles: [...basicPuzzles(), puz(g, { category: 'master' })], now: NOW });
  assert.deepEqual([r.fix, r.costs], [[], []]);
});
test('the puzzle rating over the week starts from the last one before it', () => {
  const hist = [['start', 1500], ['2026-12-10', 1520], ['2026-12-19', 1490], ['2026-12-23', 1544]];
  assert.deepEqual(W.ratingMove({ hist }, W.weekRange(0, NOW)), { from: 1520, to: 1544 });
  assert.equal(W.ratingMove({ hist: hist.slice(0, 2) }, W.weekRange(0, NOW)), null);
  assert.deepEqual(W.ratingMove({ hist }, W.weekRange(2, NOW)), { from: 1500, to: 1520 });
  assert.equal(W.ratingMove(null, W.weekRange(0, NOW)), null);
});
test('the headline and its line', () => {
  const r = W.weekReport({ ...weeks(['win', 'draw', 'loss'], ['loss', 'loss', 'win']), now: NOW });
  assert.equal(W.weekTitle(r), '50% of the points');
  assert.equal(W.weekLine(r), 'December 18 to 24, against 33% in the four weeks before. 3 games: 1 won, 1 lost, 1 drawn.');
  const none = W.weekReport({ games: [game('o', 20, 'win')], puzzles: [], now: NOW });
  assert.equal(W.weekTitle(none), 'No games this week');
  assert.equal(none.earlier, true);
});
test('half points read as words', () => {
  assert.deepEqual([0.5, 1, 1.5, 2].map(W.pointsText), ['half a point', '1 point', '1½ points', '2 points']);
});

/* ---------- One menu ---------- */
test('the Masters menu holds the famous games, their players and the events', () => {
  const out = shelvesHtml({ total: 19, players: [{ name: 'Tal', count: 2 }], events: [{ id: 'wc', name: 'World <Cup>', count: 61 }], value: 'by:Tal' });
  assert.match(out, /<option value="famous">Famous games \(19\)<\/option>/);
  assert.match(out, /<optgroup label="Famous games by player"><option value="by:Tal" selected>Tal \(2\)<\/option>/);
  assert.match(out, /<option value="wc">World &#60;Cup&#62; \(61\)<\/option>/);
  assert.equal(out.match(/ selected/g).length, 1);
});
test('while searching the menu says every game', () => {
  const out = shelvesHtml({ total: 19, value: 'famous', searching: true });
  assert.match(out, /^<option value="" selected hidden>Every game<\/option>/);
  assert.equal(out.match(/ selected/g).length, 1);
});
test('what a pick on the menu means', () => {
  assert.deepEqual(shelfOf('famous'), { event: 'famous', player: 'All' });
  assert.deepEqual(shelfOf('by:Tal'), { event: 'famous', player: 'Tal' });
  assert.deepEqual(shelfOf('wc'), { event: 'wc', player: 'All' });
});
test('Masters has no rows of filter buttons left', () => {
  assert.match(html, /<select id="m-shelves"><\/select>/);
  assert.doesNotMatch(html, /id="m-players"/);
});
test('on phones the tabs of a section are one menu made from the same links', () => {
  assert.match(submenuHtml('Practice', '<a href="#x">X</a>', 'Masters'), /<summary><span class="sr">Practice pages: <\/span>Masters<\/summary><div role="navigation" aria-label="Practice"><a href="#x">X<\/a><\/div>/);
  const phone = css.slice(css.lastIndexOf('Phones: the seven pages as words'));
  assert.match(phone, /\.subnav \{ display: none; \}\n  \.submenu \{ display: block;/);
});
test('the speaker button takes the color of the header', () => {
  assert.match(css, /\.side \.mute\.txt \{ color: var\(--ink\); \}/);
});

/* ---------- On the home screen ---------- */
test('the manifest opens the site full screen, with icons that exist', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './');
  assert.ok(m.icons.some((i) => i.sizes === '192x192') && m.icons.some((i) => i.sizes === '512x512') && m.icons.some((i) => i.purpose === 'maskable'));
  for (const i of m.icons) {
    const png = readFileSync(new URL(`../${i.src}`, import.meta.url));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes, i.src);
  }
});
test('the page points to the manifest and to an icon for iPhones', () => {
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, /<link rel="apple-touch-icon" href="img\/app-180\.png">/);
  assert.ok(existsSync(new URL('../img/app-180.png', import.meta.url)));
});
test('how to add it depends on the device', () => {
  const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', android = 'Mozilla/5.0 (Linux; Android 15)';
  assert.equal(installWay({ ua: ios }), 'ios');
  assert.equal(installWay({ ua: ipad, touch: 5 }), 'ios');
  assert.equal(installWay({ ua: ipad, touch: 0 }), 'desktop');
  assert.equal(installWay({ ua: android }), 'android');
  assert.equal(installWay({ ua: android, offered: true }), 'button');
  assert.equal(installWay({ ua: ios, standalone: true }), 'app');
});
test('iPhones are told that the app keeps its own puzzles', () => {
  assert.match(installHtml('ios'), /Add to Home Screen/);
  assert.match(installHtml('ios'), /apart from Safari/);
  assert.match(installHtml('ios', { signedIn: true }), /Sign in once in the app too/);
  assert.match(installHtml('button'), /id="app-add"/);
});
test('American spelling in the new files', () => {
  for (const f of ['punish', 'playout', 'playout-view', 'week', 'week-view', 'submenu', 'app-install']) assert.doesNotMatch(read(`js/${f}.js`), /\b(colour|practise|favourite|centre|defence|analysed)\b/i, f);
});
