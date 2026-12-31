// Thử gỡ từng phần của cổng kế toán trên bản sao trong thư mục tạm, rồi dựng lại và chạy kiểm tra, để biết gỡ thật sẽ không hỏng phần còn lại.
// Các bước gỡ dưới đây chính là các bước ghi trong docs/CONG-KE-TOAN.md.   node scripts/ke-toan/thu-go.mjs
import { spawn, execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const K = 'functions/_lib/ketoan/', IDX = K + 'index.js', FILE = 'functions/api/files/[id].js', KY = 'functions/api/kyso/[[path]].js';
const mang = (...x) => [IDX, /export const PHAN = \[(.*)\];/, (m, l) => `export const PHAN = [${l.split(', ').filter((p) => !x.includes(p)).join(', ')}];`];
export const GO = {
  goi: { xoa: [K + 'goi.js'], sua: [[IDX, /import goi .*\n/, ''], mang('goi')] },
  phi: { xoa: [K + 'goi.js', K + 'phi.js', 'src/pages/super/phi.astro', 'src/lib/ketoan/phi.ts'], sua: [[IDX, /import goi .*\n/, ''], [IDX, /import phi .*\n/, ''], mang('goi', 'phi'), ['src/components/SuperTop.astro', /.*'\/super\/phi'.*\n/, ''], ['src/pages/ke-toan/index.astro', /.*ketoan\/phi'.*\n/, ''], ['src/pages/ke-toan/index.astro', ', phi,', ',']] },
  'yeu-cau': { xoa: [K + 'yeucau.js', 'src/lib/ketoan/yeucau.ts'], sua: [[IDX, /import yeucau .*\n/, ''], mang('yeucau'), ['src/pages/ke-toan/index.astro', /.*ketoan\/yeucau'.*\n/, ''], ['src/pages/ke-toan/index.astro', ', yeuCau', '']] },
  tep: { xoa: [K + 'tep.js'], sua: [[IDX, /import tep .*\n/, ''], mang('tep'), [FILE, /.*(ketoan\/tep\.js|await fileGate).*\n/g, ''], [KY, /.*(ketoan\/tep\.js|await fileGate).*\n/g, ''], [K + 'cauhinh.js', /.*Tệp chứng từ.*\n/, '']] },
  vao: { xoa: [K + 'vao.js'], sua: [[IDX, /import vao .*\n/, ''], mang('vao'), [K + 'cong.js', /.*(\.\/vao\.js|visitFirm\(|wasVisit\(|closeVisit\().*\n/g, ''], ['src/pages/super/ke-toan.astro', /\$\{D\.can\.vao .*?: ''\}/, ''], ['src/pages/super/ke-toan.astro', /.*a === 'vao'.*\n/, '']] },
  'doi-soat': { xoa: [K + 'doisoat.js', 'src/lib/ketoan/doisoat.ts'], sua: [[IDX, /import doisoat .*\n/, ''], mang('doisoat'), ['src/pages/ke-toan/index.astro', /.*ketoan\/doisoat'.*\n/, ''], ['src/pages/ke-toan/index.astro', ' doiSoat,', '']] },
  'nhan-su': { xoa: [K + 'nhansu.js', 'src/lib/ketoan/nhansu.ts'], sua: [[IDX, /import nhansu .*\n/, ''], mang('nhansu'), [K + 'cong.js', /.*(\.\/nhansu\.js|await ganQuyen\().*\n/g, ''], [K + 'nhac.js', /import \{ ganQuyen.*\n/, ''], [K + 'nhac.js', 'await ganQuyen(db, me); ', ''], ['src/pages/ke-toan/index.astro', /.*ketoan\/nhansu'.*\n/, ''], ['src/pages/ke-toan/index.astro', ', nhanSu', '']] },
  nhac: { xoa: [K + 'nhac.js', 'src/lib/ketoan/nhac.ts'], sua: [[IDX, /import nhac .*\n/, ''], mang('nhac'), ['functions/api/digest.js', /.*(ketoan\/nhac\.js|await chayNhac).*\n/g, ''], ['src/pages/ke-toan/index.astro', /.*ketoan\/nhac'.*\n/, '']] },
  'nhieu-khach': { xoa: [K + 'nhac.js', 'src/lib/ketoan/nhac.ts', K + 'khach.js', 'src/lib/ketoan/khach.ts'], sua: [[IDX, /import (nhac|khach) .*\n/g, ''], mang('nhac', 'khach'), ['functions/api/digest.js', /.*(ketoan\/nhac\.js|await chayNhac).*\n/g, ''], ['src/pages/ke-toan/index.astro', /.*ketoan\/(nhac|khach)'.*\n/g, ''], ['src/pages/ke-toan/index.astro', '[khach, ', '[']] },
  'toan-bo': { het: true },
};
const root = resolve('.'), files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).trim().split('\n');
const sh = (dir, cmd, args) => new Promise((ok) => { let out = ''; const p = spawn(cmd, args, { cwd: dir }); p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('close', (code) => ok({ code, out })); });
async function go(ten, g) {
  const dir = mkdtempSync(join(tmpdir(), 'go-' + ten + '-')), run = (c, ...a) => sh(dir, c, a), at = (f) => join(dir, f);
  try {
    for (const f of files) { if (/^(mi-backend)/.test(f)) continue; mkdirSync(dirname(at(f)), { recursive: true }); try { cpSync(join(root, f), at(f)); } catch { /* tệp đã xóa trong bản làm việc */ } }
    symlinkSync(join(root, 'node_modules'), at('node_modules')); for (const f of ['public/app/bk02-pdf.js', 'public/app/doc-pdf.js', 'public/app/kyso/kyso-crypto.js']) cpSync(join(root, f), at(f));
    const sua = (f, a, b) => { const s = readFileSync(at(f), 'utf8'), r = s.replace(a, b); if (r === s) throw new Error(ten + ': không tìm thấy chỗ cần sửa trong ' + f); writeFileSync(at(f), r); };
    if (g.het) {
      for (const f of ['functions/_lib/ketoan', 'functions/api/kt', 'functions/api/ke-toan', 'functions/api/super/ke-toan', 'src/lib/ketoan', 'src/pages/ke-toan', 'src/pages/super/ke-toan.astro', 'src/pages/super/phi.astro', 'src/styles/ketoan.css', 'src/styles/ketoan-super.css', 'public/app/ketoan.js', 'test/ke-toan.test.js', 'test/kt-doi-soat.test.js', 'test/kt-go.test.js', 'test/kt-nhieu-khach.test.js', 'test/kt-moi-truong.js']) rmSync(at(f), { recursive: true });
      for (const [f, a, b] of [
        ['functions/_middleware.js', /.*(ketoan\/cong\.js|Cổng của đơn vị kế toán|FIRM\.test).*\n/g, ''], ['functions/api/digest.js', /.*(ketoan\/nhac\.js|await chayNhac).*\n/g, ''], ['functions/_lib/auth.js', /import .*ketoan\/cauhinh\.js.*\n/, ''], ['functions/_lib/auth.js', /,\n.*'ketoan'\) AS x_kt/, ''], ['functions/_lib/auth.js', '(!!row.x_export && (viaSuper || !fileLock(row.x_kt)))', '!!row.x_export'], ['functions/_lib/auth.js', /.*kt: row\.x_kt.*\n/, ''],
        ['functions/api/rpc/[fn].js', /import .*ketoan\/cauhinh\.js.*\n/, ''], ['functions/api/rpc/[fn].js', ', ...forApp(s)', ''], [FILE, /.*(ketoan\/tep\.js|await fileGate).*\n/g, ''], [KY, /.*(ketoan\/tep\.js|await fileGate).*\n/g, ''],
        ['src/components/AppPage.astro', /.*app\/ketoan\.js.*\n/, ''], ['public/app/navorder.js', /.*'ketoan\/bo'.*\n/, ''], ['src/components/SuperTop.astro', /.*'\/super\/(phi|ke-toan)'.*\n/g, ''], ['package.json', ' test/ke-toan.test.js test/kt-doi-soat.test.js test/kt-go.test.js test/kt-nhieu-khach.test.js', ''], ['package.json', ' .wrangler/test/ke-toan.test.mjs .wrangler/test/kt-doi-soat.test.mjs .wrangler/test/kt-go.test.mjs .wrangler/test/kt-nhieu-khach.test.mjs', '']]) sua(f, a, b);
      const left = (await run('grep', '-rlE', '_lib/ketoan|lib/ketoan|app/ketoan', 'functions', 'src', 'test')).out.trim(); if (left) throw new Error('còn nhắc tới cổng kế toán: ' + left);
      const db = new DatabaseSync(':memory:'), bang = () => db.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'kt\\_%' ESCAPE '\\' OR name LIKE 'idx\\_kt\\_%' ESCAPE '\\'").all().length;
      for (const f of readdirSync('migrations').sort()) db.exec(readFileSync('migrations/' + f, 'utf8')); const cu = db.prepare('SELECT COUNT(*) AS n FROM sqlite_master').get().n, kt = bang(); for (const f of ['10-nhac', '8-nhan-su', '9-nhieu-khach', '7-doi-soat', '6-vao', '5-tep', '4-phi', '3-yeu-cau', '1-2-nen-soat']) db.exec(readFileSync(`scripts/ke-toan/go-bo/${f}.sql`, 'utf8'));
      if (bang() || !kt) throw new Error('còn bảng của cổng kế toán'); if (db.prepare('SELECT COUNT(*) AS n FROM sqlite_master').get().n > cu - kt) throw new Error('sai số bảng');
    } else { for (const f of g.xoa) rmSync(at(f)); for (const x of g.sua) sua(...x); }
    const b = await run('npx', 'astro', 'build'); if (b.code) throw new Error('không dựng được trang\n' + b.out.slice(-800));
    let t;
    if (g.het) t = await run('npm', 'test');
    else { const e = await run('npx', 'esbuild', 'test/kt-go.test.js', '--bundle', '--platform=node', '--format=esm', '--log-level=error', '--outfile=.wrangler/k.mjs'); if (e.code) throw new Error('không đóng gói được\n' + e.out.slice(-800)); t = await run('node', '--test', '.wrangler/k.mjs'); }
    const pass = (/[ℹ#] pass (\d+)/.exec(t.out) || [])[1]; if (t.code || !+pass) throw new Error('kiểm tra hỏng\n' + t.out.slice(-1500)); console.log(`✓ gỡ ${ten}: dựng được, ${pass} kiểm tra còn lại đạt`); return true;
  } catch (e) { console.log(`✗ gỡ ${ten}: ${e.message}`); return false; } finally { rmSync(dir, { recursive: true, force: true }); }
}
process.exit((await Promise.all(Object.entries(GO).map(([k, g]) => go(k, g)))).every(Boolean) ? 0 : 1);
