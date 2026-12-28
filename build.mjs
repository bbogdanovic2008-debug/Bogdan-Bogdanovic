// Builds public/app.{js,css} and dist/karadjordje-3d.html, one file that opens without a server.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'public/app.js', loader: { '.woff2': 'dataurl' }, logLevel: 'info' });
const [html, js, css] = await Promise.all(['public/index.html', 'public/app.js', 'public/app.css'].map(f => readFile(f, 'utf8')));
await mkdir('dist', { recursive: true });
await writeFile('dist/karadjordje-3d.html', html
  .replace('<link rel="stylesheet" href="app.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="app.js"></script>', () => `<script type="module">${js.replaceAll('</script', '<\\/script')}</script>`));
