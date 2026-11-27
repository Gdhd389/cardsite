import { readFile, writeFile } from 'node:fs/promises';

const [entry, panel, archive, output] = process.argv.slice(2);
const definitions = [
  ['/', 'text/html', panel, 'index.html'],
  ['/panel.js', 'text/javascript', panel, 'panel.js'],
  ['/inbox.js', 'text/javascript', panel, 'inbox.js'],
  ['/panel.css', 'text/css', panel, 'panel.css'],
  ['/archive/', 'text/html', archive, 'index.html'],
  ['/archive/admin.js', 'text/javascript', archive, 'admin.js'],
  ['/archive/admin.css', 'text/css', archive, 'admin.css'],
  ['/archive/vault.js', 'text/javascript', archive, 'vault.js'],
];
const assets = Object.fromEntries(await Promise.all(definitions.map(async ([route, mime, dir, file]) => [
  route, [mime, await readFile(dir + '/' + file, 'utf8')],
])));
const code = await readFile(entry, 'utf8');
const bundled = code.replace("import { assets } from './assets.js';", 'const assets = ' + JSON.stringify(assets) + ';');
if (code === bundled) throw new Error('Panel asset import not found');
await writeFile(output, bundled);
