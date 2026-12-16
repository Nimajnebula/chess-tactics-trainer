// UCI engine driver shared by the browser (Web Worker) and Node (tests).
// `send(cmd)` posts a command to the engine; call `receive(line)` for every line it prints.

export class UciEngine {
  constructor(send) {
    this.send = send;
    this.waiters = [];
    this.queue = Promise.resolve();
    this.lines = new Map();
  }

  receive(line) {
    if (typeof line !== 'string') return;
    for (const l of line.split('\n')) this.#handle(l.trim());
  }

  #handle(line) {
    if (!line) return;
    if (line.startsWith('info ') && line.includes(' pv ')) {
      const info = parseInfo(line);
      if (info) this.lines.set(info.multipv, info);
    }
    for (const w of [...this.waiters]) {
      if (w.test(line)) {
        this.waiters.splice(this.waiters.indexOf(w), 1);
        w.resolve(line);
      }
    }
  }

  #waitFor(test) {
    return new Promise((resolve) => this.waiters.push({ test, resolve }));
  }

  async init() {
    const ok = this.#waitFor((l) => l === 'uciok');
    this.send('uci');
    await ok;
    await this.ready();
  }

  async ready() {
    const ok = this.#waitFor((l) => l === 'readyok');
    this.send('isready');
    await ok;
  }

  newGame() {
    return this.#serial(async () => {
      this.send('ucinewgame');
      await this.ready();
    });
  }

  // Returns { lines: [{ multipv, depth, cp | mate, pv: [uci] }] }, scores from the side to move.
  // `nodes` caps the search by size instead of depth (a fast, predictable check).
  analyse(fen, { depth = 12, multipv = 1, movetime, nodes } = {}) {
    return this.#serial(async () => {
      this.lines = new Map();
      this.send(`setoption name MultiPV value ${multipv}`);
      this.send(`position fen ${fen}`);
      const done = this.#waitFor((l) => l.startsWith('bestmove'));
      this.send(nodes ? `go nodes ${nodes}` : movetime ? `go movetime ${movetime}` : `go depth ${depth}`);
      await done;
      const lines = [...this.lines.values()]
        .filter((l) => l.multipv <= multipv && l.pv.length)
        .sort((a, b) => a.multipv - b.multipv);
      return { lines };
    });
  }

  stop() {
    this.send('stop');
  }

  #serial(fn) {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => {});
    return run;
  }
}

export function parseInfo(line) {
  const t = line.split(/\s+/);
  const out = { multipv: 1, depth: 0, pv: [] };
  for (let i = 1; i < t.length; i++) {
    const k = t[i];
    if (k === 'depth') out.depth = +t[++i];
    else if (k === 'multipv') out.multipv = +t[++i];
    else if (k === 'score') {
      const kind = t[++i];
      const v = +t[++i];
      if (kind === 'cp') out.cp = v;
      else if (kind === 'mate') out.mate = v;
      if (t[i + 1] === 'lowerbound' || t[i + 1] === 'upperbound') return null;
    } else if (k === 'pv') {
      out.pv = t.slice(i + 1);
      break;
    }
  }
  if (out.cp == null && out.mate == null) return null;
  return out;
}
