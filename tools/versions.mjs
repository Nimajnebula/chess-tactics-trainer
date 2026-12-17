// Fresh files after every update. GitHub Pages lets browsers keep a file for 10 minutes, so
// right after an update a browser could run the new page with an old cached script, and one
// mismatch once crashed the whole site. index.html therefore asks for every script and the
// style sheet by a version made from the file's contents ("js/app.js?v=1a2b3c4d"), through an
// import map for the modules. A changed file gets a new address, which no cache holds.
//
//   node tools/versions.mjs    # run after changing any file in js/ or css/app.css
//
// test/versions.test.mjs fails when index.html is out of date.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, file))).digest('hex').slice(0, 8);

// Every module the site can load: js/**/*.js, sorted.
export function moduleFiles() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith('.js')) out.push(rel);
    }
  };
  walk('js');
  return out.sort();
}

export const versioned = (file) => `${file}?v=${hash(file)}`;

export function importMap() {
  const imports = {};
  for (const f of moduleFiles()) imports[`./${f}`] = `./${versioned(f)}`;
  return `<script type="importmap">\n${JSON.stringify({ imports }, null, 1)}\n</script>`;
}

// index.html with the import map, the app script and the style sheet brought up to date.
export function stamp(html) {
  const map = importMap();
  let out = /<script type="importmap">[\s\S]*?<\/script>/.test(html)
    ? html.replace(/<script type="importmap">[\s\S]*?<\/script>/, map)
    : html.replace(/<script type="module" src="js\/app\.js[^"]*"><\/script>/, (m) => `${map}\n${m}`);
  out = out.replace(/<script type="module" src="js\/app\.js[^"]*"><\/script>/, `<script type="module" src="${versioned('js/app.js')}"></script>`);
  out = out.replace(/<link rel="stylesheet" href="css\/app\.css[^"]*">/, `<link rel="stylesheet" href="${versioned('css/app.css')}">`);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const file = path.join(ROOT, 'index.html');
  const before = fs.readFileSync(file, 'utf8');
  const after = stamp(before);
  if (after !== before) fs.writeFileSync(file, after);
  console.log(after === before ? 'index.html was already up to date' : 'index.html updated');
}
