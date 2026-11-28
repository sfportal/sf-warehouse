// Gom các file tĩnh của web vào thư mục dist/ cho Cloudflare Pages.
import { rmSync, mkdirSync, cpSync, writeFileSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
for (const f of ['index.html', 'favicon.ico', 'favicon.svg']) cpSync(f, 'dist/' + f);
cpSync('assets', 'dist/assets', { recursive: true });
writeFileSync('dist/_headers', '/index.html\n  Cache-Control: no-cache\n');
console.log('Built dist/');
