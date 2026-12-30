// Mô phỏng nghiệp vụ thật trên bản đã build: từng vai trò đăng nhập, lập phiếu, duyệt, ghi sổ, thu chi, kiểm kê bằng giao diện,
// rồi so số liệu trên phần mềm với phép tính độc lập ở doi-chieu.mjs.
//   npm run build && node scripts/kich-ban/chay.mjs [mã kịch bản] [--anh thư-mục] [--json tệp]
import { spawn, spawnSync, execSync } from 'node:child_process';
import { createServer as tcp } from 'node:net';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KICH_BAN } from './du-lieu.mjs';
import * as O from './doi-chieu.mjs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(join(execSync('npm root -g').toString().trim(), 'playwright')); }
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : ''; }, SHOT = arg('--anh'), OUT = arg('--json'), only = process.argv.slice(2).filter((x) => /^KB/.test(x));
const W = 'node_modules/wrangler/bin/wrangler.js', dir = mkdtempSync(join(tmpdir(), 'sfw-kb-')), env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, PASS = 'matkhau-123';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
if (SHOT) mkdirSync(SHOT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), RES = []; let app, br, bad = 0;
const near = (a, b, tol = 0) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= tol : JSON.stringify(a) === JSON.stringify(b));
try {
  const m = spawnSync(process.execPath, [W, 'd1', 'migrations', 'apply', 'sf-warehouse', '--local', '--persist-to', dir], { env, encoding: 'utf8' }); if (m.status) throw new Error(m.stderr);
  const free = () => new Promise((ok) => { const s = tcp().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); }), port = await free(), insp = await free(), site = 'http://127.0.0.1:' + port;
  app = spawn(process.execPath, [W, 'pages', 'dev', '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', String(insp), '--persist-to', dir, '--binding', 'SETUP_KEY=ma-thu'], { env, detached: true, stdio: 'ignore' });
  for (let i = 0; ; i++) { if (await fetch(site + '/api/health').then((r) => r.ok, () => false)) break; if (i > 200) throw new Error('Máy chủ không chạy'); await wait(300); }
  const post = (p, b, cookie) => fetch(site + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(b) }), ok = async (r) => { const t = await r.text(); if (!r.ok) throw new Error(r.url + ' ' + r.status + ' ' + t.slice(0, 300)); return JSON.parse(t); }, ck = (r) => r.headers.get('set-cookie').split(';')[0];
  const root = ck(await post('/api/auth/setup', { setupKey: 'ma-thu', email: 'chu@mau.vn', password: PASS }));
  br = await pw.chromium.launch();

  for (const K of KICH_BAN.filter((k) => !only.length || only.includes(k.code))) {
    console.log('\n== ' + K.code + ' ' + K.name); const today = K.now ? K.now.slice(0, 10) : '2026-12-28';
    const chk = (group, name, got, want, tol) => { const p = near(got, want, tol); if (!p) bad++; RES.push({ kb: K.code, group, name, got, want, ok: p }); if (!p) console.log('  ✗ ' + group + ' · ' + name + '\n     phần mềm ' + JSON.stringify(got) + '\n     tự tính  ' + JSON.stringify(want)); };
    const { id: tid } = await ok(await post('/api/super/tenants', { code: K.code, name: K.name, ownerEmail: 'chu@' + K.code.toLowerCase() + '.vn', password: PASS, mustChange: false, industry: K.biz }, root));
    await ok(await fetch(site + '/api/super/tenants/' + tid, { method: 'PATCH', headers: { 'Content-Type': 'application/json', cookie: root }, body: '{"dataExport":true}' }));
    const errs = [], ctxs = [];
    const open = async (email, x = {}) => { const c = ck(await post('/api/auth/login', { tenant: K.code, email, password: PASS })); const ctx = await br.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true, ...x }); ctxs.push(ctx);
      await ctx.addCookies([{ name: c.split('=')[0], value: c.slice(c.indexOf('=') + 1), url: site }]); await ctx.route(/googleapis|gstatic|cdnjs/, (r) => r.abort()); const pg = await ctx.newPage(); pg.setDefaultTimeout(8000); await pg.clock.install({ time: new Date(K.now || '2026-12-28T09:00:00+07:00') }); await pg.clock.resume?.();
      pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errs.push(m.text()); });
      pg.cookie = c; await pg.goto(site + '/#/dashboard'); await pg.waitForFunction(() => typeof API_READY !== 'undefined' && API_READY && document.querySelector('.nav')); return pg; };
    const flush = async (pg) => { await pg.evaluate(async () => { for (let i = 0; i < 40; i++) { await flushSave(); if (!SAVE_BUSY && !SYNC.diff(S)) break; await new Promise((r) => setTimeout(r, 100)); } }); const e = await pg.evaluate(() => SAVE_ERR); if (e) throw new Error('Không lưu được: ' + e); };
    const fresh = async (pg, hash = 'dashboard') => { await pg.goto('about:blank'); await pg.goto(site + '/#/' + hash); await pg.waitForFunction(() => typeof API_READY !== 'undefined' && API_READY && document.querySelector('.nav')); await wait(150); };
    const run = async (pg, fn, a) => { const r = await pg.evaluate(fn, a); await flush(pg); return r; };
    const seeOn = (pg, hash) => pg.evaluate((h) => { location.hash = '#/' + h; }, hash).then(() => wait(250)); const text = (pg) => pg.evaluate(() => document.querySelector('#page').innerText);
    const shot = async (pg, name) => { if (SHOT) { await pg.evaluate(() => document.querySelectorAll('.toast,.sync-bar').forEach((x) => { x.style.display = 'none'; })); await pg.screenshot({ path: join(SHOT, K.code + '-' + name + '.png'), fullPage: true }); } };

    // 1. Chủ đơn vị khai danh mục, cấu hình, tài khoản
    const chu = await open('chu@' + K.code.toLowerCase() + '.vn');
    await run(chu, (K) => { Object.assign(S.settings, K.settings, { requireApproval: true, printInfo: { name: K.name, tax: '6000000099', address: 'Địa chỉ mẫu', director: 'Giám đốc Mẫu', accountant: 'Kế toán Mẫu', keeper: 'Thủ kho Mẫu' } }); if (!S.categories.includes('Hàng hóa')) S.categories.push('Hàng hóa'); ['Kg', 'Cây', 'Bao', 'Chai', 'Cái', 'Cuộn', 'Gói', 'Thùng', 'Túi'].forEach((u) => { if (!S.units.includes(u)) S.units.push(u); });
      S.warehouses.push(...K.wh.map(([id, name]) => ({ id, code: id, name, status: 'Active', location: 'Địa chỉ mẫu', manager: 'Thủ kho Mẫu' }))); S.products.push(...K.P); S.suppliers.push(...K.S); S.customers.push(...K.K); save(); }, K);
    const roles = { kho: 'Thủ kho', mua: 'Thu mua', ban: 'Kinh doanh', ketoan: 'Kế toán', ql: 'Quản lý', xem: 'Chỉ xem' }, P = {};
    for (const [k, role] of Object.entries(roles)) await ok(await post('/api/accounts', { email: k + '@mau.vn', password: PASS, name: role + ' Mẫu', role, mustChange: false }, chu.cookie));
    for (const k of Object.keys(roles)) P[k] = await open(k + '@mau.vn');

    for (const [k, role] of Object.entries(roles)) chk('Phân quyền', 'đăng nhập đúng vai trò ' + role, await P[k].evaluate(() => [me().role, can('*')]), [role, false]);

    // 2. Nhập phiếu theo vai trò, đi đủ các bước nháp, gửi duyệt, duyệt, ghi sổ
    const E = K.ev.map((e, i) => ({ ...e, i })), ids = {};
    const ret = O.kho(K).ret;
    const make = async (who, kind, list) => { if (!list.length) return; await fresh(P[who]); Object.assign(ids, await run(P[who], ({ kind, list, ids, ret }) => { const out = {}; list.forEach((e) => { const base = { date: e.date, warehouseId: 'K1' }; let d;
      if (kind === 'receipts') d = { ...base, supplierId: e.s, invoiceNo: e.inv || '', bkNo: e.bk || '', lines: e.lines.map(([productId, lot, qty, price, expDate]) => ({ productId, lot, qty, price, expDate, unit: prod(productId).unit })) };
      if (kind === 'costs') { d = { ...base, receiptIds: e.of.map((x) => ids[x]), receiptId: ids[e.of[0]], lines: e.lines.map(([type, amount, method]) => ({ type, amount, method, capitalize: !!COST_TYPES[type].cap, sign: COST_TYPES[type].sign, params: {} })) }; const r = costTarget(S, d); d.lines.forEach((l) => { l.alloc = l.capitalize ? computeAlloc(S, r, l) : {}; }); }
      if (kind === 'outbounds') d = { ...base, outType: 'Sales', customerId: e.c, containerNo: e.cont || '', vatNo: e.vatNo || '', exportInfo: e.ex, lines: e.lines.map(([productId, qty, price]) => ({ productId, qty, price, unit: prod(productId).unit })) };
      if (kind === 'returns') d = { ...base, outboundId: ids[e.of], outboundNo: S.docs.outbounds.find((o) => o.id === ids[e.of]).no, reason: 'Khách trả hàng', lines: e.lines.map(([productId, qty], i) => ({ productId, qty, lot: ret[e.id][i], unit: prod(productId).unit })) };
      const x = createDoc(S, kind, d, me().name); const r = changeStatus(S, kind, x, 'SUBMITTED', { user: me().name }); if (!r.ok) throw new Error(e.id + ' ' + r.messages); out[e.id] = x.id; }); save(); return out; }, { kind, list, ids, ret }));
      for (const [w, to] of [['ql', 'APPROVED'], ['ketoan', 'POSTED']]) { await fresh(P[w]); await run(P[w], ({ kind, list, ids, to }) => { list.forEach((e) => { const d = S.docs[kind].find((x) => x.id === ids[e.id]), r = changeStatus(S, kind, d, to, { user: me().name, confirmed: true }); if (!r.ok) throw new Error(e.id + ' ' + r.messages.join(' ')); }); save(); }, { kind, list, ids, to }); } };
    const get = (t) => E.filter((e) => e.t === t);
    await make('kho', 'receipts', get('mua')); await make('mua', 'costs', get('phi')); await make('ban', 'outbounds', get('ban')); await make('ban', 'returns', get('tra'));
    const upl = async (pg, kind, doc, cat) => { const f = new FormData(); f.append('kind', kind); f.append('doc', doc); f.append('category', cat); f.append('file', new File([PNG], cat + '.png', { type: 'image/png' })); await ok(await fetch(site + '/api/files', { method: 'POST', body: f, headers: { cookie: pg.cookie } })); };
    for (const e of get('mua').filter((x) => x.files)) await upl(P.kho, 'receipts', ids[e.id], 'photo');
    // Thu chi: phiếu đầu tiên bằng tiền mặt lập bằng tay trên hộp thoại, còn lại nhập liền
    const pays = E.filter((e) => e.t === 'thu' || e.t === 'chi'), hand = pays.find((e) => e.how === 'Tiền mặt' && e.t === 'chi'), kt = P.ketoan; await fresh(kt, 'debt/payments');
    await run(kt, ({ pays, ids }) => { pays.forEach((e) => { const type = e.t === 'chi' ? 'PAY' : 'RECEIPT', no = (e.t === 'chi' ? 'PC' : 'PT') + String((S.payments || []).filter((p) => p.type === type).length + 1).padStart(4, '0'); (S.payments = S.payments || []).push({ id: 'PAY' + e.i, no, type, party: e.t === 'chi' ? 'supplier' : 'customer', partyId: e.s || e.c, date: e.date, amount: e.amt, method: e.how, account: '', note: 'Mô phỏng', docIds: e.of.map((x) => ids[x]), status: 'POSTED', createdBy: me().name, createdAt: new Date().toISOString() }); }); commit(); }, { pays: pays.filter((e) => e !== hand), ids });
    { await kt.click('#page [data-act=payNew][data-a=PAY]'); await kt.selectOption('#pyParty', hand.s); await kt.fill('#pyDate', hand.date); for (const x of hand.of) await kt.check('.pyDoc[value="' + ids[x] + '"]'); await kt.fill('#pyAmt', String(hand.amt)); await kt.selectOption('#pyMethod', 'Tiền mặt'); await wait(150);
      const st = Object.entries(O.tienMat(K)).find(([k]) => k === hand.s + ' ' + E.find((e) => e.id === hand.of[0]).date)[1][2], h = await kt.locator('#pyTax').count() ? await kt.locator('#pyTax').innerText() : '';
      chk('Tiền mặt', 'hộp Lập phiếu chi nhắc đúng lúc', st === 'rui' ? /chạm mức 5 triệu/.test(h) : st === 'mien' ? /địa bàn khó khăn/.test(h) : h === '', true);
      if (st === 'rui') { await shot(kt, 'phieu-chi'); await kt.click('[data-act=payBank]'); await wait(100); chk('Tiền mặt', 'nút Đổi sang chuyển khoản', [await kt.inputValue('#pyMethod'), await kt.locator('#pyTax').count()], ['Chuyển khoản', 0]); await kt.selectOption('#pyMethod', 'Tiền mặt'); }
      await kt.click('.modal .btn.p:has-text("Lưu phiếu")'); await flush(kt); }

    // 3. Kế toán nhập số ngoài phần mềm bằng giao diện
    await fresh(kt, 'tax/doanhthu'); await kt.fill('#txOther', String(K.book.other)); await kt.fill('#txPrev', String(K.book.prev)); if (K.now) { await kt.selectOption('[data-ui="tx.y"]', '2026'); await kt.fill('#txOther', String(K.book.other)); await kt.fill('#txPrev', String(K.book.prev)); } await kt.click('[data-act=taxRev]'); await flush(kt);
    if (K.book.q) { await seeOn(kt, 'tax/hoanthue'); await kt.fill('#txCarry', String(K.book.q.carry)); await kt.fill('#txDom', String(K.book.q.dom)); await kt.click('[data-act=taxQ]'); await flush(kt); }

    // 4. So số liệu
    await fresh(kt, 'dashboard'); await kt.waitForFunction(() => window.DOC_FILES && DOC_FILES.has('receipts', 'x') !== null || true); await wait(400);
    const back = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k])), kq = O.kho(K);
    const A = await kt.evaluate(({ y }) => { const R = TAX, U = TAX_UI, lots = {}; allLayers(S).forEach((L) => { if (L.remaining > 1e-6) lots[L.lot] = Math.round(L.remaining * 1000) / 1000; }); const cogs = {}; allAllocs(S).forEach((a) => { cogs[a.outboundId] = (cogs[a.outboundId] || 0) + (a.qty - a.returnedQty) * a.unitCost; });
      return { lots, cogs, value: allLayers(S).reduce((t, L) => t + L.remainingValue, 0), integ: checkIntegrity(S), ncc: Object.fromEntries(S.suppliers.map((s) => [s.id, DEBT.ledgerOf('supplier', s.id).bal])), khach: Object.fromEntries(S.customers.map((c) => [c.id, DEBT.ledgerOf('customer', c.id).bal])),
        cash: Object.fromEntries(R.cashRows(S, U.H(), y + '-01-01', y + '-12-31').filter((r) => r.cash).map((r) => [r.s.id + ' ' + r.date, [r.buy, r.cash, r.st]])), inv: Object.fromEntries(U.invoiceRows('2026-10-01', todayISO()).map((r) => [r.o.id, r.late])), rate: Object.fromEntries(S.docs.outbounds.map((o) => [o.id, R.rateOf(S, U.X(), o)])), months: R.months(S, U.H(), y), rev: U.yearRev(y), prev: U.yearRev(y - 1), bk: BIZ.isTrade() ? [] : U.bkOf('2026-10-01', '2026-12-31').map((r) => [r.s.id, r.it, r.ok + '/' + r.all]), refund: U.refundData('2026-Q4'), late7: R.months(S, U.H(), 2027).reduce((a, b) => a + b, 0) }; }, { y: 2026 });
    const nm = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [back[k] || k, v])), sorted = (o) => Object.fromEntries(Object.entries(o).sort());
    chk('Kho', 'tồn từng LOT', sorted(A.lots), sorted(Object.fromEntries(kq.lots.filter((x) => x.q > 0).map((x) => [x.lot, x.q])))); chk('Kho', 'giá trị tồn (đ)', A.value, Math.round(kq.value), 30);
    const cg = nm(A.cogs); for (const [k, v] of Object.entries(kq.cogs)) chk('Giá vốn', 'giá vốn FIFO phiếu ' + k, Math.round(cg[k] || 0), Math.round(v), 3);
    const cn = O.congNo(K); for (const [k, v] of Object.entries(cn.ncc)) chk('Công nợ', 'phải trả ' + k, A.ncc[k], v); for (const [k, v] of Object.entries(cn.khach)) chk('Công nợ', 'phải thu ' + k, A.khach[k], v);
    chk('Tiền mặt', 'kết quả từng người bán, từng ngày', sorted(A.cash), sorted(O.tienMat(K))); chk('Hóa đơn', 'phiếu thiếu số và số ngày trễ', sorted(nm(A.inv)), sorted(O.hoaDon(K, today)));
    const rt = nm(A.rate); chk('Thuế suất', 'thuế suất dự kiến từng phiếu xuất', sorted(rt), sorted(Object.fromEntries(get('ban').map((e) => [e.id, O.thueSuat(K, e)]))));
    const dt = O.doanhThu(K, 2026); chk('Doanh thu', 'từng tháng năm 2026', A.months, dt); chk('Doanh thu', 'cả năm cộng doanh thu khác', A.rev, dt.reduce((a, b) => a + b, 0) + K.book.other); chk('Doanh thu', 'năm trước theo báo cáo', A.prev, K.book.prev);
    const hx = O.hoanThue(K, kq); if (hx) { chk('Hoàn thuế', 'số giấy tờ và thuế đầu vào từng container', A.refund.L.map((c) => [back[c.o.id], c.ok, c.vatIn, c.rev]), hx.L.map((c) => [c.id, c.n, c.vat, c.rev])); chk('Hoàn thuế', 'theo hồ sơ đã đủ', [A.refund.now.left, A.refund.now.pay, A.refund.now.carry], [hx.now.left, hx.now.pay, hx.now.carry]); chk('Hoàn thuế', 'khi đủ mọi hồ sơ', [A.refund.full.left, A.refund.full.pay, A.refund.full.carry], [hx.full.left, hx.full.pay, hx.full.carry]); }
    if (K.biz === 'fresh') { const pt = (s) => { const b = get('mua').filter((e) => e.s === s.id && ['Nhà vườn', 'Lái cá nhân', 'Thành viên HTX'].includes(s.kind)); if (!b.length) return null; const grow = s.kind !== 'Lái cá nhân', risky = Object.entries(O.tienMat(K)).some(([k, v]) => k.startsWith(s.id + ' ') && v[2] === 'rui'); const g = [/^\d{12}$/.test(s.idNo || ''), !!s.address, ...(grow ? [!!s.landDoc] : []), b.every((e) => e.files), !risky && cn.ncc[s.id] <= 0]; return g.filter(Boolean).length + '/' + g.length; }; chk('Bảng kê 02', 'điểm hồ sơ từng người bán', sorted(Object.fromEntries(A.bk.map((r) => [r[0], r[2]]))), sorted(Object.fromEntries(K.S.map((s) => [s.id, pt(s)]).filter((x) => x[1])))); }

    // 5. Màn hình: số in trên trang phải đúng số đã đối chiếu, không lỗi hiển thị
    const vn = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(n)), pages = ['tax', 'tax/tienmat', 'tax/thuesuat', 'tax/hoadon', 'tax/lich', 'tax/doanhthu', 'tax/quydinh', 'tax/camnang', 'count', 'trace', 'hoso', 'hoso/supplier', 'doisoat'].concat(K.biz === 'fresh' ? ['tax/bangke'] : [], hx ? ['tax/hoanthue'] : []);
    for (const p of pages) { await seeOn(kt, p); if (p === 'tax/doanhthu' && K.now) { await kt.selectOption('[data-ui="tx.y"]', '2026'); } if (p === 'tax/tienmat' && K.now) await kt.selectOption('[data-ui="tx.m"]', '2026-12'); const t = await text(kt); chk('Màn hình', p + ' hiện đủ, không lỗi', /Lỗi hiển thị|undefined|NaN|\[object/.test(t) ? t.match(/.{0,40}(Lỗi hiển thị|undefined|NaN|\[object).{0,40}/)[0] : t.length > 60, true); await shot(kt, p.replace('/', '-')); const wide = await kt.evaluate(() => document.documentElement.scrollWidth - innerWidth); chk('Màn hình', p + ' không tràn ngang', wide <= 1, true);
      if (p === 'tax/tienmat') { const risk = Object.entries(O.tienMat(K)).filter(([k, v]) => v[2] === 'rui' && k.includes(' 2026-12')).reduce((s, [, v]) => s + v[1], 0); chk('Màn hình', 'tổng tiền mặt có rủi ro tháng 12', t.includes(vn(risk) + ' đ'), true); }
      if (p === 'tax/hoanthue') chk('Màn hình', 'số còn thiếu để đủ 300 triệu', t.includes(vn(3e8 - hx.now.left) + ' đ') && t.includes(vn(hx.full.pay) + ' đ'), true); }
    // Trang tổng quan nêu đúng việc
    await seeOn(kt, 'dashboard'); chk('Màn hình', 'Bảng tổng quan mở được', !/Lỗi hiển thị/.test(await text(kt)), true);

    // 6. Số hóa đơn: nhập trên màn hình cho phiếu trễ nhất, kiểm trùng số
    await seeOn(kt, 'tax/hoadon'); const miss = Object.entries(O.hoaDon(K, today)).filter(([, v]) => v !== null).map(([k]) => k), one = miss[0], used = get('ban').find((e) => e.vatNo).vatNo;
    await kt.fill('.txNo[data-id="' + ids[one] + '"]', used); await kt.click('[data-act=taxInv]'); await wait(200); chk('Hóa đơn', 'chặn số hóa đơn đã dùng ở phiếu khác', /đã ghi ở phiếu/.test(await kt.locator('.toast').last().innerText()), true);
    await kt.fill('.txNo[data-id="' + ids[one] + '"]', '1C27M00001'); await kt.click('[data-act=taxInv]'); await flush(kt); await fresh(P.ban); chk('Hóa đơn', 'số vừa ghi có ở máy của kinh doanh, phiếu vẫn đã ghi sổ', await P.ban.evaluate((id) => { const o = S.docs.outbounds.find((x) => x.id === id); return [TAX.vatNoOf(o), o.status]; }, ids[one]), ['1C27M00001', 'POSTED']);

    // 7. Thuế suất: duyệt trước, đến ngày mới đổi
    const p8 = K.P.filter((p) => p.vat === '8%' && !['Phân bón', 'Thuốc bảo vệ thực vật'].includes(p.ptype)).map((p) => p.id);
    if (p8.length) { await seeOn(kt, 'tax/thuesuat'); await kt.click('[data-act=taxVat]'); await kt.click('.modal .btn.p'); await flush(kt); const got = await kt.evaluate((p8) => S.products.filter((p) => p8.includes(p.id)).map((p) => [p.vat, p.vatNext || '', p.vatFrom]), p8);
      chk('Thuế suất', K.now ? 'sau 01/01/2027 đổi ngay sang 10%' : 'duyệt trước, danh mục vẫn 8%', got, p8.map(() => (K.now ? ['10%', '', '2027-01-01'] : ['8%', '10%', '2027-01-01'])));
      if (!K.now) { const c = await kt.context().newPage(); await c.clock.install({ time: new Date('2027-01-01T08:00:00+07:00') }); await c.goto(site + '/#/m/products'); await c.waitForFunction((id) => typeof S !== 'undefined' && S && S.products && (S.products.find((p) => p.id === id) || {}).vat === '10%', p8[0], { timeout: 15000 }).catch(() => {}); await flush(c); chk('Thuế suất', 'mở phần mềm ngày 01/01/2027 thì tự đổi 10%, mặt hàng khác giữ nguyên', await c.evaluate(() => Object.fromEntries(S.products.map((p) => [p.id, p.vat]))), Object.fromEntries(K.P.map((p) => [p.id, p8.includes(p.id) ? '10%' : p.vat])));
        chk('Thuế suất', 'phiếu giao năm 2026 vẫn ra mức cũ sau khi đổi', await c.evaluate((id) => TAX.rateOf(S, TAX_UI.X(), S.docs.outbounds.find((o) => o.id === id)), ids[get('ban').at(-1).id]), O.thueSuat(K, get('ban').at(-1))); await c.close(); } else chk('Thuế suất', 'phiếu giao 30/12/2026 vẫn 8%, giao 04/01/2027 là 10%', await kt.evaluate((a) => a.map((id) => TAX.rateOf(S, TAX_UI.X(), S.docs.outbounds.find((o) => o.id === id))), [ids.X13, ids.X16]), [['8%'], ['10%']]);
    }

    // 8. Kiểm kê và hủy hàng: thủ kho đếm, quản lý duyệt, lập phiếu, duyệt và ghi sổ
    const kho = P.kho; await fresh(kho, 'count'); await kho.click('#page [data-act=ctNew]'); await kho.selectOption('#ctWh', 'K1'); await kho.click('.modal .btn.p'); await kho.waitForSelector('[data-ct]'); await flush(kho);
    const kd = await kho.evaluate(() => ({ id: ROUTE[1], L: S.counts[0].lines.map((l) => [l.lot, l.book, l.cost]) })); chk('Kiểm kê', 'số sổ sách từng LOT', sorted(Object.fromEntries(kd.L.map((l) => [l[0], l[1]]))), sorted(Object.fromEntries(kq.lots.filter((x) => x.q > 0).map((x) => [x.lot, x.q]))));
    const dl = { [K.count.damage[0]]: [-K.count.damage[1], 'hong'], [K.count.loss[0]]: [-K.count.loss[1], K.biz === 'fresh' ? 'hao' : 'mat'] }, un = K.count.wait && kd.L.find((l) => !dl[l[0]]); if (un) dl[un[0]] = [6, 'cho'];
    await kho.click('[data-act=ctGo][data-b=SUBMITTED]'); await wait(200); chk('Kiểm kê', 'chưa đếm thì không gửi duyệt được', await kho.evaluate(() => S.counts[0].status), 'DRAFT');
    for (const [i, [lot, book]] of kd.L.entries()) if (dl[lot]) { await kho.fill('[data-ct="' + i + '.counted"]', String(book + dl[lot][0])); await kho.press('[data-ct="' + i + '.counted"]', 'Tab'); await kho.selectOption('[data-ct="' + i + '.cause"]', dl[lot][1]); }
    await kho.click('[data-act=ctFill]'); await kho.click('.modal .btn.p'); await shot(kho, 'kiem-ke-giai-trinh'); await kho.click('[data-act=ctGo][data-b=SUBMITTED]'); await flush(kho); chk('Kiểm kê', 'thủ kho không thấy nút Duyệt', await kho.locator('[data-act=ctGo][data-b=APPROVED]').count(), 0);
    await fresh(P.ql, 'count/' + kd.id); await P.ql.click('[data-act=ctGo][data-b=APPROVED]'); await flush(P.ql); await fresh(kho, 'count/' + kd.id); await kho.click('[data-act=ctMake]'); await flush(kho);
    const sl = await kho.evaluate(() => { const c = S.counts[0]; return { disp: c.dispId, adj: c.adjId, st: [S.docs.disposals[0].status, S.docs.adjustments[0].status], tong: allLayers(S).reduce((t, L) => t + L.remaining, 0) }; }); chk('Kiểm kê', 'duyệt xong chỉ lập phiếu nháp, tồn chưa đổi', [sl.st, sl.tong], [['DRAFT', 'DRAFT'], kq.lots.reduce((t, x) => t + x.q, 0)]);
    for (const [k, id] of [['disposals', sl.disp], ['adjustments', sl.adj]]) for (const [w, a] of [['kho', 'submit'], ['ql', 'approve'], ['ketoan', 'post']]) { await fresh(P[w], 'doc/' + k + '/' + id); await P[w].click('[data-act=docDo][data-a="' + a + '"]').catch(async () => { throw new Error('Không thấy nút ' + a + ': ' + (await P[w].evaluate(() => [...document.querySelectorAll('[data-act=docDo]')].map((x) => x.dataset.a).join()))); }); await wait(200); while (await P[w].locator('.modal .btn.p').count()) { await P[w].locator('.modal .btn.p').first().click(); await wait(200); } await flush(P[w]); }
    for (const c of ['count', 'value', 'decision', 'record']) await upl(P.kho, 'disposals', sl.disp, c);
    await fresh(kt, 'count/' + kd.id); await wait(500); await shot(kt, 'kiem-ke-xong');
    const af = await kt.evaluate(() => ({ lots: Object.fromEntries(allLayers(S).filter((L) => L.remaining > 1e-6).map((L) => [L.lot, Math.round(L.remaining * 1000) / 1000])), app: [S.counts[0].submittedBy, S.counts[0].approvedBy, S.docs.disposals[0].postedBy, S.docs.disposals[0].approver], rev: TAX_UI.yearRev(2026) }));
    const wantLots = Object.fromEntries(kq.lots.filter((x) => x.q > 0).map((x) => [x.lot, x.q + (dl[x.lot] && dl[x.lot][1] !== 'cho' ? dl[x.lot][0] : 0)])); chk('Kiểm kê', 'tồn sau khi ghi sổ phiếu hủy, phiếu điều chỉnh; LOT chưa rõ giữ nguyên', sorted(af.lots), sorted(wantLots)); chk('Kiểm kê', 'tên người gửi, duyệt, ghi sổ', af.app, ['Thủ kho Mẫu', 'Quản lý Mẫu', 'Kế toán Mẫu', 'Quản lý Mẫu']); chk('Kiểm kê', 'hủy hàng không làm đổi doanh thu', af.rev, A.rev);
    const tp = await text(kt); chk('Kiểm kê', 'đủ bốn giấy tờ thì báo Đã đính kèm', (tp.match(/Đã đính kèm/g) || []).length, 4);
    // Bản in
    for (const [k, id, f] of [['counts', kd.id, 'count'], ['disposals', sl.disp, 'value'], ['disposals', sl.disp, 'decision'], ['disposals', sl.disp, 'record']]) { await kt.click('[data-act=docPdf][data-a=' + k + '][data-c="' + f + '|dl"]'); const [dn] = await Promise.all([kt.waitForEvent('download', { timeout: 20000 }), kt.click('.modal .btn.p')]); if (SHOT) await dn.saveAs(join(SHOT, K.code + '-' + dn.suggestedFilename())); chk('Kiểm kê', 'in ' + f, /\.pdf$/.test(dn.suggestedFilename()), true); await wait(300); }
    await flush(kt);

    // 9. Phân quyền: vai trò không giữ sổ không xem được trang thuế, không ghi được số liệu thuế
    await fresh(P.ban, 'tax/tienmat'); chk('Phân quyền', 'kinh doanh không xem được trang thuế', /không xem được công nợ/.test(await text(P.ban)), true); chk('Phân quyền', 'kinh doanh không có menu Thuế, Kiểm kê', await P.ban.evaluate(() => /Tiền mặt|Kiểm kê/.test(document.querySelector('.nav').textContent)), false);
    chk('Phân quyền', 'kinh doanh không nhận CCCD, số liệu thuế, phiếu kiểm kê từ máy chủ', await P.ban.evaluate(() => [S.suppliers.some((s) => s.idNo || s.landDoc), Object.keys(S.taxBook || {}).length, (S.counts || []).length, (S.payments || []).length]), [false, 0, 0, 0]);
    const h = (c, pg, r) => post('/api/rpc/mi_patch', { p_patch: { up: [r] } }, pg.cookie).then(async (x) => { const t = await x.text(); return x.ok && !/"ok":false/.test(t); }); chk('Phân quyền', 'gửi thẳng lên máy chủ vẫn bị từ chối', [await h('', P.ban, { c: 'taxBook', id: 'rev:2030', r: { other: 1 }, was: [] }), await h('', P.xem, { c: 'counts', id: 'KKX', r: { id: 'KKX', no: 'KK099', status: 'DRAFT', lines: [] }, was: [] })], [false, false]);
    // 10. Tìm kiếm, nút Tạo mới và hướng dẫn trên màn hình: mỗi vai trò chỉ thấy phần được mở
    const find = (pg, L) => pg.evaluate((L) => L.map((q) => SMART_SEARCH.search(q).map((x) => x.t + '|' + JSON.stringify(x.run || {}))), L), toi = (l, x) => l.some((t) => t.includes(x));
    const tu = { '8%': 'tax/thuesuat', 'han nop': 'tax/lich', 'to khai': 'tax/lich', 'so hoa don': 'tax/hoadon', 'tien mat': 'tax/tienmat', 'bien ban huy': '"count"', 'cam nang': 'tax/camnang', 'kiem ke': '"count"', KK001: 'KK001', 'kk:': 'KK001' }, tk = Object.keys(tu);
    for (const p of ['ketoan', 'ql', 'kho', 'ban', 'xem']) await fresh(P[p]);
    const kqt = await find(kt, tk); chk('Tìm kiếm', 'kế toán gõ theo việc ra đúng chỗ', tk.filter((q, i) => !toi(kqt[i], tu[q])), []);
    for (const p of ['kho', 'ban', 'xem']) { const r = (await find(P[p], tk)).flat(), menu = await P[p].evaluate(() => [...document.querySelectorAll('.nav a')].map((a) => a.getAttribute('href').slice(2)).filter((h) => /^(tax|count)/.test(h))); chk('Tìm kiếm', roles[p] + ' chỉ thấy trang thuế, kiểm kê có trên menu của mình', [...new Set(r.map((t) => (/"go":"((?:tax|count)[^"/]*(?:\/[a-z]+)?)"/.exec(t) || [])[1]).filter((h) => h && !menu.includes(h === 'tax/camnang' ? 'tax' : h)))], []); }
    // Menu trái: đủ dòng theo vai trò, mọi trang mở ra đúng dòng và đúng thẻ
    const dong = (pg) => pg.evaluate(() => NAV_SEEN.map((g) => g.h));
    chk('Menu', 'quản trị thấy 16 dòng, chưa bật module thì không có Sản xuất', [(await dong(chu)).length, (await dong(chu)).includes('Sản xuất')], [16, false]); chk('Menu', 'thủ kho không có mục tiền, Thuế, Cài đặt', (await dong(P.kho)).filter((h) => /Công nợ|Thu chi|Thuế|Cài đặt/.test(h)), []);
    chk('Menu', 'mọi trang sáng đúng dòng và thẻ', await chu.evaluate(async () => { const sai = []; for (const g of NAV_SEEN.slice()) for (const [r] of g.i) { location.hash = '#/' + r; await new Promise((k) => setTimeout(k, 30)); const m = [...document.querySelectorAll('.nm.on .nl')].map((x) => x.textContent).join(); if (m !== g.h || (g.i.length > 1 && !document.querySelector('.subs-in a.on[href="#/' + r + '"]'))) sai.push(r); } location.hash = '#/dashboard'; return sai; }), []);
    chk('Tìm kiếm', 'kinh doanh không thấy phiếu kiểm kê', toi((await find(P.ban, ['KK001']))[0], 'KK001'), false);
    chk('Thao tác nhanh', 'Tạo mới có Phiếu kiểm kê cho thủ kho, không có cho kinh doanh', [await P.kho.locator('.qk-menu [data-act=ctNew]').count(), await P.ban.locator('.qk-menu [data-act=ctNew]').count()], [1, 0]);
    await P.kho.evaluate(() => SMART_SEARCH.open('lap phieu kiem ke')); await wait(200); await P.kho.press('.sx-in input', 'Enter'); await wait(300); chk('Thao tác nhanh', 'tìm “lập phiếu kiểm kê” rồi Enter thì mở hộp lập phiếu', await P.kho.locator('.modal #ctWh').count(), 1); await P.kho.evaluate(() => closeModal());
    const bai = (pg) => pg.evaluate(() => Object.entries(SF_TOUR.TOURS).filter(([, t]) => !t.can || t.can()).map(([k]) => k).filter((k) => k === 'count' || k === 'tax')); chk('Hướng dẫn', 'thủ kho có bài kiểm kê, kinh doanh không có', [(await bai(P.kho)).includes('count'), await bai(P.ban)], [true, []]);
    const buoc = async (pg, id) => { const thieu = []; await pg.evaluate((i) => SF_TOUR.start(i), id); const n = await pg.evaluate((i) => SF_TOUR.TOURS[i].steps.length, id); for (let i = 0; i < n; i++) { await pg.waitForFunction((k) => (document.getElementById('tour-card') || { dataset: {} }).dataset.k === k, id + ':' + i + ':true', { timeout: 6000 }).catch(() => thieu.push(i + 1)); await wait(1000); await shot(pg, 'huong-dan-' + id + '-' + (i + 1));
      const cho = await pg.evaluate(([id, i]) => SF_TOUR.TOURS[id].steps[i].wait && typeof SF_TOUR.TOURS[id].steps[i].el === 'string' && SF_TOUR.TOURS[id].steps[i].el, [id, i]); if (await pg.locator('#ctWh').count()) await pg.selectOption('#ctWh', 'K1'); if (cho) await pg.click(cho); else await pg.click('#tour-card [data-tour=next]'); } return thieu; };
    chk('Hướng dẫn', 'đi hết bài thuế, bước nào cũng thấy chỗ cần xem', await buoc(kt, 'tax'), []); chk('Hướng dẫn', 'đi hết bài kiểm kê, bấm được như thật', await buoc(P.kho, 'count'), []); await flush(P.kho);

    // Điện thoại
    if (SHOT) { const ph = await open('ketoan@mau.vn', pw.devices['iPhone 13']); for (const p of ['tax', 'tax/tienmat', 'tax/lich', 'tax/doanhthu', 'count/' + kd.id].concat(hx ? ['tax/hoanthue'] : [])) { await seeOn(ph, p); chk('Màn hình', p.split('/').slice(0, 2).join('/').replace(kd.id, 'phiếu') + ' vừa màn hình điện thoại', await ph.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, true); await shot(ph, 'dt-' + p.replace(/\/.*KK.*/, '').replace('/', '-')); } }
    chk('Màn hình', 'không có lỗi JavaScript', errs, []);
    const m2 = RES.filter((r) => r.kb === K.code); console.log('  ' + m2.filter((r) => r.ok).length + '/' + m2.length + ' điểm đối chiếu khớp'); for (const c of ctxs) await c.close();
  }
} catch (e) { bad++; console.error(e); } finally { if (br) await br.close(); if (app) try { process.kill(-app.pid); } catch { /* đã dừng */ } rmSync(dir, { recursive: true, force: true }); }
if (OUT) writeFileSync(OUT, JSON.stringify(RES, null, 1));
console.log('\n' + RES.filter((r) => r.ok).length + '/' + RES.length + ' điểm khớp'); process.exit(bad ? 1 : 0);
