// Soft board sounds, made in the browser (no files to download): a short tap for a move, a fuller
// one for a capture, two rising notes for a puzzle solved and three for a finished set. A wrong
// move sounds like any other move: nothing here scolds, and nothing says how good a move was.
// Off and on with the speaker button, the M key or in Settings (js/prefs.js).
import { prefs, setPref } from './prefs.js';

// Each sound as short tones: at (seconds), hz, to (hz it falls or rises to), len, gain.
export const SOUNDS = {
  move: [{ at: 0, hz: 210, to: 130, len: 0.07, gain: 0.16 }, { at: 0, hz: 900, to: 500, len: 0.018, gain: 0.035 }],
  capture: [{ at: 0, hz: 170, to: 95, len: 0.1, gain: 0.2 }, { at: 0, hz: 1200, to: 600, len: 0.022, gain: 0.05 }, { at: 0.045, hz: 240, to: 150, len: 0.06, gain: 0.09 }],
  solved: [{ at: 0.05, hz: 523.25, len: 0.22, gain: 0.07 }, { at: 0.15, hz: 783.99, len: 0.38, gain: 0.07 }],
  finished: [{ at: 0.05, hz: 392, len: 0.28, gain: 0.07 }, { at: 0.19, hz: 523.25, len: 0.3, gain: 0.07 }, { at: 0.33, hz: 783.99, len: 0.6, gain: 0.075 }],
};

let ctx = null;
export const soundOn = () => prefs().sound === 'on';

// Browsers only let a page make a sound after a click or a key: the first one opens the way.
export function initSound(root = document) {
  const wake = () => {
    if (!soundOn()) return;
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    try { ctx ??= Ctx ? new Ctx() : null; if (ctx?.state === 'suspended') ctx.resume(); } catch { /* no sound here */ }
  };
  for (const type of ['pointerdown', 'pointerup', 'keydown']) root.addEventListener(type, wake, { capture: true, passive: true });
  root.addEventListener('click', (e) => { if (e.target.closest?.('[data-mute]')) toggleSound(); });
  root.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'm' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest?.('input, select, textarea, [contenteditable]')) return;
    toggleSound();
  });
  drawMute(root);
}

export function toggleSound() {
  setPref('sound', soundOn() ? 'off' : 'on');
  drawMute();
  if (soundOn()) playSound('move');
}

// Every speaker button on the page says whether sounds are on.
export function drawMute(root = document) {
  const on = soundOn();
  root.querySelectorAll('[data-mute]').forEach((b) => {
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Turn sounds off (M)' : 'Turn sounds on (M)';
  });
}
export const muteHtml = '<button type="button" class="mute txt" data-mute aria-label="Sounds" aria-pressed="true"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor"/><path class="on" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/><path class="off" d="m15.5 9.5 5 5m0-5-5 5"/></svg></button>';

export function playSound(name) {
  const tones = SOUNDS[name];
  if (!tones || !soundOn() || !ctx || ctx.state !== 'running') return false;
  const t0 = ctx.currentTime;
  for (const { at, hz, to, len, gain } of tones) {
    const osc = ctx.createOscillator(), vol = ctx.createGain();
    osc.type = name === 'move' || name === 'capture' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(hz, t0 + at);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + at + len);
    vol.gain.setValueAtTime(0.0001, t0 + at);
    vol.gain.exponentialRampToValueAtTime(gain, t0 + at + 0.006);
    vol.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
    osc.connect(vol).connect(ctx.destination);
    osc.start(t0 + at);
    osc.stop(t0 + at + len + 0.02);
  }
  return true;
}
