// Runs the same Stockfish build the browser uses, inside Node, for tests.
import { createRequire } from 'node:module';
import { UciEngine } from '../js/uci.js';
const require = createRequire(import.meta.url);

export async function nodeEngine() {
  const path = new URL('../engine/stockfish-19-lite-single.js', import.meta.url).pathname;
  let sf = require(path)();
  if (sf && typeof sf.then === 'function') sf = await sf;
  const eng = new UciEngine((cmd) => sf.processCommand(cmd));
  sf.listener = (line) => eng.receive(line);
  await eng.init();
  eng.terminate = () => sf.terminate?.();
  return eng;
}
