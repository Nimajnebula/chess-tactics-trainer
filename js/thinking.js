// The lines that take turns above the progress bar while games are analyzed, just for company.
// The real numbers (game 5 of 100, time left) stay on their own line below.

export const THINKING = [
  'Thinking…',
  'Calculating…',
  'Learning a new opening…',
  'Looking for the fork…',
  'Counting the attackers…',
  'Checking every check…',
  'Taking back a move…',
  'Asking the bishop…',
  'Castling to safety…',
  'Sacrificing the exchange…',
  'Pushing the passed pawn…',
  'Finding the quiet move…',
  'Watching the clock…',
  'Setting a trap…',
  'Connecting the rooks…',
  'Calculating one move deeper…',
];
export const LINE_MS = 3200;

// The two first lines open every import, then the rest come in a new order each time.
export function lineOrder(rand = Math.random) {
  const rest = THINKING.slice(2);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [...THINKING.slice(0, 2), ...rest];
}

// Shows the lines in `el`, one after the other. Returns the function that stops and clears them.
export function startThinking(el, { ms = LINE_MS, rand } = {}) {
  const lines = lineOrder(rand);
  let i = 0;
  el.textContent = lines[0];
  const timer = setInterval(() => { el.textContent = lines[++i % lines.length]; }, ms);
  return () => { clearInterval(timer); el.textContent = ''; };
}

// Time left in ms: the pace so far, but never past the time limit, since the analysis speeds up
// to finish inside it. null until a few games are done, or once the limit is used up.
export function timeLeft({ analysed, left, spent, elapsed, limit }) {
  if (analysed < 3) return null;
  const t = Math.min((spent / analysed) * left, limit - elapsed);
  return t > 0 ? t : null;
}
