// Draws img/share.png, the picture chats show next to a link to the site (1200 by 630).
// Run: node tools/share-image.mjs   (needs playwright and Chrome)
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FIRST } from '../js/first-puzzle.js';

const at = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
const piece = (c) => `data:image/svg+xml;base64,${readFileSync(at(`img/pieces/${(c === c.toUpperCase() ? 'w' : 'b') + c.toUpperCase()}.svg`)).toString('base64')}`;
const cells = FIRST.fen.split(' ')[0].split('/').flatMap((row) => [...row].flatMap((c) => (/\d/.test(c) ? Array(+c).fill('') : [c])));
const html = `<!DOCTYPE html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Zalando+Sans+Expanded:wght@600;700&display=block">
<style>
  body { margin: 0; width: 1200px; height: 630px; position: relative; background: linear-gradient(#08080b 50%, #fff 0); font-family: 'Zalando Sans Expanded', sans-serif; }
  .brand { position: absolute; left: 56px; top: 52px; display: flex; align-items: center; gap: 18px; color: #fff; font-size: 34px; font-weight: 700; letter-spacing: -.02em; }
  h1 { position: absolute; left: 56px; bottom: 50px; margin: 0; color: #08080b; font-size: 62px; line-height: 1.06; font-weight: 700; letter-spacing: -.035em; }
  .board { position: absolute; right: 35px; top: 35px; width: 560px; height: 560px; display: grid; grid-template-columns: repeat(8, 1fr); }
  .board i { background: #e6e9f2 center / 100% no-repeat; } .board i.d { background-color: #98a3c0; }
</style>
<div class="brand"><svg width="44" height="44" viewBox="0 0 26 26"><path d="M1 1H25V25H1Z" fill="none" stroke="#fff" stroke-width="2"/><path d="M1 9H25V25H1Z" fill="#fff"/></svg>Winning Side</div>
<h1>Can you find<br>the best<br>move?</h1>
<div class="board">${cells.map((c, i) => `<i class="${(i + (i >> 3)) % 2 ? 'd' : ''}"${c ? ` style="background-image:url(${piece(c)})"` : ''}></i>`).join('')}</div>`;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: at('img/share.png') });
await browser.close();
