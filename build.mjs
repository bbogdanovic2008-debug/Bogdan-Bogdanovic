// Builds public/app.{js,css} and dist/karadjordje-3d.html, one file that opens without a server.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'public/app.js', loader: { '.woff2': 'dataurl' }, logLevel: 'info' });
const [html, js, css] = await Promise.all(['public/index.html', 'public/app.js', 'public/app.css'].map(f => readFile(f, 'utf8')));
await mkdir('dist', { recursive: true });
await writeFile('dist/karadjordje-3d.html', html
  .replace('<link rel="stylesheet" href="app.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="app.js"></script>', () => `<script type="module">${js.replaceAll('</script', '<\\/script')}</script>`));

// Version 2
const opt = { entryPoints: ['v2/src/app.js'], bundle: true, minify: true, format: 'esm', target: ['safari15', 'chrome90', 'firefox90'], outfile: 'v2/public/app.js', loader: { '.woff2': 'dataurl', '.jpg': 'dataurl' }, logLevel: 'info' };
await build(opt);
const [h2, j2, c2, crest] = await Promise.all(['v2/public/index.html', 'v2/public/app.js', 'v2/public/app.css', 'v2/src/crest.svg'].map(f => readFile(f, 'utf8')));
await writeFile('dist/karadjordje-v2.html', h2.replace('<!--CREST-->', () => crest)
  .replace('<link rel="stylesheet" href="app.css">', () => `<style>${c2}</style>`)
  .replace('<script type="module" src="app.js"></script>', () => `<script type="module">${j2.replaceAll('</script', '<\\/script')}</script>`));
