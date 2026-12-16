// Stockfish 19 (lite, single-threaded WASM) running in a Web Worker.
import { UciEngine } from './uci.js';

let shared;
export function getEngine() {
  if (!shared) {
    shared = (async () => {
      const worker = new Worker(new URL('../engine/stockfish-19-lite-single.js', import.meta.url));
      const eng = new UciEngine((cmd) => worker.postMessage(cmd));
      worker.onmessage = (e) => eng.receive(e.data);
      worker.onerror = (e) => console.error('Engine error', e.message);
      await eng.init();
      return eng;
    })();
    shared.catch(() => { shared = null; });
  }
  return shared;
}
