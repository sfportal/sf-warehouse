// Thử cổng kế toán như người dùng thật trên bản đã build: Superadmin, đơn vị kế toán, chủ doanh nghiệp trên điện thoại, kế toán doanh nghiệp.
// Dữ liệu là bộ mẫu Mô Phỏng A, chạy trên D1 tạm ở máy này, không đụng production.
//   npm run build && node scripts/ke-toan/chay.mjs [--anh thư-mục]
import { spawn, spawnSync, execSync } from 'node:child_process';
import { createServer as tcp } from 'node:net';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(join(execSync('npm root -g').toString().trim(), 'playwright')); }
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; }, SHOT = arg('--anh'); if (SHOT) mkdirSync(SHOT, { recursive: true });
const W = 'node_modules/wrangler/bin/wrangler.js', dir = mkdtempSync(join(tmpdir(), 'sfw-kt-')), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, PASS = 'matkhau-123';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let app, br, bad = 0, n = 0;
const ok = (name, got, want = true) => { n++; const p = JSON.stringify(got) === JSON.stringify(want); if (!p) bad++; console.log((p ? '  ✓ ' : '  ✗ ') + name + (p ? '' : '\n     thấy ' + JSON.stringify(got) + '\n     cần  ' + JSON.stringify(want))); };
const errs = [];
try {
  const m = spawnSync(process.execPath, [W, 'd1', 'migrations', 'apply', 'sf-warehouse', '--local', '--persist-to', dir], { env, encoding: 'utf8' }); if (m.status) throw new Error(m.stderr);
  const free = () => new Promise((r) => { const s = tcp().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); }), port = await free(), insp = await free(), site = 'http://127.0.0.1:' + port;
  app = spawn(process.execPath, [W, 'pages', 'dev', '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', String(insp), '--persist-to', dir, '--binding', 'SETUP_KEY=ma-thu'], { env, detached: true, stdio: 'ignore' });
  for (let i = 0; ; i++) { if (await fetch(site + '/api/health').then((r) => r.ok, () => false)) break; if (i > 200) throw new Error('Máy chủ không chạy'); await wait(300); }
  const req = async (path, body, cookie, method = 'POST') => { const r = await fetch(site + path, { method, headers: { 'Content-Type': 'application/json', Origin: site, ...(cookie && { cookie }) }, ...(method !== 'GET' && { body: JSON.stringify(body) }) }), t = await r.text(); if (!r.ok) throw new Error(path + ' ' + r.status + ' ' + t.slice(0, 300)); return { ck: (r.headers.getSetCookie()[0] || '').split(';')[0], j: t[0] === '{' ? JSON.parse(t) : t }; };
  const root = (await req('/api/auth/setup', { setupKey: 'ma-thu', email: 'chu@salefronts.example', password: PASS })).ck;
  const mk = async (code, name, ownerEmail) => (await req('/api/super/tenants', { code, name, ownerEmail, password: PASS, mustChange: false }, root)).j.id;
  const A = await mk('MOPHONGA', 'Công ty TNHH Nông sản Mô Phỏng A', 'chu@a.example'), B = await mk('MOPHONGB', 'Hợp tác xã Mô Phỏng B', 'chu@b.example');
  await req(`/api/super/tenants/${A}/sample`, { sample: 'ke-toan-mo-phong', confirm: 'NAP-MAU' }, root);
  br = await pw.chromium.launch();
  const trang = async (ten, { cookie, w = 1440, h = 900 } = {}) => {
    const ctx = await br.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500, colorScheme: 'light', deviceScaleFactor: 1, serviceWorkers: 'block' });
    if (cookie) await ctx.addCookies([{ name: cookie.split('=')[0], value: cookie.slice(cookie.indexOf('=') + 1), url: site }]);
    await ctx.route(/googleapis|gstatic|cdnjs/, (r) => r.abort()); const pg = await ctx.newPage(); pg.setDefaultTimeout(9000);
    pg.on('pageerror', (e) => errs.push(ten + ': ' + e.message)); pg.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(x.text())) errs.push(ten + ': ' + x.text()); });
    return pg;
  };
  const shot = async (pg, name, full) => { if (SHOT) { await pg.waitForTimeout(250); await pg.screenshot({ path: join(SHOT, name + '.png'), fullPage: !!full }); } };
  const kho = async (email, code, o) => { const pg = await trang(email, { ...o, cookie: (await req('/api/auth/login', { tenant: code, email, password: PASS })).ck }); await pg.goto(site + '/#/dashboard'); await pg.waitForFunction(() => typeof API_READY !== 'undefined' && API_READY && document.querySelector('.nav')); return pg; };
  const ngang = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const row = (pg, text) => pg.locator('tr', { hasText: text }).first();

  console.log('\n1. Chưa bật gì: doanh nghiệp không thấy thay đổi');
  const ktA0 = await kho('chu@a.example', 'MOPHONGA');
  ok('không có dữ liệu cổng kế toán', await ktA0.evaluate(() => window.SF_KT), null);
  ok('menu không có mục mới', await ktA0.evaluate(() => NAV.flatMap((g) => g.i).some((x) => /ketoan/.test(x[0]))), false);

  console.log('\n2. Superadmin thêm đơn vị, tài khoản, liên kết, bật thử');
  const sa = await trang('superadmin', { cookie: root }); await sa.goto(site + '/super/ke-toan'); await row(sa, 'Mô Phỏng A').waitFor();
  await sa.click('#addFirm'); await sa.fill('#n', 'Công ty Dịch vụ kế toán Mô Phỏng'); await sa.fill('#t', '0000000002'); await sa.click('dialog .p'); await sa.waitForFunction(() => document.querySelector('dialog .alert').textContent);
  ok('phải xác nhận không kiểm toán', /kiểm toán/.test(await sa.textContent('dialog .alert')));
  await sa.check('#na'); await sa.click('dialog .p'); await sa.click('[data-a=acc]'); await sa.fill('#n', 'Lê Soát Mẫu'); await sa.fill('#e', 'soat@ketoan.example'); await sa.fill('#pw', 'TamThoi-234'); await sa.click('dialog .p'); await sa.locator('#firms', { hasText: 'Lê Soát Mẫu' }).waitFor();
  await row(sa, 'Mô Phỏng A').locator('[data-a=link]').click(); await sa.fill('#from', '2026-12-01'); await sa.fill('#dom', '45.000'); await sa.fill('#exp', '60.000'); await sa.fill('#cr', '10'); await sa.fill('#cm', '3.000');
  await sa.click('dialog .p'); await sa.waitForFunction(() => document.querySelector('dialog .alert').textContent); ok('phải đánh dấu hai ô xác nhận', /cả hai ô/.test(await sa.textContent('dialog .alert')));
  await sa.check('#ag'); await sa.check('#co'); await shot(sa, 'sa-lien-ket'); await sa.click('dialog .p');
  await sa.locator('dialog h3', { hasText: 'Thiết lập cho' }).waitFor(); await sa.check('input[value=thu]'); await sa.click('dialog .p'); await sa.locator('#pv .alert').waitFor(); await shot(sa, 'sa-xem-truoc'); await sa.click('dialog .p'); await row(sa, 'Mô Phỏng A').locator('.pill', { hasText: 'Thử kế toán' }).waitFor();
  ok('doanh nghiệp B giữ nguyên', /Giữ nguyên/.test(await row(sa, 'Mô Phỏng B').textContent())); await shot(sa, 'sa-tong', true);

  console.log('\n3. Kế toán đăng nhập lần đầu, đổi mật khẩu, soát');
  const kt = await trang('kế toán'); await kt.goto(site + '/ke-toan'); ok('chưa đăng nhập thì về trang đăng nhập', new URL(kt.url()).pathname.startsWith('/ke-toan/login')); await shot(kt, 'kt-dang-nhap');
  await kt.fill('#email', 'soat@ketoan.example'); await kt.fill('#password', 'TamThoi-234'); await kt.click('#f .p'); await kt.fill('#moi', 'SoatMau-567'); await kt.click('#d .p'); await kt.locator('.k-row').first().waitFor();
  ok('20 phiếu mua bán đã ghi sổ tự vào hàng chờ', await kt.locator('.k-row').count(), 20);
  const mo = async (no) => { await kt.locator('.k-row', { hasText: no }).first().click(); await kt.locator('.k-h h1', { hasText: no }).waitFor(); }, veXong = () => kt.waitForFunction(() => document.querySelector('.k-pg canvas'));
  await mo('NK011'); await veXong(); ok('máy thấy căn cước 11 số', /11 số/.test(await kt.locator('.k-dl').textContent()) && (await kt.locator('.k-ck .sai', { hasText: 'căn cước' }).count()) === 1);
  ok('không lộ số căn cước đầy đủ', /\d{9,}/.test(await kt.locator('.k-dl').textContent()), false); await shot(kt, 'kt-soat');
  await kt.locator('.k-ck .sai [data-ask]').first().click(); await kt.click('[data-them]'); await kt.locator('[data-nb="1"]').fill('Bảng kê ghi 6.150 kg nhưng phiếu cân ghi 6.510 kg. Nhờ xem lại rồi gửi bảng kê đúng.'); await kt.locator('[data-nc="1"]').selectOption('invoice'); await shot(kt, 'kt-nhac'); await kt.click('[data-tra]'); await kt.locator('.toast', { hasText: 'Đã trả lại' }).waitFor();
  await kt.waitForFunction(() => !/NK011/.test(document.querySelector('.k-h h1')?.textContent || 'NK011')); ok('tự mở bộ kế tiếp', true);
  const duyet = async (no) => { await mo(no); await kt.click('[data-xong]'); await kt.waitForFunction(() => /Còn/.test(document.querySelector('#k-warn')?.textContent || '') || [...document.querySelectorAll('.toast')].some((t) => /Đã soát/.test(t.textContent))); const w = await kt.locator('#k-warn .alert').count(); if (w) { await shot(kt, 'kt-xac-nhan-' + no); await kt.click('[data-xong]'); await kt.locator('.toast', { hasText: 'Đã soát' }).waitFor(); } await kt.waitForFunction((x) => document.querySelector('.k-h h1')?.textContent !== x, no); await kt.evaluate(() => document.querySelectorAll('.toast').forEach((x) => x.remove())); return !!w; };
  ok('bộ sạch duyệt một lần bấm', await duyet('NK001'), false); ok('bộ còn lệch phải bấm xác nhận', await duyet('XK004'), true);

  console.log('\n4. Chủ doanh nghiệp trên điện thoại bổ sung giấy');
  const chu = await kho('chu@a.example', 'MOPHONGA', { w: 390, h: 844 }); await chu.waitForFunction(() => NAV.flatMap((g) => g.i).some((x) => x[0] === 'ketoan' && /\(2\)/.test(x[1])));
  ok('chuông có thông báo kế toán nhắc', await chu.evaluate(() => fetch('/api/notify').then((r) => r.json()).then((j) => JSON.stringify(j).includes('Kế toán nhắc 2 việc ở NK011'))));
  await chu.evaluate(() => { location.hash = '#/ketoan'; }); await chu.locator('.kt-v').first().waitFor(); await chu.locator('[data-act=ktGuiHet]').click(); await chu.locator('.toast', { hasText: 'Đã gửi 2 phiếu' }).waitFor(); ok('gửi thêm 2 phiếu chi phí bằng một nút', await chu.locator('[data-act=ktGuiHet]').count(), 0); ok('màn hình không tràn ngang 390', await ngang(chu)); await shot(chu, 'dn-soat-390', true);
  const up = chu.locator('.kt-v', { hasText: '6.510' }); ok('nút bổ sung đủ lớn để bấm', (await up.locator('.kt-up').boundingBox()).height >= 44);
  await up.locator('input[type=file]').setInputFiles({ name: 'bang-ke-dung.png', mimeType: 'image/png', buffer: PNG }); await chu.waitForFunction(() => document.querySelectorAll('.kt-v').length === 1);
  await chu.locator('.kt-v [data-act=ktTra]').click(); await chu.locator('.kt-v textarea').fill('Đã sửa căn cước theo bản chụp mới.'); await chu.evaluate(() => render()); ok('vẽ lại màn hình không mất chữ đang gõ', await chu.locator('.kt-v textarea').inputValue(), 'Đã sửa căn cước theo bản chụp mới.');
  await chu.locator('.kt-v [data-act=ktTraGui]').click(); await chu.waitForFunction(() => !document.querySelector('.kt-v')); ok('hết việc phải sửa', /Không có việc nào/.test(await chu.textContent('#page')));
  await kt.click('[data-tt=ke_toan]'); await kt.locator('.k-row', { hasText: 'NK011' }).locator('.k-redo', { hasText: 'đã trả lời' }).waitFor(); ok('bộ tự về lượt kế toán', true);
  await chu.evaluate(() => { location.hash = '#/doc/receipts/MP18'; }); await chu.locator('.kt-strip').waitFor(); await shot(chu, 'dn-phieu-390'); ok('phiếu có dải trạng thái soát', /Chờ kế toán/.test(await chu.textContent('.kt-strip')));

  console.log('\n5. Yêu cầu hỗ trợ hai chiều');
  await chu.locator('.kt-strip [data-act=ktHoi]').click(); await chu.fill('#kt-title', 'Bên bán gửi hóa đơn trễ, kê khai kỳ nào?'); await shot(chu, 'dn-yeu-cau-moi-390', true); await chu.locator('[data-act=ktTao]').dblclick(); await chu.waitForFunction(() => /#\/ketoan\/yc\/\d+/.test(location.hash));
  await kt.click('.top nav a[href="#yeu-cau"]'); await kt.locator('.k-row', { hasText: 'hóa đơn trễ' }).first().waitFor(); ok('bấm hai lần chỉ tạo một yêu cầu', await kt.locator('.k-row', { hasText: 'hóa đơn trễ' }).count(), 1);
  await kt.locator('.k-row').first().click(); await kt.fill('#k-body', 'Kê khai vào kỳ nhận được hóa đơn. Giữ lại phiếu giao hàng để giải trình.'); await kt.click('#k-tl .p'); await kt.locator('.k-msg.me').waitFor(); await shot(kt, 'kt-yeu-cau');
  await chu.reload(); await chu.locator('.kt-m', { hasText: 'Kê khai vào kỳ' }).waitFor(); await shot(chu, 'dn-yeu-cau-390'); ok('doanh nghiệp đọc được trả lời', true);
  await sa.reload(); await row(sa, 'Hỏi về').or(row(sa, 'Chứng từ của một bộ')).first().waitFor(); ok('Superadmin không thấy nội dung khi chưa được nhờ', await sa.locator('#tickets [data-a=read]').count(), 0);
  await chu.click('[data-act=ktSf]'); await chu.locator('.alert', { hasText: 'Salefronts đang được nhờ' }).waitFor(); await sa.reload(); await sa.locator('#tickets [data-a=read]').click(); await sa.locator('dialog', { hasText: 'Kê khai vào kỳ' }).waitFor(); ok('được nhờ thì Superadmin mở được', true);

  console.log('\n6. Các màn còn lại');
  await kt.click('.top nav a[href="#khach"]'); await kt.locator('h1', { hasText: 'Khách và phí' }).waitFor(); await shot(kt, 'kt-khach', true); ok('tính thử 2 bộ, 105.000 đ', /105\.000/.test(await kt.textContent('.stats')));
  await kt.click('.top nav a[href="#bieu-phi"]'); await kt.fill('#k-dom', '45.000'); await kt.click('#k-bp .p'); await kt.locator('.toast', { hasText: 'Đã lưu biểu phí' }).waitFor(); await shot(kt, 'kt-bieu-phi');
  await sa.goto(site + '/super/phi'); await sa.locator('#com tr', { hasText: 'Mô Phỏng' }).first().waitFor(); await shot(sa, 'sa-phi', true); ok('Superadmin thấy hoa hồng tính thử', /10\.500|105\.000/.test(await sa.textContent('#com')));
  await kt.setViewportSize({ width: 390, height: 844 }); await kt.goto(site + '/ke-toan#viec'); await kt.locator('.k-row').first().waitFor(); ok('bàn việc 390 không tràn ngang', await ngang(kt)); await shot(kt, 'kt-ds-390'); await kt.locator('.k-row', { hasText: 'XK002' }).click(); await kt.waitForFunction(() => document.querySelector('.k-pg canvas')); ok('soát 390 không tràn ngang', await ngang(kt)); await shot(kt, 'kt-soat-390');

  console.log('\n7. Tệp chỉ xem');
  await req('/api/super/ke-toan/cong-tac', { tenants: [A], preset: 'daydu', consent: true }, root); await chu.goto('about:blank'); await chu.goto(site + '/#/ketoan/goi'); await chu.locator('h1', { hasText: 'Gói và phí' }).waitFor(); await chu.locator('.pb', { hasText: 'Xin bàn giao' }).or(chu.locator('h2', { hasText: 'Xin bàn giao' })).first().waitFor(); await shot(chu, 'dn-goi-390', true); ok('gói và phí 390 không tràn ngang', await ngang(chu));
  const dl = chu.waitForEvent('download'); await chu.locator('[data-act=ktXuat][data-a=csv]').click(); ok('tải được bảng cơ bản', (await dl).suggestedFilename(), 'bang-co-ban-2026-12.csv');
  const fid = await chu.evaluate(async () => (await (await fetch('/api/files?kind=receipts&doc=MP1')).json()).files[0].url);
  ok('mở thẳng địa chỉ tệp bị từ chối', await chu.evaluate((id) => { const x = new XMLHttpRequest(); x.open('GET', id, false); x.send(); return x.status; }, fid), 403);
  ok('xem trong phần mềm vẫn được', await chu.evaluate(async (id) => (await fetch(id)).status, fid), 200);
  await chu.evaluate((id) => FV.open([{ url: id, name: 'giay.pdf', mime: 'application/pdf' }], 0), fid); await chu.locator('.fv').waitFor(); await chu.waitForFunction(() => document.querySelector('.fv canvas')?.width); await shot(chu, 'dn-xem-tep-390'); ok('khung xem không có nút tải', await chu.evaluate(() => { const b = document.querySelector('[data-fvk=dl]'); return !b || getComputedStyle(b).display === 'none'; }));
  ok('gói zip và nút tải lẻ cũng bị khóa', await chu.evaluate(async () => { DOC_ZIP({ file: 'x', files: [] }); return FV.save({ id: 1, name: 'x' }).then(() => 'tải được', () => 'khóa'); }), 'khóa');

  console.log('\n8. Superadmin tạm dừng, tắt toàn bộ');
  const l = (await req('/api/super/ke-toan/tong', null, root, 'GET')).j.links[0]; await req('/api/super/ke-toan/lien-ket-trang-thai', { id: l.id, status: 'Paused' }, root); await kt.goto('about:blank'); await kt.goto(site + '/ke-toan#viec'); await kt.locator('.empty').first().waitFor(); ok('tạm dừng: kế toán không còn thấy bộ nào', await kt.locator('.k-row').count(), 0);
  await req('/api/super/ke-toan/cau-dao', { off: true }, root); await chu.goto('about:blank'); await chu.goto(site + '/#/dashboard'); await chu.waitForFunction(() => typeof API_READY !== 'undefined' && API_READY && document.querySelector('.nav')); ok('tắt toàn bộ: doanh nghiệp như bản cũ', await chu.evaluate(() => [window.SF_KT, NAV.flatMap((g) => g.i).some((x) => /ketoan/.test(x[0]))]), [null, false]);
  ok('không có lỗi trên trình duyệt', errs, []);
} catch (e) { bad++; console.error('\n' + e.stack); if (br) for (const c of br.contexts()) for (const p of c.pages()) { const x = await p.evaluate(async () => (typeof NAV === 'undefined' ? null : [NAV.flatMap((g) => g.i).filter((x) => /ketoan/.test(x[0])), await fetch('/api/kt/toi').then((r) => r.text()), location.hash, document.querySelector('.alert.bad')?.textContent])).catch(() => null); if (x) console.error(JSON.stringify(x)); } if (errs.length) console.error(errs.join('\n')); if (SHOT && br) for (const [i, c] of br.contexts().entries()) for (const p of c.pages()) await p.screenshot({ path: join(SHOT, 'loi-' + i + '.png') }).catch(() => {}); }
finally { if (br) await br.close(); if (app) try { process.kill(-app.pid); } catch { /* đã tắt */ } rmSync(dir, { recursive: true, force: true }); }
console.log(`\n${n - bad} trên ${n} mục đạt`); process.exit(bad ? 1 : 0);
