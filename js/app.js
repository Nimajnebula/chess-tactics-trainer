import { Chess } from './vendor/chess.js';
import { Board } from './board.js';
import { getEngine, getEngines } from './engine.js';
import { analyzeGameFull, winPct, uciToMove, sameMove, DEFAULTS } from './analyzer.js';
import { chessComGames, lichessGames, lichessGameCount, pgnGames, MAX_GAMES, lookupGameDetails } from './importers.js';
import { GameQueue, Pace, analyzeMany, cfgFor, engineCount, clock, modeOf, MODES } from './batch.js';
import * as store from './store.js';
import { playable, filterPuzzles, sortPuzzles, pageOf, kindCounts, KINDS, libraryStats, playLabel, trainQueue, isSolved } from './library.js';
import { upNext, noteShown, loadShown, saveShown, SHOWN_KEY } from './next-puzzle.js';
import { initMasters, showMasters } from './masters-view.js';
import { initEndgames, showEndgames } from './endgames-view.js';
import { initGame, showGame } from './game-view.js';
import { initLines, showLines, linesActive } from './opening-practice-view.js';
import { initFinish, showFinish, finishList } from './finish-view.js';
import { initThreats, showThreats, threatsNow, threatData, findOne } from './threat-view.js';
import { renderOpenings, wireOpenings, gameRecord, gameRatings } from './openings-view.js';
import { renderProfile } from './profile-view.js';
import { renderPractice, wirePractice } from './practice-view.js';
import { saveLast, lastThing } from './last.js';
import { initTopBar } from './top-bar.js';
import { emptyHtml, markEmpty } from './empty.js';
import { missedPattern, patternText, week, setGain } from './set-end.js';
import { todaySet, GUEST_FROM, loadToday, markToday, noteGain, todayTitle, todayLine, doneText, comesBack, placeOf, setName, word, lower } from './today.js';
import { daySession, markStep, threatOfDay, stepHref, nextWords, stepTitle, timeText, pathHtml, stepPlace, thenText } from './session.js';
import { ENDGAMES, endgameById, nextUp, resultOf, goalText, sideToPlay } from './endgames.js';
import { prefs, setPref, segHtml, CHOICES } from './prefs.js';
import { startThinking, timeLeft } from './thinking.js';
import { setSiteView, nameChoices, nameView, SITE_VIEWS } from './sites.js';
import { notePractice } from './carry-over-view.js';
import { renderScorecard, wireScorecard } from './scorecard-view.js';
import { howHtml } from './how.js';
import { initReview, showReview } from './review-view.js';
import { coachFor, puzzleQuestion, tacticShow } from './coach.js';
import { coachWords, coachTarget, arrowsAt } from './coach-links.js';
import { initSound, playSound, drawMute } from './sound.js';
import { loadBook, bookBest } from './opening-book.js';
import { mountExplorer } from './explore.js';
import { punishment } from './punish.js';
import { canPlayOut } from './playout.js';
import { mountPlayout } from './playout-view.js';
import { renderYou, renderHabits, renderMore, renderRatings, nextPage, wireYou } from './you-view.js';
import { settingsGroup, wireSettings } from './settings-view.js';
import { renderClock, wireClock } from './clock-view.js';
import { initFriends, showFriends, loadFriends, friendMoves, friendsNews } from './friends-view.js';
import { foundLine, doneLine as friendDone, toFind } from './friends.js';
import { initFeedback } from './feedback.js';
import { initCommunity, countSolve } from './community.js';
import { renderPuzzles } from './puzzles-view.js';
import { renderWhich, wireWhich, whichLinkHtml, whichNow, whichText } from './which.js';
import { rowsHtml } from './rows.js';
import { initInstall, renderInstall } from './app-install.js';
import { setWin, swingWin, waitWin, showWinBar, puzzleWin, winFor, sayFor } from './winbar.js';
import { toTop, stayHere } from './to-top.js';
import { stats, titleFor, lineFor, miniBoardHtml, dayText, dayKey as localDay } from './lounge.js';
import { dayKey, dayLabel, nextDayStart, interest, standout, sharedOfDay, fromShared, asTrainPuzzle, toShare } from './daily.js';
import { sharedConfig, fetchDailyPool, share, fetchAllShared, addNames, mayShare, SHARE_KEY, SHARE_CHUNK } from './shared.js';
import { puzzleLink, readPuzzle, sentLine, sentDone, shareText } from './share-link.js';
import { communityPuzzles, recordCommunity } from './survival.js';
import { difficulty, ESTIMATE_RD } from './difficulty.js';
import { loadLevelRows, levelPuzzle, levelQueue, levelTarget, nearLevel, withDetails, dayRows } from './level.js';
import { OPENER, needsStarter, starterQueue, opener } from './starter.js';
import { initFresh } from './fresh.js';
import { counts as firstTry, ratingLabel, diffLabel } from './rating.js';
import { initSurvival, showSurvival } from './survival-view.js';
import { basicPuzzles, isBasic, isOwn } from './basics.js';
import { refreshTitled, versus, opponentTitle } from './titles.js';
import { playersHtml, needsDetails, siteOf } from './players.js';
// "GM Hikaru" as plain text, for labels and logs.
const oppText = (p) => `${opponentTitle(p) ? `${opponentTitle(p)} ` : ''}${p.opponent || 'opponent'}`;
import { cloud, initAccount, renderAccount, startAccount, stopSync, isChecking, showSetup, hasAccount, isNewVisitor, catchReturn } from './account-view.js';
import { ownGamesOnly, importAccounts } from './connect.js';
import { THEMES, theme, setTheme, LOOKS, looks, setLook, lookHtml, followTop } from './theme.js';
import { yourPlay } from './your-play.js';
import { displayName, ownGames, importSources, linkedSites, playedBy, SITES } from './accounts.js';
import { puzzleToPgn, puzzlesToPgn, selectPuzzles, chunks, lichessAnalysisUrl, chessComAnalysisUrl, exportFileName, LICHESS_STUDY_MAX } from './export.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const CAT = { missed_win: 'Missed win', blunder: 'Blunder', positional: 'Critical positional move', master: 'Master game', basic: 'Basic puzzle', level: 'Lichess puzzle' };
// The chip on a puzzle: its kind, but the move of the day is never called a master game.
// Kinds that say how the position stands, so they wait until the puzzle is over.
const CAT_TELLS = ['missed_win', 'blunder', 'positional'];
const chipLabel = (p) => (p.daily ? 'Move of the day' : p.weekly ? 'Puzzle of the week' : p.friend ? 'Brilliant move' : CAT[p.category]);
const BASICS_BTN = '<button type="button" data-basics>Try five basic puzzles</button>';
const PRIORITY = { missed_win: 0, blunder: 1, positional: 2, master: 3, basic: 4 }; // Ben's order of importance
const fmtDate = (t) => (t ? new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const sideName = (c) => (c === 'w' ? 'White' : 'Black');
const moveLabel = (p, san) => `${p.moveNo}${p.userColor === 'w' ? '.' : '...'} ${san}`;

/* ---------- Views ---------- */
// Seven pages in the header; every other page belongs to one of them.
// Pages that are a part of another one now: their old addresses open it at that part.
const PARTS = { daily: 'puzzles' };
const PART_AT = { daily: 'potw' };
const YOU_VIEWS = ['profile', 'weaknesses', 'scorecard', 'clock', 'ratings', 'friends', 'which', 'settings', 'how', 'account'];
// The pages that count your games. They count the ones picked under Which games count.
const COUNTS = ['profile', 'weaknesses', 'scorecard', 'openings', 'clock', 'ratings'];
const SECTION = { done: 'home', train: 'practice', library: 'practice', threats: 'practice', finish: 'practice', survival: 'practice', endgames: 'practice', masters: 'practice', lines: 'practice', game: 'practice', puzzles: 'practice', openings: 'practice', import: 'analysis',
  ...Object.fromEntries(YOU_VIEWS.map((v) => [v, 'you'])) };
const VIEWS = ['home', 'train', 'done', 'practice', 'puzzles', 'weaknesses', 'scorecard', 'survival', 'import', 'analysis', 'masters', 'endgames', 'finish', 'lines', 'game', 'threats', 'library', 'openings', 'profile', 'clock', 'ratings', 'which', 'friends', 'settings', 'how', 'account'];
// What the browser's tab and history say, so two open pages can be told apart.
const PAGE_NAMES = {
  home: 'Today', train: 'A puzzle', puzzles: 'Puzzles', done: 'Your session', practice: 'Practice', survival: 'Survival', import: 'Add games', analysis: 'Your games',
  masters: 'Master games', game: 'A master game', endgames: 'Endgames', finish: 'Unfinished wins', lines: 'Openings', threats: 'Spot the threat', library: 'Find a puzzle',
  profile: 'You', weaknesses: 'Habits', scorecard: 'Tactics', openings: 'Your openings', clock: 'Your clock', ratings: 'Ratings', which: 'Which games count', friends: 'Friends', settings: 'Settings', how: 'How it works', account: 'Get started',
};
// A new page opens at its top: without this, a game picked halfway down the Masters or Endgames
// list opened with its board scrolled off a phone screen.
let lastHash = null;
let cameFrom = ''; // the page before Settings, for a message about it
function route() {
  // A first visit starts with a puzzle to play (js/first-puzzle.js). #account on its own (the menu) leads to Settings once
  // there is an account or a linked username to manage.
  if (!location.hash && isNewVisitor()) history.replaceState(null, '', '#account');
  if (location.hash === '#account' && hasAccount()) history.replaceState(null, '', '#settings');
  const moved = location.hash !== lastHash, from = lastHash;
  if (lastHash !== null && moved) toTop();
  if (moved && lastHash !== null && !/^#(settings|profile|how)/.test(lastHash)) cameFrom = lastHash || '#home';
  lastHash = location.hash;
  let [name, arg, rest] = location.hash.slice(1).split('/');
  if (name === 'week') { location.replace(`#profile${arg ? `/${arg}` : ''}`); return; } // Your week is the top of You now
  const fromFriend = name === 'p'; // #p/… is a puzzle a friend sent, played on Train
  if (fromFriend) name = 'train';
  const part = PARTS[name] ? name : null;
  const v = VIEWS.includes(name) ? name : PARTS[name] || 'home';
  VIEWS.forEach((n) => ($(`view-${n}`).hidden = n !== v));
  // A step of today's session is still Today, wherever its board is.
  const inDay = (v === 'train' && onDay) || (['threats', 'endgames'].includes(v) && arg && daySteps.at(v === 'threats' ? 'threat' : 'endgame', decodeURIComponent(arg)));
  const section = inDay ? 'home' : SECTION[v] || v;
  document.documentElement.dataset.page = v;
  document.title = `${part === 'daily' ? 'Move of the day' : PAGE_NAMES[v]} | Winning Side`;
  if (v !== 'analysis') document.documentElement.removeAttribute('data-reviewing'); // a game left open there must not hide the top of this page
  document.querySelectorAll('.side a[data-view]').forEach((a) => {
    a.classList.toggle('on', a.dataset.view === section);
    if (a.dataset.view === section) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  $('f-pick').open = false;
  if (v === 'library') { renderLibrary(); whenWaiting('library', renderLibrary); }
  if (v === 'masters') showMasters(arg);
  if (v === 'endgames') showEndgames(arg);
  if (v === 'lines') showLines(arg, rest);
  if (v === 'game') showGame(location.hash, from);
  // #analysis/<game>/<ply> opens the game right after that move: "See the game" on a puzzle.
  if (v === 'analysis') showReview(arg && decodeURIComponent(arg), rest);
  // #openings/w or #openings/b is the list for one color (a link from Habits), and #openings/<key> one opening.
  if (v === 'openings' && ['w', 'b'].includes(arg)) $('o-color').value = arg;
  if (v === 'openings') renderOpenings((id) => { location.hash = '#train'; nextPuzzle(id); }, arg ? decodeURIComponent(arg) : '');
  if (v === 'profile') renderPlay(arg);
  if (v === 'weaknesses') renderHabits(practiceSet);
  if (v === 'clock') renderClock(practiceSet);
  if (v === 'ratings') renderRatings();
  if (v === 'which') renderWhich();
  nextPage(v);
  if (v === 'friends') showFriends();
  if (COUNTS.includes(v) || v === 'analysis') document.querySelectorAll('[data-which-at]').forEach((el) => { el.innerHTML = whichLinkHtml({ latest: v === 'analysis' }); });
  if (v === 'analysis') $('rv-ways').innerHTML = rowsHtml([{ title: 'Add games', text: 'Check for new ones, or add a file', href: '#import' }, ...(((w) => (w.mine.length || w.sites.length ? [{ title: 'Which games count', text: whichText(w), href: '#which' }] : []))(whichNow({ latest: true })))]);
  if (v === 'scorecard') renderScorecard(practiceSet);
  if (v === 'survival') showSurvival();
  if (v === 'import') renderImport();
  if (v === 'home') { renderHome(); shareNew(); findGuest(); }
  if (v === 'done') renderDone();
  if (v === 'practice') { drawPractice(); whenWaiting('practice', drawPractice); }
  if (v === 'puzzles') { drawPuzzles(); renderDaily(); whenWaiting('puzzles', drawPuzzles); }
  if (v === 'account') showSetup(arg);
  if (v === 'settings') settingsGroup(arg);
  if (v === 'settings') { renderAccount(); renderTheme(); renderTraining(); renderInstall({ signedIn: !!cloud.user }); }
  if (v === 'how' && !$('how-body').innerHTML) $('how-body').innerHTML = howHtml();
  if (fromFriend) openSent(arg);
  else if (v === 'train') { dropStarter({ over: true }); if (SOURCES.includes(arg)) playFrom(arg); else if (!cur) nextPuzzle(); }
  const playing = v === 'account' && !!$('fp-board');
  document.documentElement.toggleAttribute('data-first', playing);
  if (v === 'finish') showFinish(arg); // like Masters and Endgames, it shows its own bar once a position is open
  else if (v === 'threats') showThreats(arg);
  else if (!['analysis', 'masters', 'endgames', 'game'].includes(v)) showWinBar(playing ? 'first' : v === 'home' ? 'home' : v === 'survival' ? 'survival' : v === 'lines' && linesActive() ? 'lines' : v === 'train' && cur ? 'train' : null); // Analysis shows its own once a game is open
  badges();
  if (part && moved) stayHere();
  if (part && moved) $(PART_AT[part])?.scrollIntoView();
}
addEventListener('hashchange', route);
const waysNow = () => ({ puzzles: playable(store.all()), games: yourPlay().games, unfinished: finishList().list, threats: threatsNow(), waiting: waitingPuzzle(), last: lastThing(), rating: store.puzzleRating() && Math.round(store.puzzleRating().r) });
const drawPractice = () => renderPractice(waysNow());
const drawPuzzles = () => renderPuzzles(waysNow());
// #train/mine and #train/level: the buttons on Puzzles say which ones to play.
function playFrom(src) {
  history.replaceState(null, '', '#train');
  lastHash = '#train';
  if (cur && source === src && !practicing && !onDay) return;
  endPractice();
  setSource(src);
}
// Once the built-in puzzle has been played, the one waiting on Train is known after the download.
function whenWaiting(view, draw) {
  if (level.rows || !needsStarter(store.all()) || starters()[0]) return;
  loadLevel().then(() => { if (!$(`view-${view}`).hidden) draw(); }).catch((e) => console.warn(e));
}

// You: the headline, then the overview. Without games there is only what the page will show.
function renderPlay(back) {
  if (renderProfile()) renderYou(back, practiceSet);
  else renderMore();
}
// Settings: light, dark, or whatever the device uses; then the site's colors, the board and the pieces.
function renderTheme() {
  $('theme-seg').innerHTML = THEMES.map(([k, label]) => `<button type="button" data-theme-pick="${k}" aria-pressed="${k === theme()}">${label}</button>`).join('');
  const now = looks();
  $('look-rows').innerHTML = Object.keys(LOOKS).map((k) => lookHtml(k, now[k])).join('');
}
$('theme-seg').addEventListener('click', (e) => {
  const pick = e.target.closest('[data-theme-pick]')?.dataset.themePick;
  if (!pick) return;
  setTheme(pick);
  document.querySelectorAll('[data-theme-pick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themePick === pick)));
});
$('look-rows').addEventListener('click', (e) => {
  const b = e.target.closest('[data-look]');
  if (!b) return;
  const now = setLook(b.dataset.look, b.dataset.value);
  $('look-rows').querySelectorAll(`[data-look="${b.dataset.look}"]`).forEach((o) => o.setAttribute('aria-pressed', String(o.dataset.value === now[b.dataset.look])));
});

// Settings: how you train.
function renderTraining() {
  const now = prefs();
  $('train-prefs').innerHTML = `${Object.keys(CHOICES).map((k) => `<div class="srow"><div><b>${CHOICES[k].label}</b><p>${CHOICES[k].note}</p></div>${segHtml(k, now[k])}</div>`).join('')}
    <div class="srow"><div><b>Puzzles from</b><p>Moves missed in your games or everyone's, or Lichess puzzles near your rating.</p></div><div class="seg" role="group" aria-label="Puzzles from"><button type="button" data-train-src="mine" aria-pressed="${source === 'mine'}">My games</button><button type="button" data-train-src="community" aria-pressed="${source === 'community'}">Everyone</button><button type="button" data-train-src="level" aria-pressed="${source === 'level'}">My level</button></div></div>`;
}
$('train-prefs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.pref) setPref(b.dataset.pref, b.dataset.value);
  if (b.dataset.trainSrc) { setSource(b.dataset.trainSrc, { go: false }); cur = null; }
  if (b.dataset.pref === 'sound') { drawMute(); playSound('move'); }
  renderTraining();
  const back = b.dataset.pref ? `[data-pref="${b.dataset.pref}"][data-value="${b.dataset.value}"]` : `[data-train-src="${b.dataset.trainSrc}"]`;
  $('train-prefs').querySelector(back)?.focus();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('f-pick').open) { $('f-pick').open = false; $('f-pick').querySelector('summary').focus(); }
});

// Something changed (a puzzle solved, new games in): the pages that count puzzles are drawn again.
function badges() {
  if (!$('view-home').hidden) renderHome();
}

/* ---------- Today ---------- */
// Today's moves: your own puzzles, a few a day (js/today.js). With none to play there, puzzles at
// your level take their place; only the Today page picks those (spare), once their file is in.
const dayExtra = () => (loadToday()?.extra || []).map((row) => levelPuzzle(row, communityProgress()));
// One of the set comes from another player's game, so everyone's puzzles get seen. It is looked for
// once a day, on the Today page, before the set is started.
let guest = null; // { id, row }
const guestOf = (row) => (row ? communityPuzzles([row], new Set(store.all().map((p) => p.fen)), communityProgress()) : []);
const dayGuest = () => guestOf(loadToday()?.guest);
function findGuest() {
  const set = today();
  if (guest || !shareCfg || set.guest || set.done || set.ids.length < GUEST_FROM || set.extra) return;
  loadCommunity().then((list) => {
    const p = nearLevel(list.filter((x) => !x.attempts && !x.solved), myTarget(), SHUFFLE_SEED)[0];
    if (!p) return;
    guest = { id: p.id, row: community.rows.find((r) => r.fen === p.fen) };
    badges();
  });
}
function today({ spare = false } = {}) {
  const kept = threatOfDay(); // the threat of the day gives its own move away
  return todaySet([...playable(store.all()).filter((p) => p.id !== kept), ...dayExtra(), ...dayGuest()], {
    n: prefs().moves, guest: spare ? guest : null,
    spare: spare && level.rows ? dayRows(level.rows, communityProgress(), store.puzzleRating(), prefs().moves, SHUFFLE_SEED, OPENER) : [],
  });
}
// The whole session: the moves, then a threat, then an endgame (js/session.js).
const session = (set = today()) => daySession({
  set, threats: () => threatData().list, getThreat: (id) => { const p = store.get(id); return p?.threat?.uci ? p : null; }, endgames: ENDGAMES, resultOf,
});
let justDone = false; // the last step of the session was just played
// What the pages of the later steps need to know about it.
const daySteps = {
  // Only the step you have come to: before that, its page is an ordinary one (playing it still counts).
  at: (kind, id) => { const { step, started } = session(); return started && step?.kind === kind && step.id === id; },
  mark(kind, id, res) { if (markStep(kind, id, res) && session().finished) justDone = true; },
  next: () => { const { step } = session(); return { href: stepHref(step), label: nextWords(step) }; },
  line(kind) {
    const now = session();
    const open = now.steps.some((x) => x.kind === kind && !x.over);
    return `${pathHtml(now, { now: kind })}<p class="day-at"><span>${stepPlace(now, kind)}</span>${open ? `<button type="button" class="txt" data-day-skip="${kind}">Skip</button>` : ''}</p>`;
  },
};
document.addEventListener('click', (e) => {
  const kind = e.target.closest('[data-day-skip]')?.dataset.daySkip;
  if (!kind) return;
  daySteps.mark(kind, session().steps.find((x) => x.kind === kind)?.id, 's');
  location.hash = daySteps.next().href;
});
// Start and Carry on play today's moves, whatever Train was set to before.
let onDay = false;
$('t-acts').addEventListener('click', (e) => {
  if (!e.target.closest('[data-day-start]')) return;
  endPractice();
  onDay = true;
  retrying = false;
  picked = false;
  if (!cur || cur.done || !today().left.includes(cur.p.id)) cur = null;
  chooseList();
});

// The step you are on, on its board, with one button to go on, and how it is going.
function renderHome() {
  const all = playable(store.all());
  const set = today({ spare: true });
  const day = session(set);
  const { step } = day;
  // Nothing of your own to play: the puzzles at your level have to come in first.
  if (!set.ids.length && !level.rows && !level.error) loadLevel().catch((e) => { console.warn(e); level.error = e; }).then(badges);
  const waiting = !set.ids.length && !level.rows && !level.error;
  const s = stats(all, store.reviewDays(), Date.now());
  const btn = (href, text, cls = 'txt', more = '') => `<a class="${cls === 'txt' ? 'txt' : 'btn primary'}" href="${href}"${more}>${text}</a>`;
  const go = (href, text, more) => btn(href, text, 'go', more);
  const other = btn('#practice', 'Practice something else');
  const left = set.left.map(getPuzzle);
  const next = step?.kind === 'moves' ? left[0] : step?.kind === 'threat' ? store.get(step.id) : null;
  const eg = step?.kind === 'endgame' ? endgameById(step.id) : null;
  const time = step && [step.kind === 'moves' ? thenText(day.steps) : '', timeText(day.steps)].filter(Boolean).join(' ');
  const start = day.started ? 'Carry on' : 'Start';
  let title = 'Today', line = '', acts = '';
  if (waiting) { /* a moment later the puzzles are in */ }
  else if (step?.kind === 'moves') {
    title = todayTitle(set, me(), day.steps.filter((x) => x.kind !== 'moves' && !x.over).length);
    line = todayLine(left, Date.now(), time);
    // Someone new hears what this is first.
    if (!all.length && !day.started && !linkedSites(store.accounts()).length) {
      title = 'Turn your own mistakes into puzzles';
      line = `Winning Side finds the moves you missed in your Chess.com and Lichess games. Until yours are in, here are ${lower(left.length)} from Lichess. ${time}`;
    } else if (left.every((p) => p.level)) line = all.length ? `You have found every move from your games for now, so these are Lichess puzzles near your level. ${time}` : `Lichess puzzles near your level, until your own games are in. ${time}`;
    acts = go('#train', start, ' data-day-start') + (all.length ? other : `${btn('#account/link', 'Add my games')}${BASICS_BTN}`);
  } else if (next) {
    title = stepTitle(step, me());
    line = `From ${next.opponent ? `your game against ${oppText(next)}` : 'one of your games'}. ${time}`;
    acts = go(stepHref(step), start) + other;
  } else if (eg) {
    title = stepTitle(step, me());
    line = `${eg.title}. ${goalText(eg)}. ${time}`;
    acts = go(stepHref(step), start) + (all.length ? other : btn('#account/link', 'Add my games'));
  } else {
    const { head, line: more } = set.ids.length ? doneText(set, set.ids.map(getPuzzle)) : { head: '', line: 'A new one is here tomorrow.' };
    title = todayTitle({ finished: true }, me());
    line = `${head} ${more}`.trim();
    const missed = missedToday(set, day), one = missed[0], pattern = one ? null : missedPattern(all);
    donePattern = pattern;
    acts = nextButton(one, pattern, missed.length === 1) + btn('#done', 'How it went');
  }
  $('t-title').textContent = title;
  $('t-sub').textContent = line;
  $('t-path').innerHTML = step && !waiting && day.steps.length > 1 ? pathHtml(day, { labels: true }) : '';
  $('t-acts').innerHTML = acts;
  const rating = store.puzzleRating(), news = friendsNews();
  $('t-stats').innerHTML = `${s.streak ? `<p><b>${s.streak} day${s.streak === 1 ? '' : 's'}</b>in a row</p>` : ''}${rating ? `<p><a href="#ratings"><b>${ratingLabel(rating)}</b>puzzle rating</a></p>` : ''}${news ? `<p><a href="#friends"><b>${news.n}</b>${news.text}</a></p>` : ''}`;
  const show = next || (day.finished ? getPuzzle(set.ids.at(-1)) : null);
  const openTo = (href, label, html, more = '') => `<a class="ht-board" href="${href}"${more} aria-label="${esc(label)}">${html}</a>`;
  $('home-train').innerHTML = waiting ? `<div class="ht-board">${miniBoardHtml(new Chess().fen(), 'w', null, { coords: true })}</div>`
    : next ? openTo(stepHref(step), step.kind === 'moves' ? `Start training: ${titleFor(next)}` : 'Spot the threat in this position', miniBoardHtml(next.fen, next.userColor, next.lastMove, { coords: true }), step.kind === 'moves' ? ' data-day-start' : '')
    : eg ? openTo(stepHref(step), `Play the endgame: ${eg.title}`, miniBoardHtml(eg.fen, sideToPlay(eg), null, { coords: true }))
    : `<div class="ht-board">${show ? miniBoardHtml(show.fen, show.userColor, show.lastMove, { coords: true }) : miniBoardHtml(new Chess().fen(), 'w', null, { coords: true })}</div>`;
  // With a move still to find the bar rests in the middle: it would say who is better.
  setWin('home', show ? puzzleWin(show) : 50, { color: show?.userColor || (eg ? sideToPlay(eg) : undefined), hidden: !day.finished });
  // No threat yet: older puzzles may hold one nobody has looked for.
  if (!waiting && !day.finished && !day.steps.some((x) => x.kind === 'threat')) findOne(() => !$('view-home').hidden, { not: set.ids, found: badges });
}

/* ---------- Today's set, finished ---------- */
let donePattern = null;
const found = new Set(); // moves that got away today and were found on another try
let retrying = false; // on the way back from one of those
// The steps of today that are still open: { board, name, href or id }.
function missedToday(set, day) {
  const moves = set.ids.filter((id) => set.res[id] === 0 && !found.has(id)).map((id) => withDetails(getPuzzle(id))).map((p) => ({ id: p.id, board: [p.fen, p.userColor, p.lastMove], p }));
  const rest = day.steps.filter((x) => x.kind !== 'moves' && x.res === 0).map((x) => {
    const p = x.kind === 'threat' ? store.get(x.id) : null, eg = p ? null : endgameById(x.id);
    return p ? { href: stepHref(x), board: [p.fen, p.userColor, p.lastMove], p } : eg ? { href: stepHref(x), board: [eg.fen, sideToPlay(eg)], eg } : null;
  });
  return [...moves, ...rest.filter(Boolean)];
}
// The one thing to do after today: the move that got away, else the kind of move that keeps getting
// away, else an endgame. Its button says which.
function nextButton(one, pattern, alone) {
  if (one?.id) return `<button type="button" class="btn primary" data-replay="${esc(one.id)}">Retry ${alone ? 'the puzzle' : 'a puzzle'} you missed</button>`;
  if (one) return `<a class="btn primary" href="${one.href}">${one.eg ? 'Try the endgame again' : 'Spot the threat you missed'}</a>`;
  if (pattern) return `<button type="button" class="btn primary" data-pattern>Practice ${esc(pattern.name.toLowerCase())}</button>`;
  const eg = nextUp();
  return eg ? `<a class="btn primary" href="#endgames/${eg.id}">Play an endgame</a>` : '<a class="btn primary" href="#survival">Play a survival run</a>';
}
function renderDone() {
  const set = today();
  const day = session(set);
  if (!day.finished) { location.replace('#home'); return; }
  const list = set.ids.map((id) => withDetails(getPuzzle(id)));
  const { head, line } = list.length ? doneText(set, list) : { head: '', line: 'A new one is here tomorrow.' };
  const all = playable(store.all());
  const days = stats(all, store.reviewDays(), Date.now()).streak;
  const last7 = week([...store.reviewDays(), ...all.filter((p) => p.last).map((p) => localDay(p.last))]);
  const rating = store.puzzleRating(), gain = setGain(set);
  // What to do next: the one that got away, else the kind of move that keeps getting away, else more puzzles.
  const missed = missedToday(set, day), one = missed[0];
  const pattern = one ? null : missedPattern(all);
  donePattern = pattern;
  const fresh = justDone;
  justDone = false;
  $('done-body').classList.toggle('fresh', fresh);
  if (fresh) playSound('finished');
  const against = one?.p && !one.p.community && !isBasic(one.p) ? oppText(one.p) : '';
  const back = missed.some((m) => m.p) ? ` ${comesBack(missed.map((m) => m.p).filter(Boolean))}` : '';
  const words = !one ? (found.size ? 'You found every one that got away.' : line)
    : `${missed.length === 1 ? 'One got away' : `${word(missed.length)} got away`}${against ? `, ${missed.length === 1 ? '' : 'the first '}against ${against.replace(/^vs /, '')}` : ''}.${back}`;
  const show = one?.board || (list.length ? [list.at(-1).fen, list.at(-1).userColor, list.at(-1).lastMove] : [new Chess().fen()]);
  const cta = nextButton(one, pattern, missed.length === 1);
  const rows = list.length + day.steps.filter((x) => x.kind !== 'moves').length;
  const mini = miniBoardHtml(show[0], show[1], show[2] ?? null, { coords: true });
  $('done-body').innerHTML = `<div class="done-l"><div class="say-col"><div class="card">
      <h1 class="say">${esc(head.replace(/\.$/, '')) || 'That\'s today done'}</h1><p class="lede">${head ? 'That\'s today done. ' : ''}${esc(words)}</p>
      ${pattern ? `<p class="lede done-pattern">${esc(patternText(pattern))}</p>` : ''}
      <div class="nums done-nums">${rating ? `<p><b>${ratingLabel(rating)}${gain > 0 ? ` <span>${diffLabel(gain)}</span>` : ''}</b>puzzle rating</p>` : ''}
        ${days ? `<p><b>${days} day${days === 1 ? '' : 's'}</b>in a row</p>` : ''}</div>
      <p class="week" role="img" aria-label="${last7.filter((d) => d.on).length} of the last 7 days">${last7.map((d) => `<i class="${d.on ? 'on' : ''}">${d.letter}</i>`).join('')}</p>
      <div class="acts">${cta}<a class="txt" href="#home">Done for today</a></div></div></div></div>
    <div class="done-board">${one && !one.href ? `<button type="button" class="ht-board" data-replay="${esc(one.id)}" aria-label="Try the move that got away once more">${mini}</button>` : one ? `<a class="ht-board" href="${one.href}" aria-label="Try it once more">${mini}</a>` : mini}</div>
    <details class="done-more"><summary>See all ${lower(rows)}</summary><ul class="done-list">${list.map((p) => `<li class="${set.res[p.id] ? 'found' : 'gone'}"><button type="button" data-replay="${esc(p.id)}" aria-label="Play ${esc(doneName(set, p))} again"><b>${esc(doneName(set, p))}</b><span>${esc(isBasic(p) ? p.name : p.level ? 'Lichess puzzle' : p.community ? `${p.players?.[p.userColor]?.name || 'Another player'}'s game` : oppText(p))}</span><em>${set.res[p.id] ? 'Found' : 'Missed'}</em></button></li>`).join('')}${day.steps.filter((x) => x.kind !== 'moves').map(stepRow).join('')}</ul></details>`;
}
// A row plays its puzzle again, so one that got away never says its move.
const doneName = (set, p) => (set.res[p.id] ? moveLabel(p, p.bestSan) : p.moveNo ? `Move ${p.moveNo}` : 'One to retry');
// The threat and the endgame, under the moves.
function stepRow(x) {
  const p = x.kind === 'threat' && store.get(x.id);
  if (x.kind === 'threat' && !p) return ''; // deleted since
  const [name, what, how] = p ? ['Threat', oppText(p), 'Spotted'] : ['Endgame', endgameById(x.id).title, endgameById(x.id).goal === 'draw' ? 'Held' : 'Won'];
  return `<li class="${x.res === 1 ? 'found' : x.res === 0 ? 'gone' : 'skipped'}"><a href="${stepHref(x)}"><b>${name}</b><span>${esc(what)}</span><em>${x.res === 1 ? how : x.res === 0 ? 'Missed' : 'Skipped'}</em></a></li>`;
}
for (const id of ['done-body', 't-acts']) $(id).addEventListener('click', (e) => {
  if (e.target.closest('[data-pattern]') && donePattern) return practiceSet({ title: donePattern.name, ids: donePattern.ids });
  const id = e.target.closest('[data-replay]')?.dataset.replay;
  if (id) { retrying = true; location.hash = '#train'; nextPuzzle(id); }
});

/* ---------- Move of the day ---------- */
// Everyone sees the same pick: the most interesting position players shared from their own
// imported games (never the built-in master games), new each day at 7:00 AM Eastern. Only flashy or hard-to-spot
// moves are featured (standout() in daily.js); on a day with none, there is no card.
const SHARED_IDS = 'tactics-trainer.shared-ids';
const NAMED_IDS = 'tactics-trainer.named-ids'; // shared puzzles whose names were added later
const DAILY_KEY = 'tactics-trainer.daily.v5'; // v5: the shared puzzles were cleared
const shareCfg = sharedConfig();
let daily = null; // { day, puzzle, count } once today's pick is in
// Earlier picks, saved before only standout moves were featured.
try { ['tactics-trainer.weekly', 'tactics-trainer.daily', 'tactics-trainer.daily.v2', 'tactics-trainer.daily.v3', 'tactics-trainer.daily.v4'].forEach((k) => localStorage.removeItem(k)); } catch {}

function dailyPick() {
  const now = Date.now();
  const day = dayKey(now);
  if (daily?.day !== day) {
    daily = null;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(DAILY_KEY)); } catch {}
    if (saved?.day === day && saved.puzzle) daily = saved;
    else if (shareCfg) loadShared(day, now);
  }
  return daily || { day, puzzle: null };
}

// One of your own puzzles on this position, with the details its game record adds (older
// puzzles didn't keep your name, rating or time control): the move of the day names its
// players from it when the shared row has no names.
function ownCopy(fen, name = me()) {
  const own = store.all().find((x) => x.fen === fen && isOwn(x));
  if (!own) return null;
  const game = store.game(own.gameId) || {};
  return { ...own, user: own.user || game.user || name, myRating: own.myRating ?? game.myRating, oppRating: own.oppRating ?? game.oppRating,
    userTitle: own.userTitle || game.userTitle, opponentTitle: own.opponentTitle || game.opponentTitle, timeControl: own.timeControl || game.timeControl };
}

// The fields of the move of the day that name its players.
const dailyNames = (p) => ({ players: p.players, white: p.white, black: p.black, player: p.player, ...(p.timeControl ? { timeControl: p.timeControl } : {}) });

let loading = null;
function loadShared(day, now) {
  if (loading === day) return;
  loading = day;
  fetchDailyPool(shareCfg, now).then((rows) => {
    const p = sharedOfDay(rows, now);
    if (!p || dayKey() !== day) return;
    const count = rows.filter((r) => { const x = fromShared(r); return x && standout(x); }).length;
    daily = { day, puzzle: asTrainPuzzle(p, now, ownCopy(p.fen)), count };
    try { localStorage.setItem(DAILY_KEY, JSON.stringify(daily)); } catch {}
    renderDaily();
  }).catch((e) => console.warn(e));
}

let shown = null; // the puzzle on the card right now
// With Home open at 7:00 AM Eastern, the card moves on to the new day's pick by itself.
let rollover = null;
function scheduleRollover() {
  clearTimeout(rollover);
  const wait = Math.min(nextDayStart() - Date.now() + 2000, 2 ** 31 - 1);
  rollover = setTimeout(() => { if (!$('view-puzzles').hidden) renderDaily(); else scheduleRollover(); }, wait);
}
function renderDaily() {
  const box = $('potw');
  if (!box) return;
  scheduleRollover();
  const { puzzle: p, count } = dailyPick();
  shown = p;
  box.hidden = !p; // no standout move to show
  const row = (mini, text) => `${mini}<span><b class="potw-name">Move of the day</b><small>${text}</small></span>`;
  if (!p) {
    box.innerHTML = '';
    return;
  }
  const mine = store.get(p.id);
  const how = mine?.solved ? '<em class="potw-done">Solved</em>' : mine?.attempts ? 'Not solved yet' : `${sideName(p.userColor)} to play${p.mate > 0 ? ` and mate in ${p.mate}` : ''}`;
  box.innerHTML = `<div class="potw-card">
      <button type="button" class="pr-row" data-solve title="${count ? `Picked from ${count} standout move${count === 1 ? '' : 's'} players have shared` : 'From a game a player shared'}">${row(miniBoardHtml(p.fen, p.userColor, p.lastMove), `${esc(dayLabel())}. ${how}`)}</button>
    </div>`;
}

$('potw')?.addEventListener('click', (e) => {
  if (!e.target.closest('[data-solve]') || !shown) return;
  let p = store.get(shown.id);
  // Solved before the players' names were known: give the saved copy the names.
  if (p && !p.players && shown.players) { store.updatePuzzle(p.id, dailyNames(shown)); p = store.get(p.id); }
  p = p || store.addPuzzle(shown);
  if (practicing) endPractice();
  setSource('mine', { go: false });
  location.hash = '#train';
  nextPuzzle(p.id);
  $('board').scrollIntoView({ block: 'center', behavior: 'smooth' });
});

/* ---------- Other players' puzzles ---------- */
// Everything players have shared (the same table as the puzzle of the week), downloaded once
// per visit when the Other players switch or Survival needs it. Progress on them is kept in
// this browser only: they are not added to your collection.
const SOURCE_KEY = 'tactics-trainer.train-source';
const COMMUNITY_KEY = 'tactics-trainer.community';
const SOURCES = ['mine', 'community', 'level'];
const sourceOf = (v) => (SOURCES.includes(v) ? v : 'mine');
let source = sourceOf(localStorage.getItem(SOURCE_KEY));
let community = { rows: null, loading: null, error: null };

function communityProgress() {
  try { return JSON.parse(localStorage.getItem(COMMUNITY_KEY)) || {}; } catch { return {}; }
}
function loadCommunity() {
  if (community.rows) return Promise.resolve(communityList());
  if (!shareCfg) { community.rows = []; return Promise.resolve([]); }
  if (!community.loading) {
    community.loading = fetchAllShared(shareCfg).then((rows) => { community.rows = rows; community.error = null; })
      .catch((e) => { console.warn(e); community.error = e; })
      .finally(() => { community.loading = null; });
  }
  return community.loading.then(() => communityList());
}
let communityCache = null;
function communityList() {
  if (!community.rows) return [];
  const key = `${community.rows.length}|${store.all().length}|${localStorage.getItem(COMMUNITY_KEY) || ''}`;
  if (communityCache?.key !== key) {
    const own = new Set(store.all().map((p) => p.fen));
    communityCache = { key, list: communityPuzzles(community.rows, own, communityProgress()) };
  }
  return communityCache.list;
}
const isCommunity = () => source === 'community' && !practicing && !onDay;

/* ---------- Puzzles at your level ---------- */
// Lichess puzzles that ship with the site (js/level.js), nearest to your puzzle rating first.
// Like other players' puzzles, they never join your collection.
let level = { rows: null, error: null };
const loadLevel = () => loadLevelRows().then((rows) => { level = { rows, error: null }; return levelList(); });
let levelCache = null;
function levelList() {
  if (!level.rows) return [];
  const key = localStorage.getItem(COMMUNITY_KEY) || '';
  if (levelCache?.key !== key) {
    const done = communityProgress();
    levelCache = { key, list: level.rows.map((r) => levelPuzzle(r, done)) };
  }
  return levelCache.list;
}
const isLevel = () => source === 'level' && !practicing && !onDay;
// Nothing from your own games yet: Train plays Lichess puzzles until there is (js/starter.js).
const isStarter = () => source === 'mine' && !practicing && !onToday() && needsStarter(store.all());
const starters = () => starterQueue(levelList(), { rating: store.puzzleRating(), progress: communityProgress(), seed: SHUFFLE_SEED });
const addGamesHref = () => (hasAccount() ? '#import' : '#account/link');
// The one waiting on Train, for the pages that show a board while they have nothing of their own.
const waitingPuzzle = () => (needsStarter(store.all()) ? upNext(starters(), lately, { back: false }) || opener() : null);
// Your own puzzles came in while one of these was on the board: they go first, unless you had started on it.
function dropStarter({ over = false } = {}) {
  if (!cur?.starter || isStarter()) return;
  if (cur.done ? over : !cur.step && !cur.tried && cur.clean) cur = null;
}
const myTarget = () => levelTarget(store.puzzleRating());
// A puzzle by id, from your collection, other players' or the ones at your level.
const getPuzzle = (id) => (id == null ? null : store.get(id) || (sent?.p?.id === id && sent.p) || friendMoves().find((p) => p.id === id) || communityList().find((p) => p.id === id) || levelList().find((p) => p.id === id) || [opener(communityProgress())].find((p) => p.id === id) || dayExtra().find((p) => p.id === id) || dayGuest().find((p) => p.id === id));

// The words on the picker: which puzzles these are.
function pickName() {
  const kind = $('f-cat').selectedOptions[0].textContent;
  const starter = isStarter();
  $('f-cat').parentElement.hidden = isLevel() || starter; // the kinds are about mistakes in games
  $('f-name').textContent = starter ? 'Lichess puzzles' : isLevel() ? 'Puzzles at my level' : source !== 'community' ? kind : ['all', 'today'].includes($('f-cat').value) ? 'Everyone\'s puzzles' : `Everyone's: ${kind.toLowerCase()}`;
}
function setSource(v, { go = true } = {}) {
  source = sourceOf(v);
  onDay = false;
  try { localStorage.setItem(SOURCE_KEY, source); } catch {}
  document.querySelectorAll('#f-src [data-src]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.src === source)));
  pickName();
  if (!go) return;
  cur = null;
  if (source === 'community' && !community.rows) {
    showLoading('Loading puzzles from other players…', 'Positions from other players\' games.');
    loadCommunity().then(() => { if (source === 'community' && !$('view-train').hidden && !cur) nextPuzzle(); });
    return;
  }
  if (source === 'level' && !level.rows) {
    showLoading('Loading puzzles at your level…', 'Lichess puzzles near your puzzle rating.');
    loadLevel().catch((e) => { console.warn(e); level.error = e; }).then(() => { if (source === 'level' && !$('view-train').hidden && !cur) nextPuzzle(); });
    return;
  }
  nextPuzzle();
}
function showLoading(title, text) {
  playout.stop();
  setLine();
  board.set({ chess: new Chess('8/8/8/8/8/8/8/8 w - - 0 1', { skipValidation: true }), orientation: 'w', lastMove: null, marks: {}, locked: true });
  aboutOff();
  $('puzzle-card').innerHTML = `<div class="card"><h2>${title}</h2><p class="meta">${text}</p></div>`;
}

// Every puzzle from your own games goes to the shared table with both players' names, for other
// players to find: nothing to turn on. Only signed in with a connected chess account (supabase/connect.sql), so deleting the
// account deletes them too. After an import, a background check, and each visit to Today.
let sharing = false;
const canShare = () => !!cloud.user && linkedSites(importAccounts()).length > 0;
const savedIds = (key) => { try { return new Set(JSON.parse(localStorage.getItem(key)) || []); } catch { return new Set(); } };
async function shareNew() {
  if (!shareCfg || sharing || !canShare()) return;
  const ids = savedIds(SHARED_IDS), choice = localStorage.getItem(SHARE_KEY);
  const list = toShare(playable(store.all()).filter((p) => mayShare(p, choice) && playedBy({ site: siteOf(p), user: p.user || store.game(p.gameId)?.user }, importAccounts())), ids);
  sharing = true;
  try {
    for (let i = 0; i < list.length && canShare(); i += SHARE_CHUNK) {
      const some = list.slice(i, i + SHARE_CHUNK);
      await share(shareCfg, some, fetch, await cloud.token());
      some.forEach((p) => ids.add(p.id));
      localStorage.setItem(SHARED_IDS, JSON.stringify([...ids]));
    }
    await nameOld(ids, list);
  } catch (e) { console.warn(e); } finally { sharing = false; }
}
// Puzzles shared before names were kept: add the players' names to them.
async function nameOld(ids, list) {
  const named = savedIds(NAMED_IDS);
  // Only when the game says who played it: guessing could share another player's rating as yours.
  const old = store.all().filter((p) => ids.has(p.id) && !named.has(p.id) && !list.includes(p) && (p.user || store.game(p.gameId)?.user)).slice(0, 20);
  const done = await addNames(shareCfg, old.map((p) => ownCopy(p.fen, '') || p));
  [...old.slice(0, done), ...list].forEach((p) => named.add(p.id));
  localStorage.setItem(NAMED_IDS, JSON.stringify([...named]));
}

/* ---------- A puzzle from a friend ---------- */
let sent = null; // { code, p }: the puzzle in the link that was opened (js/share-link.js)
function openSent(code) {
  if (sent?.code === code && cur) return;
  const p = readPuzzle(code);
  sent = { code, p };
  endPractice();
  if (!p) {
    explorer.close();
    playout.stop();
    settle(false);
    cur = null;
    board.set({ chess: new Chess(), orientation: 'w', lastMove: null, marks: {}, locked: true });
    aboutOff();
    $('puzzle-card').innerHTML = `<div class="card"><h2>This link is broken</h2><p class="meta">Part of it may be missing. Ask your friend to send it again.</p>
      <div class="acts"><a class="btn primary" href="#home">Go to Winning Side</a></div></div>`;
    return;
  }
  Object.assign(p, communityProgress()[p.id] || {});
  nextPuzzle((store.all().find((x) => x.fen === p.fen && isOwn(x)) || p).id); // your own puzzle stays yours
}
// Someone who came by the link and has nothing of their own here yet.
const isGuest = () => !!cur?.p.sent && !store.all().length && !me();
async function sharePuzzle(btn) {
  const { p } = cur;
  // From another friend's link the first sender's name goes along; it was their game.
  const url = p.sent ? `${location.href.split('#')[0]}#p/${sent.code}` : puzzleLink(p, isOwn(p) ? p.user || me() : '', location.href);
  // Phones have a share sheet with every chat on it; a computer copies the link.
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { return await navigator.share({ title: 'Winning Side', text: shareText(p), url }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const ok = await copyText(url);
  $('puzzle-card').querySelector('.share-url')?.remove();
  btn.textContent = ok ? 'Link copied' : 'Copy this link:';
  if (!ok) { $('puzzle-card').querySelector('.acts').insertAdjacentHTML('beforeend', `<input class="share-url" readonly aria-label="Link to this puzzle" value="${esc(url)}">`); $('puzzle-card').querySelector('.share-url').select(); }
}

/* ---------- Training ---------- */
const board = new Board($('board'), { onMove: (uci) => (playout.active ? playout.move(uci) : explorer.active ? explorer.move(uci) : userMove(uci)) });
// Once a puzzle is over, the board turns into an analysis board on that position.
const explorer = mountExplorer({ boardEl: $('board'), board, prefix: 'p-ex', getEngine, isShown: () => !$('view-train').hidden,
  arrows: (line) => tacticArrows(line),
  onWin: (white, score) => cur && (white == null ? waitWin('train') : trainWin(winFor(cur.p.userColor, white), score)) });
$('p-more').insertBefore($('p-ex-tools'), $('p-details')); // under the buttons, with Details
// Play it out: on from the end of the puzzle against Stockfish (js/playout-view.js).
const playout = mountPlayout({ board, card: $('puzzle-card'), getEngine,
  onWin: (win, score) => cur && trainWin(win, score),
  onWon: (p) => { if (store.get(p.id)) store.updatePuzzle(p.id, { wonOut: Date.now() }); },
  nextLabel: () => nextLabel() });
function startPlayout() {
  const moves = cur.chess.history({ verbose: true }).map((m) => m.lan);
  explorer.close();
  $('p-more').hidden = true;
  $('p-facts').innerHTML = '';
  playout.begin(cur.p, moves);
  trainWin(puzzleWin(cur.p));
  toTop();
}
function stopPlayout() {
  playout.stop();
  trainWin(puzzleWin(cur.p));
  renderCard();
  explore();
}
// On a phone the words are under the board: scroll back up to it.
function bringUp(el) {
  const top = el.getBoundingClientRect().top;
  if (top < 0) scrollBy({ top: top - 60, behavior: 'smooth' });
}
// The coach's tactic as arrows, when the board is at the move that has it.
function tacticArrows(line) {
  const c = cur?.done ? coached.get(cur.p.id) : null;
  const same = c?.show && line.start === cur.p.fen && c.show.line.slice(0, c.show.ply).every((u, i) => line.moves[i]?.lan === u);
  return same ? arrowsAt(c, 'best', line.ply) : [];
}
const explore = () => explorer.open(cur.p.fen, cur.chess.history({ verbose: true }).map((m) => m.lan), { orientation: cur.p.userColor, solution: cur.p.solution, mate: cur.p.mate, solved: cur.cls === 'ok' });
let cur = null; // { p, chess, step, clean, done, msg, cls }
let forcedId = null;
let practicing = null; // { title, ids: Set } from the Weaknesses page

// Train on one set of puzzles (a weakness).
function practiceSet({ title, ids, focus = null, first = undefined, friends = false }) {
  setSource('mine', { go: false });
  practicing = { title, ids: new Set(ids), focus, friends };
  retrying = false;
  if (!friends) saveLast({ kind: 'set', title, ids: [...ids], focus });
  $('f-set-name').textContent = title;
  $('f-set').hidden = false;
  cur = null;
  location.hash = '#train';
  if (first || !$('view-train').hidden) nextPuzzle(first);
}
// Your friends' brilliant moves, one after the other, from the one picked.
function solveFriends(id) {
  practiceSet({ title: 'Friends\' moves', ids: friendMoves().map((p) => p.id), first: id, friends: true });
}
// The ones still to find, from the one after this puzzle and round again.
function friendsLeft() {
  const all = friendMoves(), at = all.findIndex((p) => p.id === cur?.p.id);
  return toFind([...all.slice(at + 1), ...all.slice(0, Math.max(at, 0))]);
}
function endPractice() {
  practicing = null;
  $('f-set').hidden = true;
}

// Train plays puzzles in a random order, new for each visit, and skips ones you've solved.
const SHUFFLE_SEED = (Math.random() * 2 ** 31) | 0;
// Today's set is what Train plays until it is finished, unless you pick something else.
let picked = false;
const onToday = () => (onDay && !practicing) || !isCommunity() && !isLevel() && !practicing && $('f-cat').value === 'today';
function chooseList() {
  const set = today();
  const opt = $('f-cat').querySelector('[value=today]');
  opt.hidden = opt.disabled = !set.ids.length || (set.finished && $('f-cat').value !== 'today');
  opt.textContent = setName(set.ids.length || prefs().moves);
  if (!picked) $('f-cat').value = set.left.length ? 'today' : 'all';
  pickName();
}
// What was on the board lately, so the next puzzle is never one you just had (js/next-puzzle.js).
let lately = loadShown();
function wasShown(p) {
  const now = noteShown(lately, p);
  if (now !== lately) saveShown(lately = now);
}
function queue() {
  if (practicing?.friends) return toFind(friendMoves());
  if (onToday()) return today().left.map(getPuzzle);
  if (isStarter()) return starters();
  if (isLevel()) return levelQueue(levelList(), myTarget(), SHUFFLE_SEED);
  // Other players' puzzles: the ones nearest to your puzzle rating first.
  if (isCommunity()) return nearLevel(trainQueue(communityList(), { cat: $('f-cat').value === 'today' ? 'all' : $('f-cat').value }), myTarget(), SHUFFLE_SEED);
  return trainQueue(playable(store.all()), { cat: $('f-cat').value, ids: practicing?.ids || null, seed: SHUFFLE_SEED });
}

function nextPuzzle(id) {
  if (cur) wasShown(cur.p);
  explorer.close();
  playout.stop();
  settle(false);
  if (retrying && !id) { retrying = false; cur = null; if (session().finished) { location.hash = '#done'; return; } }
  if (!cur && !id) chooseList();
  if (onToday() && !id && today().finished) {
    // The set is over: what comes after it is every other puzzle.
    picked = false; onDay = false; cur = null; chooseList();
    if (!$('view-train').hidden) { const day = session(); if (day.finished) justDone = true; location.hash = stepHref(day.step); return; }
  }
  if (practicing?.friends && !id && !friendsLeft().length) { endPractice(); cur = null; location.hash = '#friends'; return; }
  const list = queue();
  // Skipping goes on to the one after it, and round again to what you skipped.
  const at = onToday() ? today().ids.indexOf(cur?.p.id) : -1;
  const after = at < 0 ? null : list.find((x) => today().ids.indexOf(x.id) > at);
  const starter = !id && isStarter();
  let waiting = false; // for the download, with nothing to play until it is here
  if (starter && !level.rows) {
    waiting = !!level.error || !list[0] || list[0].id === cur?.p.id;
    if (!waiting) loadLevel().catch((e) => console.warn(e)); // the built-in one is played meanwhile
    else if (!level.error) {
      cur = null;
      showLoading('Finding your next puzzle…', 'It comes from Lichess.');
      trainBar();
      loadLevel().catch((e) => { console.warn(e); level.error = e; }).then(() => { if (!cur && isStarter() && !$('view-train').hidden) nextPuzzle(); });
      return;
    }
  }
  let p = waiting ? null : id ? getPuzzle(id) : practicing?.friends ? friendsLeft()[0] : after
    || (onToday() ? list.find((x) => x.id !== cur?.p.id) || list[0] : upNext(list, lately, { now: cur?.p.id, back: !isLevel() && !starter }));
  if (!p && (isLevel() || starter)) {
    if (!level.rows && !level.error) return setSource('level');
    const failed = !level.rows;
    level.error = null; // the button tries again
    cur = null;
    board.set({ chess: new Chess(), orientation: 'w', lastMove: null, marks: {}, locked: true });
    aboutOff();
    $('puzzle-card').innerHTML = `<div class="card"><h2>${failed ? 'Could not load the puzzles' : 'All solved'}</h2>
      <p class="meta">${failed ? 'Check your connection and try again in a moment.' : `You've solved all ${levelList().length} of them.`}</p>
      <div class="row">${failed ? `<button type="button" class="btn primary" data-src-switch="${starter ? 'mine' : 'level'}">Try again</button>` : ''}${starter ? `<a class="${failed ? 'txt' : 'btn primary'}" href="${addGamesHref()}">Add my games</a>${BASICS_BTN}`
        : `<button type="button" class="${failed ? 'txt' : 'btn primary'}" data-src-switch="mine">Back to your puzzles</button>`}</div></div>`;
    trainBar();
    return;
  }
  if (!p && isCommunity()) {
    if (!community.rows) return setSource('community');
    cur = null;
    board.set({ chess: new Chess(), orientation: 'w', lastMove: null, marks: {}, locked: true });
    const n = communityList().length;
    aboutOff();
    $('puzzle-card').innerHTML = `<div class="card"><h2>${community.error ? 'Could not load other players\' puzzles' : n ? 'All solved' : 'No puzzles from other players yet'}</h2>
      <p class="meta">${community.error ? 'Check your connection and try again in a moment.'
        : n ? `You've solved all ${n} puzzles of this kind from other players. Pick another kind, or try Survival.`
        : 'They come here by themselves when players add their games.'}</p>
      <div class="row"><button type="button" class="btn primary" data-src-switch="level">Puzzles at my level</button><button type="button" class="txt" data-src-switch="mine">Back to your puzzles</button><a class="txt" href="#survival">Survival</a></div></div>`;
    trainBar();
    return;
  }
  if (!p) {
    cur = null;
    board.set({ chess: new Chess(), orientation: 'w', lastMove: null, marks: {}, locked: true });
    const all = playable(store.all());
    const total = all.length;
    const allSolved = total > 0 && all.every(isSolved);
    aboutOff();
    $('puzzle-card').innerHTML = `<div class="card"><h2>${allSolved ? 'All solved' : 'Nothing here yet'}</h2>
      <p class="meta">${allSolved
        ? `You've solved all ${total} of your puzzles. They are under Solved in <a href="#library">Find a puzzle</a> if you want to play one again, or import more games for new ones.`
        : 'No puzzles of this kind left to solve. Pick another kind, see the solved ones in <a href="#library">Find a puzzle</a>, or import more games.'}</p>
      <div class="acts"><a class="btn primary" href="#import">Add games</a><button type="button" class="txt" data-src-switch="level">Puzzles at my level</button><a class="txt" href="#masters">Master games</a></div></div>`;
    trainBar();
    return;
  }
  if (cur) toTop(); // a phone may have scrolled to the end of the last one
  // On from a friend's puzzle: the address stops pointing to it.
  if (sent && p !== sent.p && p.fen !== sent.p?.fen && location.hash.startsWith('#p/')) { history.replaceState(null, '', '#train'); lastHash = '#train'; }
  withDetails(p);
  cur = { p, level: puzzleDifficulty(p), chess: new Chess(p.fen), step: 0, clean: true, done: false, msg: '', cls: '', rated: isRated(p), change: null, starter: !!p.level && isStarter() };
  if (matchMedia('(max-width: 860px)').matches) showDetails(false); // on a phone they are a box under the next puzzle
  delete $('board').parentElement.dataset.won;
  board.set({ chess: cur.chess, orientation: p.userColor, lastMove: p.lastMove, marks: {}, locked: false });
  trainWin(puzzleWin(p));
  trainBar();
  renderCard();
  askCoach(p);
}
// Your chance in the puzzle on the board. It rests in the middle until the puzzle is
// over, after the last move of a long one, so it never gives away whether the position is won,
// level or lost. A move you play swings it for a moment: from what the position was worth to what
// that move leaves.
const trainWin = (win, score) => setWin('train', win, { color: cur.p.userColor, score, hidden: !cur.done });
function aboutOff() { $('p-more').hidden = true; $('p-facts').innerHTML = ''; setLine(); }
// Where you are in today's set: a tick for each move once you started the day, else the picker says
// "Second of five" and offers the other puzzles.
function setLine() {
  const set = cur && today();
  const at = set ? set.ids.indexOf(cur.p.id) : -1;
  const show = at >= 0 && onToday();
  $('p-ticks').innerHTML = show && onDay ? pathHtml(session(set), { now: 'moves', marks: set.ids.map((id, i) => (i === at ? 'now' : id in set.res ? 'on' : '')) }) : '';
  if (show) $('f-name').textContent = placeOf(at + 1, set.ids.length); else if (cur?.p.sent) $('f-name').textContent = 'From a friend'; else pickName();
}
// The bar is behind Train only while there is a puzzle on the board.
const trainBar = () => { if (!$('view-train').hidden) showWinBar(cur ? 'train' : null); };

// " Be6 forces mate in 4." The move is named, because you may have solved the puzzle with another one.
const matesIn = (p, san) => (p.mate > 0 ? ` ${esc(san)} forces mate in ${p.mate}.` : '');

// Text for a puzzle from a master game: [prompt, meta line, explanation].
function masterText(p) {
  if (p.daily || p.weekly) {
    const what = p.daily ? 'Move of the day' : 'Puzzle of the week';
    return {
      prompt: `${what}: find the strongest move.`,
      meta: `${what} · ${p.sharedBy || 'shared by a player'} · move ${p.moveNo}`,
      lines: [`The puzzle's move is <b>${esc(moveLabel(p, p.bestSan))}</b>.${matesIn(p, p.bestSan)}`],
    };
  }
  const who = p.player || sideName(p.userColor);
  const prompt = p.famous ? `${who} found the famous move of this game. Find it.`
    : p.playedWin >= 80 ? `${who} found a winning move here. Find it.`
    : `Only one move keeps ${who}'s advantage here. Find it.`;
  const when = p.year || fmtDate(p.date);
  const meta = `${esc([p.event, when].filter(Boolean).join(' ') || 'Master game')} · move ${p.moveNo}`;
  const lines = [`${esc(who)} played <b>${esc(moveLabel(p, p.playedSan))}</b>.`];
  if (p.altSan && p.altWin != null && p.playedWin - p.altWin >= 5) {
    lines.push(`${p.mate > 0 ? matesIn(p, p.playedSan).trim() : `It kept ${p.playedWin}% winning chances.`} The next-best move, ${esc(p.altSan)}, would have left ${p.altWin}%.`);
  }
  return { prompt, meta, lines };
}

// Text for another player's puzzle: [prompt, meta line, explanation]. It names the player to
// move when the puzzle was shared with names, else speaks of "a player"; the move they played
// isn't shared.
function communityText(p) {
  if (p.friend) return { prompt: 'Find the best move.', meta: `From ${esc(p.by)}'s game${p.date ? `, ${esc(dayText(p.date))}` : ''}`, lines: [`${esc(p.by)} played <b>${esc(moveLabel(p, p.bestSan))}</b>.`] };
  if (p.sent) return { prompt: 'Find the best move.', meta: 'Sent by a friend', lines: [`The best move is <b>${esc(moveLabel(p, p.bestSan))}</b>.${matesIn(p, p.bestSan)}`] };
  if (p.level) {
    return {
      prompt: 'Find the best move.',
      meta: `<a href="https://lichess.org/training/${encodeURIComponent(p.key)}" target="_blank" rel="noopener">See it on Lichess</a>`,
      lines: [`The best move is <b>${esc(moveLabel(p, p.bestSan))}</b>.${matesIn(p, p.bestSan)}`],
    };
  }
  const name = p.players?.[p.userColor]?.name;
  const lines = [`The best move is <b>${esc(moveLabel(p, p.bestSan))}</b>.${matesIn(p, p.bestSan)}`];
  if (p.bestWin != null && p.playedWin != null) lines.push(`${name ? `${esc(name)}'s` : 'The player\'s'} move left ${p.playedWin}% winning chances instead of ${p.bestWin}%.`);
  return {
    prompt: `${esc(name || 'A player')} missed something here. Find it.`,
    meta: `Shared by a player${p.from ? ` on ${esc(p.from)}` : ''}${p.timeClass ? ` · ${esc(p.timeClass)} game` : ''} · puzzle rating ${p.rating}`,
    lines,
  };
}

// Text for one of the five basic puzzles: the idea is the explanation.
function basicText(p) {
  return {
    prompt: 'Find the best move.',
    meta: 'For trying out the site: not from your games',
    lines: [`<b>${esc(p.name)}.</b> ${esc(p.idea)}`],
  };
}

// "White to move. You played Ba6 in this game, and there was something stronger."
function playedLine(p, focus) {
  const you = `${sideName(p.userColor)} to move. You played ${p.playedSan} in this game`;
  if (focus?.text) return `${you}. ${focus.text}`;
  return `${you}, and there was something stronger.`;
}
// The line under a finished puzzle: what the move does, and what yours let happen.
const IDEAS = { fork: 'a fork', promotion: 'a promotion' };
const HINTS = { ...IDEAS, 'quiet move': 'a quiet move', capture: 'a capture', check: 'a check' };
const ideaOf = (p, from = IDEAS) => Object.keys(from).filter((t) => (p.themes || []).includes(t)).map((t) => from[t])[0] || null;
const hintFor = (p) => (p.mate > 0 ? 'checkmate' : ideaOf(p, HINTS));
// Your chance of winning after the best move and after yours, as two bars. For a master game: the
// move played, then the next-best one. '' when one of them isn't known.
function chancesHtml(p) {
  const own = p.playedSan && !p.community && !isBasic(p) && p.category !== 'master';
  const rows = own ? [[p.bestSan, p.bestWin], [p.playedSan, p.playedWin]] : p.altSan ? [[p.playedSan, p.playedWin], [p.altSan, p.altWin]] : [];
  if (!rows.length || rows.some(([san, win]) => !san || win == null)) return '';
  return `<div class="wcs"><div role="list">${rows.map(([san, win], i) => `<div class="wc ${i ? 'played' : 'best'}" role="listitem"><span>${esc(san)}</span><div><i style="width:${win}%"></i></div><b>${win}%</b></div>`).join('')}</div>
      <p>${own ? 'Your' : `${esc(p.player || 'The player')}'s`} chance of winning after each move.</p></div>`;
}
function doneLine(p, { master, cls, alt }) {
  const out = [];
  if (p.sent) return [...out, sentDone(p)].filter(Boolean).join(' ');
  if (p.friend) return [...out, friendDone(p)].join(' ');
  if (p.level) return out.join(' ') || (cur.clean ? 'Found on the first try.' : 'Not on the first try.');
  if (cls === 'no') out.push('You will see this one again soon.');
  else if (!cur.clean) out.push('Not on the first try, so it comes back soon.');
  if (p.category === 'basic') return p.idea || out.join(' ');
  if (master || !p.playedSan) return out.join(' ') || lineFor(p);
  if (!chancesHtml(p)) out.push(`In the game you played ${p.playedSan}.`);
  return out.join(' ');
}
// The coach: why the best move is best, and what yours let happen. Stockfish is asked while you
// think, so the words are ready when the puzzle is over; nothing shows before that.
const coached = new Map(); // puzzle id -> { best, played }
async function askCoach(p) {
  if (coached.has(p.id)) return;
  // A basic puzzle brings its own words: only its tactic is worked out, for the arrows.
  if (isBasic(p)) {
    const show = tacticShow(p.fen, p.solution, p.mate);
    coached.set(p.id, { best: '', played: '', lines: { best: p.solution }, ...(show ? { show: { ...show, line: p.solution } } : {}) });
    return;
  }
  try {
    // Without the opening book (offline, say) the coach just doesn't name the opening.
    const book = await loadBook().catch(() => null);
    const text = await coachFor({ ...puzzleQuestion(p), book: bookBest(book, p.fen, p.solution[0]), intro: true }, await getEngine());
    coached.set(p.id, text);
    if (cur?.p.id === p.id && cur.done) { drawCoach(p); explorer.point(); }
  } catch (e) { console.warn(e); }
}
// Beside the board a sentence or two, with the moves as buttons. The rest is under Details.
function drawCoach(p) {
  const el = $('puzzle-card').querySelector('.coach'), more = $('p-about').querySelector('.coach-full');
  if (el) el.innerHTML = coachLine(p);
  if (more) more.innerHTML = coachMore(p);
}
function coachMore(p) {
  const c = coached.get(p.id);
  if (!c?.short || (c.short.best === c.best && c.short.played === c.played)) return '';
  return coachWords(c, p.fen, { full: true });
}
// What was wrong with the move you played, when the coach has nothing to say about it.
function yoursLine(p) {
  if (!isOwn(p) || p.community || p.category === 'brilliant' || !p.playedSan || p.bestWin == null || p.playedWin == null || p.bestWin - p.playedWin < 5) return '';
  return `Your ${p.playedSan} took your chance from ${p.bestWin}% to ${p.playedWin}%${p.refutationSan ? `, because of ${p.refutationSan}` : ''}.`;
}
function coachLine(p) {
  const c = coached.get(p.id);
  if (c) {
    const said = coachWords(c, p.fen);
    return !(c.short || c).played && yoursLine(p) ? `${said} ${esc(yoursLine(p))}` : said;
  }
  // Until Stockfish has answered: what was saved with the puzzle.
  const out = [];
  const idea = ideaOf(p);
  if (idea) out.push(`The idea is ${idea}.`);
  if (p.mate > 1) out.push(`${p.bestSan} forces mate in ${p.mate}.`);
  if (isOwn(p) && !p.community && p.refutationSan) out.push(`Your ${p.playedSan} let ${p.opponent || 'your opponent'} play ${p.refutationSan}.`);
  return esc(out.join(' '));
}
// Above a puzzle of your own: which game this was.
function factsHtml(p, master) {
  if (master && !p.community && p.category !== 'master') return '';
  const own = !master && p.playedSan;
  return own ? `<p><b>${esc(oppText(p))}</b>${esc([speedName(p.timeClass || store.game(p.gameId)?.timeClass), dayText(p.date)].filter(Boolean).join(', '))}</p>` : '';
}
const speedName = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');

// First what matters: a move of yours that is as good is said before the reason.
const altLine = (p, alt) => (alt ? `${p.bestSan} was the move we had, and yours is just as good.` : '');
const nextLabel = () => (retrying ? 'Back to today' : practicing?.friends && !friendsLeft().length ? 'Back to friends' : onToday() && today().finished ? nextWords(session().step) : 'Next puzzle');
function renderCard() {
  if (playout.active) return playout.render();
  const { p, done, msg, cls, alt } = cur;
  // Practicing one tactic from Strengths & weaknesses: say which tactic this puzzle is about.
  const focus = practicing?.ids.has(p.id) ? practicing.focus : null;
  const master = p.community ? communityText(p) : isBasic(p) ? basicText(p) : p.category === 'master' ? masterText(p) : null;
  const remaining = queue().length;
  const userMoves = Math.ceil(p.solution.length / 2);
  const gameLink = p.gameUrl ? `<a href="${esc(p.gameUrl)}" target="_blank" rel="noopener">Open on ${esc(siteOf(p) || 'its site')}</a>` : '';
  let explain = '';
  // Solved with another good move: the board shows that move, the text below the puzzle's own.
  const yours = alt ? [`Your move, <b>${esc(moveLabel(p, alt))}</b>, works too.`] : [];
  if (done && master) {
    const lines = [...yours, ...master.lines];
    if (p.solution.length > 1) lines.push(`${p.famous ? 'In the game' : 'Full line'}: ${esc(lineSan(p))}.`);
    explain = `<div class="explain"><p>${lines.join(' ')}</p></div>`;
  } else if (done) {
    const lines = [...yours, `In the game you played <b>${esc(moveLabel(p, p.playedSan))}</b>. The best move was <b>${esc(p.bestSan)}</b>.`];
    if ((p.category === 'blunder' || focus?.side === 'allowed') && p.refutationSan) lines.push(`It let your opponent play <b>${esc(p.refutationSan)}</b>.`);
    // Yours is the line on the board: the puzzle's own is only written here.
    if (alt && p.solution.length > 1) lines.push(`Full line: ${esc(lineSan(p))}.`);
    explain = `<div class="explain"><p>${lines.join(' ')}</p></div>`;
  }
  // Before it is solved: what happened in the game, without giving the answer away.
  const story = !done && !master && p.playedSan ? `<div class="story">
      <p class="bad"><b>In the game you played ${esc(moveLabel(p, p.playedSan))}</b><span>${focus?.side === 'allowed' ? esc(focus.text) + ' '
        : ''}There was something stronger.</span></p>
${focus?.side === 'missed' ? `      <p class="good"><b>${esc(focus.text)}</b><span>Find it on the board.</span></p>` : ''}
    </div>` : '';
  // One line under the headline: what happened in the game, then what your last move did.
  const line = done ? doneLine(p, { master, cls, alt }) : msg || (p.sent ? sentLine(p) : p.friend ? foundLine(p) : p.source === 'community' ? `From ${esc(p.players?.[p.userColor]?.name || 'another player')}'s game. Find the best move.` : cur.starter || ((master || !p.playedSan) && p.category !== 'basic') ? 'Find the best move.' : p.category === 'basic' ? lineFor(p) : playedLine(p, focus));
  $('puzzle-card').innerHTML = `<div class="card cat-${p.category}${done ? ` over ${cls}` : cur.why ? ' why' : ''}" data-id="${esc(p.id)}">
    <h2 class="say">${esc(sayFor(p, { done, cls, mate: cur.chess.isCheckmate() || (done && p.mate === 1), step: cur.step, moves: userMoves, tried: cur.tried, alt, beat: !master && !cur.starter && p.playedSan }))}</h2>
    ${done ? `${alt ? `<p>${esc(altLine(p, alt))}</p>` : ''}<p class="coach" aria-live="polite">${coachLine(p)}</p>${chancesHtml(p)}` : ''}
    <p class="status ${cls}" aria-live="polite">${esc(line)}</p>
    ${done && cur.change ? `<p class="gain">Puzzle rating <b>${ratingLabel(store.puzzleRating())}</b> <span>${diffLabel(cur.change.diff)}</span></p>` : ''}
    <div class="acts">
      ${done ? `${isGuest() ? '<a class="btn primary" href="#account/link">Add my games</a>' : `<button type="button" id="p-next" class="btn primary" aria-keyshortcuts="N" title="Shortcut: N">${nextLabel()}</button>`}${!master && store.game(p.gameId) ? `<a class="txt" href="#analysis/${encodeURIComponent(p.gameId)}${Number.isInteger(p.ply) ? `/${p.ply + 1}` : ''}">See the game</a>` : ''}`
             : cur.why ? '<button type="button" id="p-back" class="btn primary" aria-keyshortcuts="R" title="Shortcut: R">Try again</button>'
             : (cur.wrong ? '<button type="button" id="p-why" class="txt">Why not?</button>' : '') + '<button type="button" id="p-hint" class="txt" aria-keyshortcuts="H" title="Shortcut: H">Hint</button><button type="button" id="p-show" class="txt">Show me</button>' + (cur.starter || (!isGuest() && queue().length > 1) || (!cur.clean && !isGuest()) ? '<button type="button" id="p-skip" class="txt">Skip</button>' : '')}
    </div>
    ${cur.starter ? `<p class="starter">From Lichess, until your own games are here. <a href="${addGamesHref()}">Add my games</a></p>` : ''}
  </div>`;
  $('p-facts').innerHTML = factsHtml(p, master);
  setLine();
  // Once it is over: its moves, again, share, and everything else about it behind Details.
  $('p-more').hidden = !done;
  $('p-tools').innerHTML = done ? (canPlayOut(cur.chess) ? '<button type="button" id="p-out" class="txt">Play it out</button>' : '') + '<button type="button" id="p-retry" class="txt" aria-keyshortcuts="R" title="Shortcut: R">Again</button><button type="button" class="txt p-share">Share</button>' : '';
  // More: the moves first, then which game it was, and the small print behind one more line.
  const wasOpen = $('p-about').querySelector('.p-rest')?.open;
  $('p-about').innerHTML = `${done ? `<p class="coach-full">${coachMore(p)}</p>` : ''}${master || alt ? explain : ''}
    ${story}
    ${done ? '' : `<p class="prompt">${master ? master.prompt : 'Find the best move.'}${userMoves > 1 ? ` (${userMoves} moves)` : ''}${isBasic(p) ? '' : ` <span class="mv">Move ${p.moveNo}</span>`}</p>`}
    <div class="p-game">${done ? '<h3>The game</h3>' : ''}
      ${playersHtml(p, { done, esc, game: store.game(p.gameId), me: me() })}
      <p class="card-top"><span class="meta">${master ? master.meta : [gameLink ? '' : esc(siteOf(p)), fmtDate(p.date)].filter(Boolean).join(' · ')}</span>${gameLink ? ` ${gameLink}` : ''}</p>
    </div>
    ${done ? `<details class="p-rest"${wasOpen ? ' open' : ''}><summary>About this puzzle</summary><div>
      ${master || alt ? '' : explain}
      <p class="p-kind"><span class="meta">Type</span> <span class="chip ${p.category}">${chipLabel(p)}</span></p>
      ${p.themes?.length ? `<p class="tags"><span class="meta">Themes${alt ? ` of ${esc(p.bestSan)}` : ''}</span> ${p.themes.map((t) => `<span class="tag">${esc(t)}</span>`).join(', ')}</p>` : ''}
      ${p.attempts > 1 && !cur.change ? `<p class="count"><span class="meta">Played</span> ${p.attempts} times</p>` : ''}
      ${ratingLine()}
      ${siteLinks(p)}</div></details>`
      : `${p.daily || p.weekly || !CAT_TELLS.includes(p.category) ? `<p><span class="chip ${p.category}">${chipLabel(p)}</span></p>` : ''}
    <p class="count">${remaining} puzzle${remaining === 1 ? '' : 's'} in this list · ${p.attempts ? `played ${p.attempts} time${p.attempts === 1 ? '' : 's'}` : 'new'}</p>
    ${ratingLine()}`}`;
}

// Details stays open or closed from one puzzle to the next.
function showDetails(open) {
  $('p-more').classList.toggle('open', open);
  $('p-details').setAttribute('aria-expanded', String(open));
  $('p-details').textContent = open ? 'Less' : 'More';
}
$('p-details').addEventListener('click', () => showDetails(!$('p-more').classList.contains('open')));

// Under the puzzle: your puzzle rating, whether this try counts, and once it is over what it
// changed and how hard the puzzle was.
// A wrong move stays on the board for a moment, with the bar at what it was worth. Then the piece
// goes back, at once if you reach for the board again.
const TRY_MS = 2200;
let trying = null; // { timer, marks }
function settle(back = true) {
  if (!trying) return;
  clearTimeout(trying.timer);
  const { marks } = trying;
  trying = null;
  if (cur?.why) { cur.why = null; if (back && !cur.done) setMsg('Try again.', 'no'); }
  if (!back || !cur || cur.done) return;
  board.set({ chess: cur.chess, lastMove: cur.chess.history({ verbose: true }).at(-1)?.lan ?? cur.p.lastMove, marks, locked: false });
  trainWin(null);
}
for (const type of ['pointerdown', 'keydown']) $('board').parentElement.addEventListener(type, () => settle(), true);

// "Why not?": the wrong move again, then Stockfish's answer to it, with what that answer does. It
// stays on the board until you try again. Only for a player who asks: it says a little about the
// position, though never the move to find.
async function showWhy() {
  const { uci, fen, marks } = cur.wrong;
  const mine = trying = { marks, timer: 0 };
  cur.why = mine;
  const probe = new Chess(fen);
  const mv = probe.move(uciToMove(uci));
  board.set({ chess: probe, lastMove: mv.lan, marks: { [mv.to]: 'bad tried' }, locked: true, arrows: [] });
  setMsg('Stockfish is looking for the answer…', 'no');
  toTop();
  let line = null;
  try {
    const wait = new Promise((r) => setTimeout(r, 600)); // time to see your own move first
    if (!probe.isGameOver()) line = (await (await getEngine()).analyse(probe.fen(), { depth: 14 })).lines[0] || null;
    await wait;
  } catch (e) { console.warn(e); }
  if (trying !== mine) return;
  const p = punishment(fen, uci, line);
  if (p.reply) {
    probe.move(uciToMove(p.reply));
    board.set({ chess: probe, lastMove: p.reply, marks: {}, locked: true, arrows: p.arrows });
  }
  if (line) triedWin(100 - winPct(line));
  setMsg(p.text, 'no');
}

// win: what the move left you with, or null when Stockfish couldn't say.
function triedWin(win) {
  if (win == null || !cur || cur.done) return;
  cur.low = win;
  swingWin('train', puzzleWin(cur.p), win, { color: cur.p.userColor });
}

// Deeper in a line a wrong move is shown as wrong right away, and the bar follows once Stockfish
// knows what it was worth.
async function wrongWin(fen) {
  const mine = trying;
  try {
    const { lines } = await (await getEngine()).analyse(fen, { depth: 12 });
    if (!lines[0] || !mine || trying !== mine) return;
    triedWin(100 - winPct(lines[0]));
    clearTimeout(mine.timer);
    mine.timer = setTimeout(settle, TRY_MS);
  } catch (e) { console.warn(e); }
}

function ratingLine() {
  const { p, done, rated, change } = cur;
  const mine = store.puzzleRating();
  const now = mine ? ratingLabel(mine) : '1500?';
  let what;
  if (change) {
    const cls = change.diff > 0 ? 'up' : change.diff < 0 ? 'down' : '';
    what = `<b>${now}</b> <span class="pr-diff ${cls}">${diffLabel(change.diff)}</span>`;
  } else what = `<b>${now}</b>`;
  const rates = `This puzzle is rated ${p.level ? '' : 'about '}${cur.level}.`;
  const note = change ? rates
    : p.sent ? 'Not rated: a friend sent it.'
    : p.friend ? 'Not rated: a friend already found it.'
    : isBasic(p) ? 'Not rated: basic puzzles are only for practice.'
    : !p.community && !store.get(p.id) ? 'Not rated: only your puzzles and other players\' puzzles count.'
    : rated ? 'Your first try counts: solve it without a hint.'
    : done ? `Not rated: you had played it before. ${rates}`
    : 'Not rated: you have played it before.';
  return `<p class="pr-line"><a href="#ratings">Puzzle rating</a> ${what} <span class="meta">${note}</span></p>`;
}

// Keyboard on Train, as on Lichess: H shows a hint, N (or Enter) the next puzzle once this one is
// over, R tries it again. Never while typing in a field or with a modifier key held.
document.addEventListener('keydown', (e) => {
  if ($('view-train').hidden || !cur || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.target.closest?.('input, select, textarea, [contenteditable], .promo')) return;
  const key = e.key.toLowerCase();
  // Enter on a button, link or square already does that thing.
  if (key === 'enter' && e.target.closest?.('button, a, [data-sq]')) return;
  const ids = { h: ['p-hint'], n: ['p-next'], enter: ['p-next', 'p-back'], r: ['p-retry', 'p-back'] }[key] || [];
  const btn = ids.map((id) => document.getElementById(id)).find(Boolean);
  if (!btn) return;
  e.preventDefault();
  btn.click();
});

// The player's own name: linked Chess.com account, else linked Lichess, else whoever played the
// first games imported (never simply the last import, which may be another player's games).
const me = () => displayName(store.accounts(), store.games(), store.analysedAt);

// Puzzles saved before ratings and time controls were kept: once the puzzle is over, look the
// game up again on its site, save what it gives, and show it. Each puzzle is tried once a visit.
const detailsTried = new Set();
function fillDetails(p) {
  const game = store.game(p.gameId);
  if (detailsTried.has(p.id) || !needsDetails(p, game)) return;
  detailsTried.add(p.id);
  const linked = store.accounts()[siteOf(p) === 'Lichess' ? 'lichess' : 'chesscom']?.user;
  lookupGameDetails(p, { user: p.user || game?.user || linked || me() }).then((d) => {
    if (!d) return;
    if (store.get(p.id)) store.updatePuzzle(p.id, d);
    if (game) store.updateGame(p.gameId, d);
    if (cur?.p.id === p.id) { cur.p = { ...cur.p, ...d }; if (cur.done) renderCard(); }
  }).catch(() => {});
}
function siteLinks(p) {
  return `<p class="analyse">Analyze it on
    <a href="${esc(lichessAnalysisUrl(p.fen, p.userColor))}" target="_blank" rel="noopener">Lichess</a> ·
    <a href="${esc(chessComAnalysisUrl(p.fen, p.userColor))}" target="_blank" rel="noopener">Chess.com</a> ·
    <button type="button" class="link" id="p-pgn">Copy PGN</button></p>`;
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

function lineSan(p) {
  const c = new Chess(p.fen);
  return p.solution.map((u) => { try { return c.move(uciToMove(u)).san; } catch { return u; } }).join(' ');
}

// Your own puzzles go into the review schedule; other players' are only marked solved here.
// Your puzzle rating (js/rating.js): only the first try at one of your puzzles or another
// player's counts, or one at your level. A puzzle's rating is how hard it is: the one it came with,
// or an estimate, which also looks at who missed it.
const puzzleDifficulty = (p) => (p.community && Number.isFinite(+p.rating) ? +p.rating
  : difficulty({ ...p, myRating: p.myRating ?? store.game(p.gameId)?.myRating }));
const isRated = (p) => !isBasic(p) && !p.sent && !p.friend && (p.community || !!store.get(p.id)) && firstTry(p);
function ratePuzzleTry(solved) {
  if (!cur?.rated) return;
  const res = store.addRatedTry({ opp: cur.level, solved, day: localDay(Date.now()), ...(cur.p.level ? { measured: true } : { rd: ESTIMATE_RD }) });
  cur.rated = false;
  cur.change = res;
  noteGain(cur.p.id, res.diff);
}

function recordPuzzle(p, correct) {
  wasShown(p);
  notePractice(p);
  if (correct) countSolve();
  if (!p.community) return store.record(p.id, correct);
  store.practicedToday();
  try { localStorage.setItem(COMMUNITY_KEY, JSON.stringify(recordCommunity(communityProgress(), p.id, correct))); } catch {}
  const fresh = (p.level ? levelList() : p.friend ? friendMoves() : communityList()).find((x) => x.id === p.id);
  if (fresh) Object.assign(p, { attempts: fresh.attempts, solved: fresh.solved });
}

function setMsg(msg, cls = '') { cur.msg = msg; cur.cls = cls; renderCard(); }

function play(uci, marks = {}) {
  const mv = cur.chess.move(uciToMove(uci));
  board.set({ chess: cur.chess, lastMove: mv.lan, marks });
  return mv;
}

async function userMove(uci) {
  if (!cur || cur.done) return;
  const { p } = cur;
  const expected = p.solution[cur.step];
  if (sameMove(uci, expected)) return advance(expected);

  // A different move: maybe it mates, or (on the first move) is just as good.
  const probe = new Chess(cur.chess.fen());
  const mv = probe.move(uciToMove(uci));
  if (probe.isCheckmate()) return finish(true, `${mv.san} is checkmate. Solved!`, uci);
  let yours = null;
  board.set({ chess: probe, lastMove: mv.lan, marks: {}, locked: true });
  if (cur.step === 0) {
    setMsg('Checking your move…');
    try {
      const eng = await getEngine();
      const { lines } = await eng.analyse(probe.fen(), { depth: 12 });
      yours = lines[0] ? 100 - winPct(lines[0]) : 50;
      if (cur?.p !== p) return;
      const goodEnough = yours >= p.bestWin - 5 && (p.category !== 'missed_win' || yours >= DEFAULTS.missedWin.bestAtLeast);
      if (goodEnough) {
        cur.alt = mv.san;
        return finish(true, `${mv.san} works too. Solved!`, uci);
      }
    } catch (e) { console.warn(e); }
  }
  cur.clean = false;
  cur.tried = mv.san;
  const marks = { [uci.slice(0, 2)]: 'bad', [uci.slice(2, 4)]: 'bad' };
  board.set({ marks: { ...marks, [uci.slice(2, 4)]: 'bad tried' } });
  trying = { marks, timer: setTimeout(settle, TRY_MS) };
  cur.wrong = { uci: mv.lan, fen: cur.chess.fen(), marks };
  const best = puzzleWin(p);
  setMsg(yours != null && best - yours >= 5 ? 'Your chances dropped. Try again.' : 'There is something stronger. Try again.', 'no');
  if (cur.step === 0) triedWin(yours); else wrongWin(probe.fen());
}

function advance(uci) {
  cur.wrong = null;
  const mv = play(uci, { [uci.slice(2, 4)]: 'good' });
  cur.step++;
  if (cur.step >= cur.p.solution.length) return finish(true, `${mv.san} is right. Solved!`);
  setMsg(`${mv.san} is right. Keep going.`, 'ok');
  board.set({ locked: true });
  setTimeout(() => {
    play(cur.p.solution[cur.step]);
    cur.step++;
    board.set({ locked: false });
  }, 500);
}

function finish(correct, msg, altUci) {
  if (altUci) play(altUci, { [altUci.slice(2, 4)]: 'good' });
  cur.done = true;
  playSound('solved');
  $('board').parentElement.dataset.won = ''; // the ring around the board (css/app.css)
  // The right move brings the bar up from what the last wrong one left, or your move in the game.
  const win = puzzleWin(cur.p, { mate: cur.chess.isCheckmate() });
  const low = cur.low ?? cur.p.playedWin;
  if (win != null && low != null && low < win) swingWin('train', low, win, { color: cur.p.userColor });
  else trainWin(win);
  if (correct && cur.clean && today().res[cur.p.id] === 0) found.add(cur.p.id);
  markToday(cur.p.id, correct && cur.clean);
  ratePuzzleTry(correct && cur.clean);
  recordPuzzle(cur.p, correct && cur.clean);
  badges();
  if (cur.p.id === shown?.id && !$('view-practice').hidden) renderDaily();
  board.set({ locked: true });
  setMsg(cur.clean ? msg : `${msg} You'll see this one again soon.`, 'ok');
  fillDetails(cur.p);
  explore();
}

function showSolution() {
  settle();
  cur.clean = false;
  board.set({ locked: true });
  const run = () => {
    if (cur.step >= cur.p.solution.length) {
      cur.done = true;
      markToday(cur.p.id, false);
      ratePuzzleTry(false);
      trainWin(puzzleWin(cur.p, { mate: cur.chess.isCheckmate() }));
      recordPuzzle(cur.p, false);
      badges();
      setMsg("Here is the solution. You'll see this one again soon.", 'no');
      fillDetails(cur.p);
      return explore();
    }
    const u = cur.p.solution[cur.step++];
    play(u, { [u.slice(2, 4)]: 'good' });
    setTimeout(run, 650);
  };
  run();
}

for (const el of ['puzzle-card', 'p-tools']) $(el).addEventListener('click', (e) => {
  const id = e.target.id;
  const sw = e.target.closest('[data-src-switch]');
  if (sw) return setSource(sw.dataset.srcSwitch);
  if (!cur) return;
  if (e.target.closest('.cm')) return coachClick(e.target);
  settle();
  if (id === 'p-why') showWhy();
  else if (id === 'p-out') startPlayout();
  else if (e.target.closest('.p-share')) sharePuzzle(e.target);
  else if (id === 'po-stop') stopPlayout();
  else if (id === 'p-hint') {
    cur.clean = false;
    const idea = prefs().hint === 'idea' && !cur.hinted && cur.step === 0 ? hintFor(cur.p) : null;
    cur.hinted = true;
    if (idea) return setMsg(`Hint: look for ${idea}.`);
    const from = cur.p.solution[cur.step].slice(0, 2);
    board.set({ marks: { [from]: 'hint' } });
    setMsg('Hint: move the highlighted piece.');
  } else if (id === 'p-show') showSolution();
  else if (id === 'p-skip' || id === 'p-next') {
    // Skipping after a wrong move or a hint counts as a miss, so it can't dodge a rating loss.
    if (id === 'p-skip' && !cur.done && !cur.clean) { markToday(cur.p.id, false); ratePuzzleTry(false); recordPuzzle(cur.p, false); }
    nextPuzzle();
  }
  else if (id === 'p-retry') nextPuzzle(cur.p.id);
});
// A move in the coach's words: the board goes there.
function coachClick(el) {
  const to = cur?.done && coachTarget(el, coached.get(cur.p.id));
  if (!to) return;
  explorer.show(to.line, to.ply);
  bringUp($('board'));
}
$('p-about').addEventListener('click', (e) => {
  if (e.target.closest('.cm')) return coachClick(e.target);
  if (e.target.id !== 'p-pgn' || !cur) return;
  const btn = e.target;
  copyText(puzzleToPgn(cur.p, { me: me() })).then((ok) => { btn.textContent = ok ? 'PGN copied' : 'Copy failed'; });
});
$('f-cat').addEventListener('change', () => { picked = true; onDay = false; $('f-pick').open = false; pickName(); endPractice(); nextPuzzle(); });
$('f-src').addEventListener('click', (e) => {
  const b = e.target.closest('[data-src]');
  if (!b || b.dataset.src === source && !practicing && !onDay) return;
  $('f-pick').open = false;
  onDay = false;
  endPractice();
  setSource(b.dataset.src);
});
setSource(source, { go: false });
document.addEventListener('click', (e) => { if (!e.target.closest('#f-pick')) $('f-pick').open = false; });
$('f-set-clear').addEventListener('click', () => { endPractice(); cur = null; nextPuzzle(); });

/* ---------- Import ---------- */
let abort = null;
const site = () => document.querySelector('input[name=site]:checked').value;
function syncSite() { $('pgn-box').hidden = site() !== 'pgn'; $('i-user').placeholder = site() === 'pgn' ? 'Your name in the PGN (optional)' : 'Your username'; }
document.querySelectorAll('input[name=site]').forEach((r) => r.addEventListener('change', syncSite));

const last = store.lastImport();
if (last) {
  const r = document.querySelector(`input[name=site][value="${last.site}"]`);
  if (r) r.checked = true;
  $('i-user').value = last.user || '';
  // Older saves may hold a choice that no longer exists ("All my games", 1000): use the most.
  if (last.max) $('i-max').value = Math.min(+last.max || MAX_GAMES, MAX_GAMES);
  if (MODES[last.mode]) $('i-depth').value = last.mode;
}
syncSite();

// With an account linked, games come from it: no site or name to fill in, and with two linked,
// the same Chess.com / Lichess switch as on Analysis. Another player's games and PGNs are one
// click away.
let importOther = false;
const linkedNames = () => Object.fromEntries(linkedSites(importAccounts()).map((k) => [k, importAccounts()[k].user]));
const mySources = () => (importOther ? [] : importSources(importAccounts(), nameView(linkedNames(), importAccounts()) || 'all'));
function renderImport() {
  const names = linkedNames();
  const linked = Object.keys(names);
  const mine = linked.length > 0 && !importOther;
  $('i-mine').hidden = !mine;
  // With sign-in, only your own games come in: no typed name and no PGN, which can't show whose game it is.
  const gate = ownGamesOnly() && !linked.length;
  $('i-gate').hidden = !gate;
  $('i-form').hidden = gate;
  if (gate) $('i-gate').innerHTML = `<h2>Only your own games</h2><p>${cloud.user ? 'Connect' : 'Create an account and connect'} Chess.com or Lichess, and your games come straight from there. Everything else on the site stays open without it.</p>
    <div class="row"><a class="btn primary" href="#account/link">${cloud.user ? 'Connect an account' : 'Create account'}</a>${cloud.user ? '' : '<a class="btn" href="#account/sign-in">Sign in</a>'}</div>`;
  $('i-other').hidden = mine || ownGamesOnly();
  $('i-link').hidden = linked.length > 0;
  $('i-switch').hidden = !linked.length || ownGamesOnly();
  $('i-switch').textContent = mine ? 'Import another player\'s games or a PGN' : 'Back to my own games';
  // Another player's name goes here, so your own is not waiting in the field.
  if (linked.some((k) => names[k].toLowerCase() === $('i-user').value.trim().toLowerCase())) $('i-user').value = '';
  const from = mine ? mySources() : [];
  $('i-max-label').textContent = from.length > 1 ? 'Games from each' : 'Games';
  if (!mine) return;
  const choices = nameChoices(names, importAccounts()), view = nameView(names, importAccounts());
  const focus = $('i-mine').contains(document.activeElement) ? document.activeElement.dataset.site : null;
  const missing = Object.keys(SITES).find((k) => !names[k]);
  $('i-mine').innerHTML = `${choices.length > 1 ? `<div class="seg site-seg" role="group" aria-label="Which account">${SITE_VIEWS.filter(([k]) => choices.includes(k)).map(([k, label]) => `<button type="button" data-site="${k}" aria-pressed="${k === view}">${label}</button>`).join('')}</div>` : ''}
    <ul class="i-from">${from.map((x) => `<li><b>${esc(x.user)}</b> <span>${SITES[x.site].name}</span></li>`).join('')}</ul>
    <p class="meta">${missing ? `<a href="#account/link">${ownGamesOnly() ? 'Connect' : 'Link'} ${SITES[missing].name} too</a>` : '<a href="#settings/games">Change linked accounts</a>'}</p>`;
  if (focus) $('i-mine').querySelector(`[data-site="${focus}"]`)?.focus();
}
$('i-mine').addEventListener('click', (e) => {
  const b = e.target.closest('[data-site]');
  if (b) { setSiteView(b.dataset.site); renderImport(); }
});
$('i-switch').addEventListener('click', () => { importOther = !importOther; renderImport(); });

$('i-cancel').addEventListener('click', () => abort?.abort());
$('import-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const linked = mySources();
  if (ownGamesOnly() && !linked.length) { renderImport(); return; }
  const user = linked[0]?.user || $('i-user').value.trim();
  const s = linked[0]?.site || site();
  const sources = linked.length ? linked : [{ site: s, user }];
  if (s !== 'pgn' && !user) { $('i-user').focus(); return; }
  const maxVal = $('i-max').value;
  const max = Math.min(+maxVal || MAX_GAMES, MAX_GAMES);
  const timeClass = $('i-tc').value;
  const mode = $('i-depth').value;
  const limit = modeOf(mode).minutes * 60000;
  const skip = $('i-skip').checked;
  stopSync(); // a background check of linked accounts gives way to the import
  undoText = null; // undoing a clear would drop the games about to come in
  $('b-undo').hidden = true;
  store.setLastImport({ site: s, user, max: maxVal, mode });

  abort = new AbortController();
  const signal = abort.signal;
  $('i-go').disabled = true;
  $('i-cancel').hidden = false;
  const st = $('import-status');
  st.innerHTML = '<p id="st-mood" aria-hidden="true"></p><p id="st-head"></p><div class="bar"><i id="st-bar" style="width:0%"></i></div><p class="meta" id="st-sub"></p><div class="log" id="st-err"></div><details id="st-games" hidden><summary>See each game</summary><div class="log" id="st-log"></div></details>';
  // While it runs only the changing line, the bar and the time show. What was found, game by
  // game, comes at the end. Screen readers still get the count.
  st.classList.add('running');
  const head = (t) => ($('st-head').textContent = t);
  const sub = (t) => ($('st-sub').textContent = t);
  const bar = (f) => ($('st-bar').style.width = `${Math.round(f * 100)}%`);
  const log = (t, cls = '') => {
    const d = document.createElement('div');
    d.textContent = t;
    if (cls) d.className = cls;
    const box = $(cls === 'err' ? 'st-err' : 'st-log');
    box.prepend(d);
    while (box.childElementCount > 200) box.lastElementChild.remove(); // keep the page light on big imports
  };

  const stopThinking = startThinking($('st-mood'));
  const started = Date.now();
  const saves = store.holdSaves();
  const flusher = setInterval(saves.flush, 5000);
  const queue = new GameQueue();
  let found = 0, analysed = 0, skipped = 0, downloaded = 0, downloading = s !== 'pgn', hint = null;
  const accept = (batch) => {
    downloaded += batch.length;
    const fresh = skip ? batch.filter((g) => !store.hasGame(g.id)) : batch;
    // Games skipped as already analyzed still pick up ratings saved before ratings were kept.
    if (skip) for (const g of batch) if (!fresh.includes(g)) store.updateGame(g.id, gameRatings(g));
    skipped += batch.length - fresh.length;
    queue.push(fresh);
  };
  const totalGuess = () => {
    if (!downloading) return queue.added;
    // While downloading, guess the rest from the player's game count (minus skipped ones).
    const expected = Math.min(max, hint ?? 0) - skipped;
    return Math.max(queue.added, expected);
  };
  let pace = null;
  let analysisStart = started;
  const progress = () => {
    const total = totalGuess();
    const left = Math.max(0, total - analysed);
    bar(total ? analysed / total : 0);
    head(downloading
      ? `Downloading and analyzing… ${analysed} of ${downloaded - skipped}${hint ? ` (about ${Math.max(0, Math.min(max, hint) - skipped)})` : ''} games done`
      : `Analyzing game ${Math.min(analysed + 1, total)} of ${total}…`);
    const eta = timeLeft({ analysed, left, spent: Date.now() - analysisStart, elapsed: Date.now() - started, limit });
    sub(`${clock(Date.now() - started)} so far (limit ${clock(limit)})${eta != null ? ` · about ${clock(eta)} left` : ''}`);
  };
  const ticker = setInterval(progress, 1000);

  try {
    head(s === 'pgn' ? 'Reading your games…' : `Downloading games from ${sources.map((x) => SITES[x.site].name).join(' and ')}…`);
    const n = engineCount(navigator.hardwareConcurrency, navigator.deviceMemory);
    const engines = getEngines(n);
    let download;
    if (s === 'pgn') {
      accept(pgnGames($('i-pgn').value, user).slice(0, max));
      download = Promise.resolve();
    } else {
      if (sources.length === 1 && s === 'lichess' && max > 100) lichessGameCount(user, timeClass, { signal }).then((c) => { hint = c; });
      // Chess.com games don't carry titles: look opponents up in its titled-player lists (at most 4s).
      const titled = sources.some((x) => x.site === 'chesscom') ? await Promise.race([refreshTitled().catch(() => new Map()), new Promise((r) => setTimeout(() => r(new Map()), 4000))]) : undefined;
      // With two accounts, one that can't be reached is named in the log and the other goes on.
      let failed = 0;
      download = Promise.all(sources.map(async (x) => {
        try {
          await (x.site === 'chesscom' ? chessComGames : lichessGames)(x.user, { max, timeClass, signal, onGames: accept, titled });
        } catch (err) {
          if (err.name === 'AbortError' || ++failed === sources.length) throw err;
          log(`${SITES[x.site].name}: ${err.message}`, 'err');
        }
      }));
    }
    download = download.then(
      () => { downloading = false; queue.close(); },
      (err) => { downloading = false; queue.close(); throw err; },
    );
    download.catch(() => {});

    const pool = await engines;
    // Stop early if the download fails before any game arrives (e.g. unknown username).
    await Promise.race([download, new Promise((r) => { const t = setInterval(() => { if (queue.added || !downloading) { clearInterval(t); r(); } }, 100); })]);
    if (!downloading && !queue.added) {
      await download;
      throw new Error(skipped ? 'NOTHING_NEW' : 'No standard chess games were found for that search.');
    }
    analysisStart = Date.now();
    pace = new Pace({ deadlineMs: limit - (Date.now() - started), workers: pool.length, maxLevel: modeOf(mode).maxLevel });
    progress();

    await analyzeMany({
      engines: pool,
      queue,
      pace,
      signal,
      total: totalGuess,
      analyze: (g, engine, level) => analyzeGameFull(g, engine, { cfg: cfgFor(level), signal }),
      onResult: (g, { puzzles, summary }) => {
        analysed++;
        store.addGame(g.id, puzzles, gameRecord(g, summary));
        const shown = playable(puzzles);
        found += shown.length;
        const kinds = Object.keys(CAT).map((k) => [k, shown.filter((p) => p.category === k).length]).filter(([, n]) => n);
        log(`${fmtDate(g.date)} vs ${oppText(g)}: ${kinds.length ? kinds.map(([k, n]) => `${n} ${CAT[k].toLowerCase()}${n > 1 ? 's' : ''}`).join(', ') : 'no puzzles'}`);
        progress();
      },
      onError: (g, err) => {
        analysed++;
        log(`Couldn't read the game vs ${g.opponent || 'opponent'}: ${err.message}`, 'err');
      },
    });
    await download;
    bar(1);
    head(`Done. ${found} new puzzle${found === 1 ? '' : 's'} from ${analysed} game${analysed === 1 ? '' : 's'} in ${clock(Date.now() - started)}.`);
    sub(skipped ? `Skipped ${skipped} game${skipped === 1 ? '' : 's'} analyzed before.` : '');
    const next = document.createElement('div');
    next.className = 'row';
    next.innerHTML = `${found ? '<a class="btn primary" href="#train">Start training</a>' : ''}
      <a class="btn${found ? '' : ' primary'}" href="#openings">See your openings</a>`;
    st.append(next);
    if (found) cur = null;
    shareNew();
  } catch (err) {
    if (err.name === 'AbortError') head(`Stopped. ${found} new puzzle${found === 1 ? '' : 's'} kept from ${analysed} game${analysed === 1 ? '' : 's'}.`);
    else if (err.message === 'NOTHING_NEW') { head('Those games were already analyzed. Uncheck "Skip games already analyzed" to redo them.'); bar(1); }
    else {
      const msg = err instanceof TypeError && /fetch/i.test(err.message)
        ? 'Could not reach the site. Check your connection, and open this app from its web address rather than as a file.'
        : err.message;
      head('');
      log(msg, 'err');
    }
  } finally {
    stopThinking();
    st.classList.remove('running');
    $('st-games').hidden = !$('st-log').childElementCount;
    clearInterval(ticker);
    clearInterval(flusher);
    saves.release();
    if (store.saveError) log('Your browser ran out of room to save everything. Delete some puzzles, or copy a backup in Settings and start over.', 'err');
    $('i-go').disabled = false;
    $('i-cancel').hidden = true;
    abort = null;
  }
});

/* ---------- Library ---------- */
const lib = { cat: 'all', page: 0 };
const PLURAL = { missed_win: 'Missed wins', blunder: 'Blunders', positional: 'Positional', master: 'Master games' };

function renderLibrary() {
  badges();
  const all = playable(store.all());
  const now = Date.now();
  const counts = kindCounts(all, now);
  const ls = libraryStats(all, now);
  const statCard = (key, num, label) => `<div class="stat ${key}"><span>${label}</span><b>${num}</b></div>`;
  $('l-stats').innerHTML = statCard('total', ls.total, 'Puzzles') + statCard('fresh', ls.fresh, 'New')
    + statCard('learned', ls.learned, 'Learned') + statCard('solved', ls.solved, 'Solved');
  $('lib-summary').innerHTML = ['all', ...KINDS, 'solved'].map((k) => `<button type="button" role="tab" class="tab ${k}${lib.cat === k ? ' on' : ''}"
      aria-selected="${lib.cat === k}" data-cat="${k}">${k === 'all' ? 'To solve' : k === 'solved' ? 'Solved' : PLURAL[k]} <b>${counts[k].n}</b></button>`).join('');
  renderExport();
  markEmpty('library', !all.length);
  if (!all.length) {
    $('lib-list').innerHTML = emptyHtml('library', { linked: hasAccount(), basics: true, waiting: waitingPuzzle() });
    $('lib-pager').hidden = true;
    return;
  }
  const shown = sortPuzzles(filterPuzzles(all, { cat: lib.cat, q: $('l-q').value, now }));
  const pg = pageOf(shown, lib.page);
  lib.page = pg.page;
  $('lib-pager').hidden = pg.pages < 2;
  $('l-range').textContent = `${pg.from}–${pg.to} of ${pg.total}`;
  $('l-prev').disabled = pg.page === 0;
  $('l-next').disabled = pg.page >= pg.pages - 1;
  if (!shown.length) {
    $('lib-list').innerHTML = `<p class="empty">${$('l-q').value.trim() ? 'No puzzles match. Try another tab or clear the search.'
      : lib.cat === 'solved' ? 'Puzzles you solve move here, so Puzzles only gives you ones you haven\'t solved yet.'
      : 'Nothing left to solve here. Your solved puzzles are on the Solved tab.'}</p>`;
    return;
  }
  const who = (p) => (p.category === 'master' ? `${esc(p.white)} vs ${esc(p.black)}` : isBasic(p) ? esc(titleFor(p)) : versus(p, esc));
  const when = (p) => (p.category === 'master' ? esc([p.event, p.year || fmtDate(p.date)].filter(Boolean).join(' ')) : [fmtDate(p.date), esc(siteOf(p))].filter(Boolean).join(' · '));
  // Never the answer: what you played and what it cost, or whose move to find.
  const move = (p) => (p.category === 'master'
    ? `<span class="mvline">Find ${esc(p.player || 'the')}'s move</span> <span class="meta">${p.famous ? 'a famous one' : 'the only good one'}</span>`
    : isBasic(p) ? `<span class="mvline">Find the best move</span>`
    : `<span class="mvline">You played <b class="played">${esc(moveLabel(p, p.playedSan))}</b></span> <span class="meta swing-n">${p.bestWin}→${p.playedWin}%</span>`);
  // A grid of board cards: the position, what it is, the move, and how you've done on it.
  $('lib-list').innerHTML = `<ul class="pgrid">${
    pg.items.map((p) => `<li class="pcard k-${p.category}">
      <div class="pc-wrap"><button type="button" class="pc-board" data-go="${esc(p.id)}" aria-label="Practice this puzzle">${miniBoardHtml(p.fen, p.userColor, p.lastMove)}<span class="pc-play" aria-hidden="true">Practice</span></button>
        <button type="button" class="pc-del" data-del="${esc(p.id)}" aria-label="Delete puzzle" title="Delete">✕</button></div>
      <div class="pc-top"><span class="chip ${p.category}">${chipLabel(p).replace('Critical positional move', 'Positional')}</span><span class="when${p.attempts ? '' : ' new'}">${playLabel(p)}</span></div>
      <b class="pz-game" title="${when(p)}">${who(p)}</b>
      <div class="pc-foot"><span class="pc-move">${move(p)}</span><span class="mastery" role="img" title="Learned ${p.box || 0} of 5" aria-label="Learned ${p.box || 0} of 5">${[1, 2, 3, 4, 5].map((i) => `<i${i <= (p.box || 0) ? ' class="on"' : ''}></i>`).join('')}</span></div>
    </li>`).join('')}</ul>`;
}
$('lib-summary').addEventListener('click', (e) => {
  const t = e.target.closest('[data-cat]');
  if (!t) return;
  lib.cat = t.dataset.cat; lib.page = 0; renderLibrary();
});
$('l-q').addEventListener('input', () => { lib.page = 0; renderLibrary(); });
$('l-prev').addEventListener('click', () => { lib.page--; renderLibrary(); $('view-library').scrollIntoView({ block: 'start' }); });
$('l-next').addEventListener('click', () => { lib.page++; renderLibrary(); $('view-library').scrollIntoView({ block: 'start' }); });

/* ---------- Export to Lichess / Chess.com ---------- */
function exportParts() {
  return chunks(selectPuzzles(playable(store.all()), $('x-which').value), LICHESS_STUDY_MAX);
}
function renderExport() {
  const parts = exportParts();
  const n = parts.reduce((a, c) => a + c.length, 0);
  const keep = +$('x-part').value || 0;
  $('x-part').innerHTML = parts.map((c, i) => {
    const from = i * LICHESS_STUDY_MAX + 1;
    return `<option value="${i}">Part ${i + 1} (puzzles ${from} to ${from + c.length - 1})</option>`;
  }).join('');
  $('x-part').value = String(Math.min(keep, Math.max(parts.length - 1, 0)));
  $('x-part-box').hidden = parts.length < 2;
  $('x-download').disabled = $('x-copy').disabled = !n;
  $('x-msg').textContent = n
    ? `${n} puzzle${n === 1 ? '' : 's'}${parts.length > 1 ? `, in ${parts.length} parts of up to ${LICHESS_STUDY_MAX} (one Lichess study each)` : ''}.`
    : 'No puzzles of this kind yet.';
}
function exportChoice() {
  const parts = exportParts();
  const part = Math.min(+$('x-part').value || 0, Math.max(parts.length - 1, 0));
  return { list: parts[part] || [], part, parts: parts.length };
}
$('x-which').addEventListener('change', () => { $('x-part').value = '0'; renderExport(); });
$('x-part').addEventListener('change', renderExport);
$('x-download').addEventListener('click', () => {
  const { list, part, parts } = exportChoice();
  if (!list.length) return;
  const blob = new Blob([puzzlesToPgn(list, { me: me() })], { type: 'application/x-chess-pgn' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = exportFileName($('x-which').value, part, parts);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $('x-msg').textContent = `Saved ${a.download} with ${list.length} puzzle${list.length === 1 ? '' : 's'}.`;
});
$('x-copy').addEventListener('click', async () => {
  const { list } = exportChoice();
  if (!list.length) return;
  const ok = await copyText(puzzlesToPgn(list, { me: me() }));
  $('x-msg').textContent = ok ? `Copied ${list.length} puzzle${list.length === 1 ? '' : 's'} as PGN. Paste it into a Lichess study chapter or Chess.com analysis.`
    : 'Your browser blocked copying. Use Download PGN instead.';
});

$('lib-list').addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]')?.dataset.go;
  const del = e.target.closest('[data-del]')?.dataset.del;
  if (go) { location.hash = '#train'; nextPuzzle(go); }
  if (del) { store.remove(del); renderLibrary(); }
});

$('b-copy').addEventListener('click', async () => {
  $('b-text').value = store.exportJson();
  try { await navigator.clipboard.writeText($('b-text').value); $('b-msg').textContent = 'Backup copied.'; }
  catch { $('b-box').open = true; $('b-text').select(); $('b-msg').textContent = 'Your browser blocked copying. The backup is in the box above: copy it from there.'; }
});
$('b-restore').addEventListener('click', () => {
  try { store.importJson($('b-text').value); $('b-msg').textContent = 'Puzzles restored.'; renderLibrary(); cur = null; }
  catch (err) { $('b-msg').textContent = err.message || 'That backup could not be read.'; }
});
// Start over: clear every puzzle and game, and put the five basic puzzles in. Two clicks to do
// it, and Undo puts everything back until the page is closed.
function addBasics() {
  for (const p of basicPuzzles()) store.addPuzzle(p);
}
let clearArmed = false;
let undoText = null;
const clearLabel = (armed) => { clearArmed = armed; $('b-clear').textContent = armed ? 'Click again to clear everything' : 'Clear all puzzles'; };
function puzzlesReplaced(msg) {
  endPractice();
  setSource('mine', { go: false });
  cur = null;
  $('s-msg').textContent = msg;
  $('b-undo').hidden = !undoText;
  renderLibrary();
}
$('b-clear').addEventListener('click', () => {
  if (abort) { $('s-msg').textContent = 'An import is running. Wait for it to finish or stop it first.'; return; }
  if (!clearArmed) { clearLabel(true); return; }
  clearLabel(false);
  stopSync(); // a background check would add puzzles from the games it is looking at
  undoText = store.exportJson();
  store.clearAll();
  addBasics();
  // Importing the same games again may share their puzzles again.
  lately = [];
  try { [SHARED_IDS, NAMED_IDS, SHOWN_KEY].forEach((k) => localStorage.removeItem(k)); } catch {}
  puzzlesReplaced('Cleared. Five basic puzzles are ready to try.');
});
$('b-undo').addEventListener('click', () => {
  if (!undoText) return;
  if (abort) { $('s-msg').textContent = 'An import is running. Wait for it to finish or stop it first.'; return; }
  store.importJson(undoText);
  // Take the five back out (also from the account), unless they were there before.
  for (const { id } of basicPuzzles()) if (!store.get(id)) store.remove(id);
  undoText = null;
  puzzlesReplaced('Your puzzles are back.');
});
// "Try five basic puzzles", on the pages that have nothing to show yet.
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-basics]')) return;
  addBasics();
  cur = null;
  setSource('mine', { go: false });
  if (location.hash === '#train') nextPuzzle();
  else location.hash = '#train';
});

