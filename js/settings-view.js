// Settings in five short groups: a list beside the open one on a computer, a list first on a phone.
import * as store from './store.js';
import { prefs } from './prefs.js';
import { looks, LOOKS } from './theme.js';
import { linkedSites, SITES } from './accounts.js';
import { cloud } from './account-view.js';
import { miniBoardHtml } from './lounge.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nameOf = (k, v) => { const o = LOOKS[k]?.options || LOOKS[k]; const hit = JSON.stringify(o).match(new RegExp(`\\["${v}","([^"]+)"`)); return hit ? hit[1] : v; };
const GROUPS = [
  ['account', 'Account', () => (cloud.user ? cloud.user.email || 'Signed in' : 'Not signed in')],
  ['games', 'Chess accounts', () => linkedSites(store.accounts()).map((s) => `${store.accounts()[s].user} on ${SITES[s].name}`).join(', ') || 'None linked'],
  ['training', 'Training', () => { const p = prefs(); return `${p.moves} moves a day, sounds ${p.sound}`; }],
  ['look', 'Board and pieces', () => { const l = looks(); return `${nameOf('pieces', l.pieces)} pieces, ${nameOf('board', l.board)} board`; }],
  ['data', 'Your data', () => 'Backup, start over'],
];

export function settingsGroup(arg) {
  const on = GROUPS.some(([k]) => k === arg) ? arg : null;
  $('view-settings').dataset.group = on || '';
  const shown = on || 'account'; // a computer always has one open
  document.querySelectorAll('.settings > section').forEach((s) => s.classList.toggle('on', s.dataset.group === shown));
  $('set-nav').innerHTML = GROUPS.map(([k, label, now]) => `<a href="#settings/${k}"${k === shown ? ` class="on"${on ? ' aria-current="page"' : ''}` : ''}><b>${label}</b><span>${esc(now())}</span></a>`).join('')
    + `<a href="#how"><b>How it works</b><span>How puzzles are chosen, and the engine behind them</span></a>${document.documentElement.dataset.canWrite ? '<button type="button" class="set-fb" data-feedback><b>Send feedback</b><span>Tell us what to fix or add</span></button>' : ''}`;
  $('view-settings').querySelector('h1').innerHTML = on ? `<a class="set-back" href="#settings" aria-label="All settings"></a><span class="set-all">Settings</span><span class="set-one">${GROUPS.find(([k]) => k === on)[1]}</span>` : 'Settings';
  $('look-now').innerHTML = miniBoardHtml('r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', 'w', 'g8f6');
}
export function wireSettings() {
  $('view-settings').addEventListener('click', (e) => { if (e.target.closest('button:not([data-feedback])')) setTimeout(() => settingsGroup(location.hash.split('/')[1])); });
}
