// Stockfish 19 (lite, single-threaded WASM) running in Web Workers.
import { UciEngine } from './uci.js';

function start() {
  const p = (async () => {
    const worker = new Worker(new URL('../engine/stockfish-19-lite-single.js', import.meta.url));
    const eng = new UciEngine((cmd) => worker.postMessage(cmd));
    worker.onmessage = (e) => eng.receive(e.data);
    worker.onerror = (e) => console.error('Engine error', e.message);
    await eng.init();
    return eng;
  })();
  return p;
}

let shared;
export function getEngine() {
  if (!shared) {
    shared = start();
    shared.catch(() => { shared = null; });
  }
  return shared;
}

// `n` engines for batch analysis (the shared one first). Extra engines are kept for reuse.
const extra = [];
export async function getEngines(n) {
  const first = await getEngine();
  while (extra.length < n - 1) {
    const p = start();
    extra.push(p);
    p.catch(() => extra.splice(extra.indexOf(p), 1));
  }
  const rest = await Promise.allSettled(extra.slice(0, n - 1));
  return [first, ...rest.filter((r) => r.status === 'fulfilled').map((r) => r.value)];
}