// One page that fails to start must not blank the whole site (it once did, when a browser
// mixed a cached old file with a new page): log it and start the rest.
const safely = (name, start) => { try { start(); } catch (err) { console.error(`Could not start ${name}:`, err); } };
safely('Sound', () => initSound());
safely('Clock strip', () => followTop());
safely('Top bar', () => initTopBar(() => PAGE_NAMES[document.documentElement.dataset.page]));
// After a touch, focus that a page moves by itself shows no frame (css/app.css). A key brings the frame back.
safely('Touch', () => {
  const root = document.documentElement;
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') root.dataset.touch = ''; else delete root.dataset.touch; }, { capture: true, passive: true });
  addEventListener('keydown', () => { delete root.dataset.touch; }, true);
});
safely('Feedback', () => initFeedback({
  context: () => ({ name: me(), page: cameFrom, position: cameFrom.startsWith('#train') ? cur?.p.fen : null }),
  token: async () => (cloud.user ? cloud.token() : null),
}));
safely('Account', () => initAccount({
  isBusy: () => !!abort,
  onReady: loadFriends, // signed in and synced: what friends have been up to, for Today
  // Old games just learned who played them: the open Your play page counts again.
  onNames: () => { if ([...COUNTS, 'lines'].some((v) => !$(`view-${v}`).hidden)) route(); },
  // New puzzles from a background check: update the counts, and fill an empty Train page.
  // After a sync or sign-out the puzzle on the board may be gone: pick again unless one is in play.
  onPuzzles: ({ reset = false, synced = false, rating = false } = {}) => {
    if (reset || (cur && !getPuzzle(cur.p.id))) cur = null;
    dropStarter();
    if (!$('view-library').hidden && (reset || synced)) renderLibrary();
    // Another device moved your puzzle rating: the pages that show it say the new one.
    if (rating && !$('view-home').hidden) renderHome();
    if (rating && !$('view-profile').hidden) renderPlay();
    if (rating && !$('view-ratings').hidden) renderRatings();
    badges();
    if (!reset) shareNew();
    if (!cur && !$('view-train').hidden) nextPuzzle();
  },
}));
store.fixOldClear();
// Another tab changed the puzzles (cleared them, say): draw the open page again from what it saved.
store.onOtherTab(() => {
  if (cur && !getPuzzle(cur.p.id)) cur = null;
  dropStarter();
  if (['home', 'done', 'practice', 'puzzles', 'finish', 'lines', 'openings', 'threats', 'library', ...YOU_VIEWS].some((v) => !$(`view-${v}`).hidden)) return route();
  badges();
  if (!cur && !$('view-train').hidden) nextPuzzle();
});
safely('Masters', initMasters);
safely('Endgames', () => initEndgames({ session: daySteps }));
safely('Unfinished wins', initFinish);
safely('Opening practice', initLines);
safely('Master game', initGame);
safely('Spot the threat', () => initThreats({ session: daySteps }));
safely('Survival', () => initSurvival({ loadLevel }));
// Puzzles found or solved on the Analysis page: refresh the badges and the Train queue.
safely('Analysis', () => initReview({ onChange: () => { badges(); if (cur && isSolved(store.get(cur.p.id) || {})) cur = null; } }));
safely('Openings', wireOpenings);
safely('Scorecard', wireScorecard);
safely('Your play', wireYou);
safely('Practice', () => wirePractice(practiceSet));
safely('Settings', wireSettings);
safely('Your clock', wireClock);
safely('Friends', () => initFriends({ progress: communityProgress, onSolve: solveFriends, onNews: badges }));
safely('Which games count', wireWhich);
safely('Home screen', () => initInstall(() => ({ signedIn: !!cloud.user })));
safely('Updates', () => initFresh({ page: () => document.documentElement.dataset.page, isBusy: () => !!abort || isChecking() }));
catchReturn();
route();
// Today is drawn by script: show it once it is filled in, so nothing jumps on a slow phone.
document.documentElement.classList.add('ready');
// Signed in: bring in changes from other devices. Linked accounts: turn games played since
// the last visit into puzzles. Then what friends have been up to, for Today.
startAccount();
safely('Community numbers', () => initCommunity($('t-community'), { token: async () => (cloud.user ? cloud.token() : null) }));
// Titles for Chess.com players (opponents, and the player whose games they are, which older
// imports didn't save): refresh the lists
// (once a week) and draw the current view again with the badges.
if (store.all().some((p) => p.site === 'Chess.com')) refreshTitled().then(() => {
  if (!$('view-library').hidden) renderLibrary();
  if (!$('view-openings').hidden) renderOpenings();
  if (!$('view-train').hidden && cur) renderCard();
}).catch(() => {});
