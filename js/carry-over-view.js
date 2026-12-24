// Draws "Does practice carry over?" on the Tactics scorecard (js/carry-over.js), and keeps the
// log behind it: notePractice(puzzle) is called each time a puzzle is finished, wherever it is played.
import * as store from './store.js';
import { carryOver, carryText, othersText, trains, logFrom, CARRY, LABEL } from './carry-over.js';
import { inView } from './weaknesses.js';
import { dayKey } from './lounge.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const currentLog = () => store.practiceLog() || logFrom(store.all());

// Call it before the try is saved with the puzzle, or the first log would count that try twice.
export function notePractice(p) {
  const keys = trains(p);
  if (keys.length) store.addPractice(keys, currentLog());
}

// A small share has its number beside the white part: on a phone it doesn't fit inside.
function bar(label, s) {
  const v = Math.round(100 * s.rate), out = v < 40;
  return `<div class="split-bar"><span>${label} <small>${s.found} of ${s.n}</small></span><div role="img" aria-label="${label}: found ${s.found} of ${s.n}"><i style="width:${v}%"></i><b style="${out ? `left:${v}%` : `right:${100 - v}%`}"${out ? ' class="out"' : ''}>${v}%</b></div></div>`;
}

function compare(games, puzzles, filters) {
  const { gs, ps } = inView(games, puzzles, filters);
  return carryOver({ log: currentLog(), games: gs, puzzles: ps });
}

// One line for Strengths and weaknesses: the clearest change, or nothing when there is none.
export function carryLine(games, puzzles, filters) {
  const x = compare(games, puzzles, filters).compared.find((r) => r.state !== 'unclear');
  return x ? `<p class="co-line">Since you practiced <b>${esc(x.name)}</b>, you found ${x.since.found} of ${x.since.n}. Before, ${x.before.found} of ${x.before.n}.</p>` : '';
}

export function carryHtml(games, puzzles, filters) {
  const { compared, waiting } = compare(games, puzzles, filters);
  const row = (x) => `<article class="co-row" data-co="${x.key}"><h3>${esc(x.name)} <span class="trend ${x.state === 'unclear' ? 'same' : x.state}">${LABEL[x.state]}</span></h3>
      <div class="bars">${bar('Before', x.before)}${bar('Since', x.since)}</div>
      <p>${esc(carryText(x))}${x.others ? ` ${esc(othersText(x))}` : ''}</p></article>`;
  const intro = compared.length ? 'How often you found the tactics you practiced, in your games before and since.'
    : waiting.length ? 'Too early to tell. Each tactic you practice is compared here with your games from before, once enough new ones are in.'
      : 'Practice a tactic, and this shows whether you find it more often in the games you play afterward.';
  return `<section class="wpanel co" aria-labelledby="co-title">
      <h2 id="co-title">Does practice carry over?</h2>
      <p class="co-intro">${intro}</p>
      ${compared.length ? `<div class="co-rows">${compared.map(row).join('')}</div>` : ''}
      ${waiting.length ? `${compared.length ? '<h3>Too early to tell</h3>' : ''}<dl class="co-wait">${waiting.map((x) => `<div data-co="${x.key}"><dt>${esc(x.name)}</dt><dd>${esc(carryText(x))}</dd></div>`).join('')}</dl>` : ''}
      ${compared.length || waiting.length ? `<details class="how-calc"><summary>How this is compared</summary>
        <p class="meta">A chance is a moment in a game where the tactic was there: you played it, or you missed it. "Before" is the ${CARRY.before} days before you first practiced it. "Since" starts the day after you had practiced it ${CARRY.practice} times. Every puzzle whose answer has the tactic counts as practice. Practice from before the site kept count is worked out from your saved puzzles.</p>
        <p class="meta">It takes ${CARRY.chances} chances on each side to compare, and a change counts when luck alone would make one that big less than one time in ten. Even then it can't prove that the practice did it. Your opponents, the time control and everything else you learn play a part too.</p></details>` : ''}
    </section>`;
}
