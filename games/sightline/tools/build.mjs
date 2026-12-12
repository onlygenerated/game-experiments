// No bundler: the game is plain files. Copy them to dist/ for the site build.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
for (const f of ['index.html', 'style.css', 'src']) cpSync(f, `dist/${f}`, { recursive: true });
