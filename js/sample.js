// What a finished report looks like, for pages that have no games of yours yet: a real game, and
// example numbers that say they are examples. Pure, so it can be tested in Node.
import { graphHtml } from './game-graph.js';
import { miniBoardHtml } from './lounge.js';
import { rowsHtml } from './rows.js';
import { AREAS } from './skills.js';

// Paul Morphy against the Duke of Brunswick and Count Isouard, Paris 1858. White's winning chances
// after every move, from Stockfish 18 at depth 14, starting with the position before the first one.
export const SAMPLE_GAME = {
  who: 'Paul Morphy vs the Duke of Brunswick', when: 'As White, Paris, 1858',
  values: [52, 52, 52, 52, 56, 55, 58, 59, 64, 64, 62, 62, 71, 72, 77, 68, 68, 70, 80, 80, 86, 87, 91, 92, 94, 93, 93, 93, 98, 72, 100, 100, 100, 100],
  turn: 29, // 15... Nxd7, the move that let White mate
  fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16', last: 'f6d7',
};

export function sampleGameHtml() {
  const g = SAMPLE_GAME;
  return `<figure class="sample" aria-labelledby="sample-h"><figcaption id="sample-h"><b>What you get for each game</b> An example: ${g.who}</figcaption>
    <div class="sample-game win"><span class="gl-res">Won</span><p><b>${g.who}</b> ${g.when}</p></div>
    ${graphHtml({ values: g.values, turn: g.turn, color: 'w', label: 'White\'s winning chances through the example game' })}
    <div class="sample-two"><div class="sample-board" aria-hidden="true">${miniBoardHtml(g.fen, 'w', g.last)}</div>
      <div><p><b>The move that decided it</b>15… Nxd7 allowed mate in two.</p><p><b>The puzzle it becomes</b>White to move. Can you find the mate?</p><p><a href="#game/m/opera">Play through the game</a></p></div></div>
  </figure>`;
}

// Eight areas, lowest first, the way the page puts them.
const SCORES = { converting: 34, time: 41, opening: 46, safety: 49, endgame: 52, defense: 55, positional: 58, tactics: 67 };
const short = (name) => name.replace(/\s*\(.*\)$/, '');
export function sampleAreasHtml() {
  const list = AREAS.map((a) => ({ ...a, score: SCORES[a.key] })).sort((a, b) => a.score - b.score);
  return `<figure class="sample" aria-labelledby="sample-h"><figcaption id="sample-h"><b>What your page will look like</b> Example numbers, not yours</figcaption>
    ${rowsHtml(list.map((a, i) => ({ title: short(a.name), text: i ? '' : 'The lowest one, so practice starts here.', end: String(a.score), under: `<span class="item-bar"><i style="width:${a.score}%"></i></span>` })))}
  </figure>`;
}
