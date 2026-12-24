// What the You pages share about tactics: the line on each puzzle of a practice set, and the tactics
// found in every puzzle, which are slow to work out and kept between visits.
import { PATTERNS, savedMotifs, seedMotifCache } from './weaknesses.js';

const MOTIF_KEY = 'tactics-trainer.motifs';
let seeded = false;
// What to tell the player on each puzzle of a tactic set: which tactic it is about.
const PAT = new Map(PATTERNS.map((p) => [p.key, p]));
export function focusFor(side, key) {
  const pat = PAT.get(key);
  if (!pat || !['missed', 'allowed'].includes(side)) return null;
  return { side, key, text: side === 'allowed' ? `It let your opponent ${pat.lets}.` : `There is ${pat.has} here.` };
}
export function loadMotifs() {
  if (seeded) return;
  seeded = true;
  try { seedMotifCache(JSON.parse(localStorage.getItem(MOTIF_KEY) || '{}')); } catch {}
}
export function saveMotifs(puzzles) {
  const out = savedMotifs(new Set(puzzles.map((p) => p.id)));
  if (!out) return;
  try { localStorage.setItem(MOTIF_KEY, JSON.stringify(out)); } catch {} // full storage: it is only a cache
}
