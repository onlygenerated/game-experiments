// No bundler: the game is plain files. Copy them to dist/ for the site build.
// Script and style URLs get a per-build ?v= stamp so phones never keep an old copy from the cache.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
for (const f of ['index.html', 'style.css', 'src']) cpSync(f, `dist/${f}`, { recursive: true });
const v = Date.now().toString(36);
const html = readFileSync('dist/index.html', 'utf8').replace(/(src|href)="((?:src\/|style\.css)[^"?]*)"/g, `$1="$2?v=${v}"`);
writeFileSync('dist/index.html', html);
