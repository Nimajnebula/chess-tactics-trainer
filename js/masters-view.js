// The Master games screen: famous games, a top player's online games, or pasted PGN,
// turned into "find the master's move" puzzles.
import { getEngine } from './engine.js';
import { analyzeMasterGame, MASTER_DEFAULTS } from './analyzer.js';
import { chessComGames, lichessGames, pgnGames } from './importers.js';
import { CLASSICS, classicPgn, TOP_PLAYERS } from './masters.js';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tag = (pgn, k) => (pgn.match(new RegExp(`\\[${k} "([^"]*)"\\]`)) || [])[1] || '';
const winner = (pgn) => ({ '1-0': 'w', '0-1': 'b' })[tag(pgn, 'Result')] || 'both';
const yearOf = (pgn) => parseInt(tag(pgn, 'Date'), 10) || null;

export function initMasters({ onAdded }) {
  const src = () => document.querySelector('input[name=m-src]:checked').value;

  $('m-classic').innerHTML = CLASSICS.map((g) => `<label class="check classic">
      <input type="checkbox" value="${esc(g.id)}" checked>
      <span><b>${esc(g.title)}</b><br><span class="meta">${esc(g.white)} vs ${esc(g.black)}, ${esc(g.event)} ${g.year}</span></span>
    </label>`).join('');
  $('m-presets').innerHTML = TOP_PLAYERS.map((p, i) =>
    `<button type="button" class="preset" data-i="${i}">${esc(p.name)}</button>`).join('');
  $('m-presets').addEventListener('click', (e) => {
    const p = TOP_PLAYERS[e.target.dataset.i];
    if (!p) return;
    $('m-site').value = p.site;
    $('m-user').value = p.user;
  });
  $('m-all').addEventListener('click', () => {
    const boxes = [...$('m-classic').querySelectorAll('input')];
    const on = !boxes.every((b) => b.checked);
    boxes.forEach((b) => (b.checked = on));
  });

  function sync() {
    const s = src();
    $('m-classic-box').hidden = s !== 'classic';
    $('m-online').hidden = s !== 'online';
    $('m-pgn-box').hidden = s !== 'pgn';
    $('m-side-box').hidden = s === 'online';
  }
  document.querySelectorAll('input[name=m-src]').forEach((r) => r.addEventListener('change', sync));
  sync();

  let abort = null;
  $('m-cancel').addEventListener('click', () => abort?.abort());
  $('m-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const s = src();
    const depth = +$('m-depth').value;
    const side = $('m-side').value; // winner | both
    const st = $('m-status');
    st.innerHTML = '<p id="m-head"></p><div class="bar"><i id="m-bar" style="width:0%"></i></div><div class="log" id="m-log"></div>';
    const head = (t) => ($('m-head').textContent = t);
    const bar = (f) => ($('m-bar').style.width = `${Math.round(f * 100)}%`);
    const log = (t, cls = '') => { const d = document.createElement('div'); d.textContent = t; if (cls) d.className = cls; $('m-log').prepend(d); };

    abort = new AbortController();
    const signal = abort.signal;
    $('m-go').disabled = true;
    $('m-cancel').hidden = false;
    let found = 0;
    try {
      let games;
      if (s === 'classic') {
        const ids = [...$('m-classic').querySelectorAll('input:checked')].map((b) => b.value);
        if (!ids.length) throw new Error('Pick at least one game.');
        games = CLASSICS.filter((g) => ids.includes(g.id)).map((g) => ({
          id: `classic:${g.id}`, site: 'Classic game', url: null, pgn: classicPgn(g), date: null,
          white: g.white, black: g.black, event: g.event, year: g.year, keys: g.keys, title: g.title,
          studyColor: side === 'both' ? 'both' : winner(classicPgn(g)),
        }));
      } else if (s === 'online') {
        const user = $('m-user').value.trim();
        if (!user) { $('m-user').focus(); throw new Error('Enter a player\'s username, or pick one of the suggestions.'); }
        const site = $('m-site').value;
        head(`Downloading ${user}'s games from ${site === 'lichess' ? 'Lichess' : 'Chess.com'}…`);
        const opts = { max: +$('m-max').value, timeClass: $('m-tc').value, signal };
        const raw = site === 'lichess' ? await lichessGames(user, opts) : await chessComGames(user, opts);
        games = raw.map((g) => ({
          ...g, id: `master:${g.id}`, white: tag(g.pgn, 'White'), black: tag(g.pgn, 'Black'),
          event: tag(g.pgn, 'Event'), studyColor: g.userColor,
        }));
      } else {
        games = pgnGames($('m-pgn').value, '').map((g) => ({
          ...g, id: `master:${g.id}`, white: tag(g.pgn, 'White'), black: tag(g.pgn, 'Black'),
          event: tag(g.pgn, 'Event'), year: yearOf(g.pgn), studyColor: side === 'both' ? 'both' : winner(g.pgn),
        }));
      }
      if (!games.length) throw new Error('No standard chess games were found.');
      if ($('m-skip').checked) {
        const before = games.length;
        games = games.filter((g) => !store.isAnalysed(g.id));
        if (before > games.length) log(`Skipped ${before - games.length} game${before - games.length === 1 ? '' : 's'} analyzed before.`);
      }
      if (!games.length) { head('Those games were already analyzed. Uncheck "Skip games already analyzed" to redo them.'); bar(1); return; }

      head('Loading Stockfish…');
      const engine = await getEngine();
      for (let i = 0; i < games.length; i++) {
        const g = games[i];
        const name = g.title || `${g.white || 'White'} vs ${g.black || 'Black'}`;
        head(`Analyzing game ${i + 1} of ${games.length}: ${name}…`);
        try {
          const puzzles = await analyzeMasterGame(g, engine, {
            cfg: { ...MASTER_DEFAULTS, depth },
            signal,
            onProgress: (f) => bar((i + f) / games.length),
          });
          store.addGame(g.id, puzzles);
          found += puzzles.length;
          log(`${name}: ${puzzles.length ? `${puzzles.length} puzzle${puzzles.length === 1 ? '' : 's'}` : 'no clear tactics'}`);
        } catch (err) {
          if (err.name === 'AbortError') throw err;
          log(`Couldn't read ${name}: ${err.message}`, 'err');
        }
      }
      bar(1);
      head(`Done. ${found} new puzzle${found === 1 ? '' : 's'} from ${games.length} game${games.length === 1 ? '' : 's'}.`);
      if (found) {
        const b = document.createElement('a');
        b.href = '#train';
        b.innerHTML = '<button type="button" class="primary">Train on master games</button>';
        b.addEventListener('click', () => { $('f-cat').value = 'master'; });
        st.append(b);
        onAdded();
      }
    } catch (err) {
      if (err.name === 'AbortError') head(`Stopped. ${found} new puzzle${found === 1 ? '' : 's'} kept.`);
      else {
        head('');
        log(err instanceof TypeError && /fetch/i.test(err.message) ? 'Could not reach the site. Check your connection.' : err.message, 'err');
      }
    } finally {
      $('m-go').disabled = false;
      $('m-cancel').hidden = true;
      abort = null;
    }
  });
}
