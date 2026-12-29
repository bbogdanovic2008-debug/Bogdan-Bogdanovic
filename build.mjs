// Builds public/app.{js,css} and dist/karadjordje-3d.html, one file that opens without a server.
import { existsSync } from 'node:fs';
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'public/app.js', loader: { '.woff2': 'dataurl' }, logLevel: 'info' });
const [html, js, css] = await Promise.all(['public/index.html', 'public/app.js', 'public/app.css'].map(f => readFile(f, 'utf8')));
await mkdir('dist', { recursive: true });
await writeFile('dist/karadjordje-3d.html', html
  .replace('<link rel="stylesheet" href="app.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="app.js"></script>', () => `<script type="module">${js.replaceAll('</script', '<\\/script')}</script>`));

// Versions 2 and 3
for (const v of ['v2', 'v3']) {
  if (v === 'v3' && !existsSync('v3/photo/front.jpg')) { console.log('v3: run python3 v3/get-photos.py first'); continue; }
  await build({ entryPoints: [`${v}/src/app.js`], bundle: true, minify: true, format: 'esm', target: ['safari15', 'chrome90', 'firefox90'], outfile: `${v}/public/app.js`, loader: { '.woff2': 'dataurl', '.jpg': 'dataurl' }, logLevel: 'info' });
  const [h, j, c, crest] = await Promise.all([`${v}/public/index.html`, `${v}/public/app.js`, `${v}/public/app.css`, 'v2/src/crest.svg'].map(f => readFile(f, 'utf8')));
  await writeFile(`dist/karadjordje-${v}.html`, h.replace('<!--CREST-->', () => crest)
    .replace('<link rel="stylesheet" href="app.css">', () => `<style>${c}</style>`)
    .replace('<script type="module" src="app.js"></script>', () => `<script type="module">${j.replaceAll('</script', '<\\/script')}</script>`));
}

// Version 4: small page plus pictures, in dist/karadjordje-v4
if (!existsSync('v4/public/img/air.webp')) console.log('v4: pictures are missing, see v4/NOTES.md');
else {
  await build({ entryPoints: ['v4/src/app.js'], bundle: true, minify: true, format: 'esm', target: ['safari15', 'chrome90', 'firefox90'], outfile: 'v4/public/app.js', loader: { '.woff2': 'file', '.webp': 'dataurl' }, assetNames: 'fonts/[name]', logLevel: 'info' });
  const [h, crest] = await Promise.all(['v4/public/index.html', 'v4/src/crest.svg'].map(f => readFile(f, 'utf8'))), out = 'dist/karadjordje-v4';
  await mkdir(out, { recursive: true }); await writeFile(`${out}/index.html`, h.replace('<!--CREST-->', () => crest));
  for (const f of ['app.js', 'app.css']) await cp(`v4/public/${f}`, `${out}/${f}`);
  await cp('v4/public/fonts', `${out}/fonts`, { recursive: true });
  await cp('v4/public/img', `${out}/img`, { recursive: true });
}
