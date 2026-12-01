import { execSync } from 'node:child_process';
import { existsSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const pagesDir = resolve(root, 'dist-pages');

// 1. Build portfolio showcase at /drift-journal/
execSync('npx vite build --config vite.pages.config.ts', { stdio: 'inherit' });

const builtShowcase = resolve(pagesDir, 'showcase.html');
const targetIndex = resolve(pagesDir, 'index.html');
if (existsSync(builtShowcase)) {
  renameSync(builtShowcase, targetIndex);
}

// 2. Build live Demo Mode app at /drift-journal/demo/
execSync('npx vite build --base=/drift-journal/demo/ --outDir=dist-pages/demo', {
  stdio: 'inherit'
});

// 3. Ensure GitHub Pages serves static assets cleanly without Jekyll
writeFileSync(resolve(pagesDir, '.nojekyll'), '');
console.log('Built GitHub Pages showcase + /demo/ in dist-pages/');
