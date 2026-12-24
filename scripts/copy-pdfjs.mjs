// Chép trình xem PDF (pdf.js) vào public/ cho mục Ký số. Chạy trong npm run build:kyso.
// Dùng bản "legacy" để chạy được trên điện thoại và trình duyệt đời cũ.
// Thư mục wasm giải mã ảnh JPEG 2000, JBIG2 trong PDF scan; thiếu nó thì trang scan hiện trắng.
import { cpSync, copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const src = 'node_modules/pdfjs-dist/', out = 'public/app/kyso/vendor/';
rmSync(out, { recursive: true, force: true });
mkdirSync(out + 'wasm', { recursive: true });
for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) copyFileSync(src + 'legacy/build/' + f, out + f);
for (const f of readdirSync(src + 'wasm')) if (!f.startsWith('quickjs')) copyFileSync(src + 'wasm/' + f, out + 'wasm/' + f);
cpSync(src + 'iccs', out + 'iccs', { recursive: true });
