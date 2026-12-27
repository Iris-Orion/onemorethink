import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { cp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

await rm('dist', { recursive: true, force: true });
await cp('public', 'dist', { recursive: true });
await build({
  entryPoints: { background: 'src/background.js', content: 'src/content.js', panel: 'src/panel.js' },
  outdir: 'dist',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'chrome116',
  charset: 'utf8',
  legalComments: 'none',
});
await cp('THIRD_PARTY_NOTICES.md', 'dist/THIRD_PARTY_NOTICES.md');

// The download linked from the README. manifest.json sits at the top level, so the unzipped
// folder is the one Chrome asks for. The fixed date keeps unchanged builds byte-identical.
const files = {};
const names = (await readdir('dist', { recursive: true, withFileTypes: true })).filter((f) => f.isFile())
  .map((f) => path.join(f.parentPath, f.name)).sort();
for (const file of names) files[path.relative('dist', file).split(path.sep).join('/')] = await readFile(file);
await writeFile('word-radar.zip', zipSync(files, { level: 9, mtime: new Date(2026, 0, 1) }));
