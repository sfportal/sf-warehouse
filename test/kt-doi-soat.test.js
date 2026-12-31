// Cổng kế toán, phần 6 và 7: Superadmin vào nhanh đơn vị kế toán, đối soát theo tháng, chia giấy tờ công ty.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { moiTruong } from './kt-moi-truong.js';
import { GIAY, thueSuat } from '../functions/_lib/ketoan/doisoat.js';
import { isTrade } from '../functions/_lib/docreq.js';
import MAU from '../functions/_lib/samples/ke-toan-mo-phong.json';

let T, own, nv, A, B, chu, F1, F2, L, visit, v2; const KY = '2026-12', XEM = { headers: { 'X-SF-Xem': '1' } };
const ok = (r, code = 200) => { assert.equal(r.status, code, JSON.stringify(r.body || '').slice(0, 400)); return r.body; };
const S = (c, m, p, body) => T.app(m, '/api/super/ke-toan/' + p, { cookie: c.cookie, body }), D = (m, p, body, c = chu) => T.app(m, '/api/kt/' + p, { cookie: c, body }), K = (c, m, p, body, x) => T.app(m, '/api/ke-toan/' + p, { cookie: c, body, ...x });
const muc = (b, k) => b.muc.find((x) => x.k === k);
const MA = (email) => 'KT' + email.replace(/\W/g, '').toUpperCase();
async function donVi(name, email) { const id = ok(await S(own, 'POST', 'don-vi', { name, code: MA(email), noAudit: true })).id; ok(await S(own, 'POST', 'tai-khoan', { firm_id: id, email, name: 'KT ' + name, password: 'tamthoi123' })); const c = (await K('', 'POST', 'login', { code: MA(email), email, password: 'tamthoi123' })).cookie; ok(await K(c, 'POST', 'mat-khau', { current: 'tamthoi123', next: 'matkhaumoi1' })); return { id, cookie: c }; }
const lienKet = async (firm, tid) => { const id = ok(await S(own, 'POST', 'lien-ket', { firm_id: firm, tenant_id: tid, agreed: true, consent: true, auto_send: true, from_date: '2026-12-01', sla_h: 8, urgent_h: 4, terms: { price_dom: 30000, price_exp: 150000, cap: '', com_kind: 'pt', com_rate: 10, com_min: 3000 } })).id; ok(await S(own, 'POST', 'cong-tac', { tenants: [tid], preset: 'thu' })); return id; };
before(async () => {
  T = await moiTruong(); own = await T.sup('chu@sf.vn', { owner: 1 }); A = await T.tenant('MPA', 'Mô Phỏng A'); B = await T.tenant('DNB', 'Doanh nghiệp B'); await T.pack(A); chu = await T.user(A);
  nv = await T.sup('nv@sf.vn', { perms: ['ketoan', 'enter'], tenants: [B] }); F1 = await donVi('Một', 'a@kt.vn'); F2 = await donVi('Hai', 'b@kt.vn'); L = await lienKet(F1.id, A); await lienKet(F1.id, B);
});

test('đối soát: hai bên cùng một bảng số, cộng tay từ dữ liệu gốc ra đúng', async () => {
  const kt = ok(await K(F1.cookie, 'GET', `doi-soat?lk=${L}&ky=${KY}`)), dn = ok(await D('GET', 'doi-soat?ky=' + KY)), bo = (b) => b.muc.map(({ giay, mark, ...x }) => x); assert.deepEqual(bo(kt), bo(dn)); assert.equal(muc(kt, 'thue').mark, muc(dn, 'thue').mark);
  const tien = (list) => list.reduce((s, d) => s + d.lines.reduce((t, l) => t + Math.round(l.qty * l.price), 0), 0), xk = MAU.docs.outbounds.filter((d) => d.containerNo), ban = MAU.docs.outbounds.filter((d) => !d.containerNo);
  assert.deepEqual(['mua', 'xk', 'ban'].map((k) => [muc(kt, k).n, muc(kt, k).amount]), [[MAU.docs.receipts.length, tien(MAU.docs.receipts)], [xk.length, tien(xk)], [ban.length, tien(ban)]]);
  assert.equal(muc(kt, 'chi').n, 0); assert.equal(muc(kt, 'chi').chua, 2, 'chi phí không tự gửi, kế toán chỉ thấy số lượng'); assert.equal(muc(kt, 'thue').vao, 0);
  ok(await D('POST', 'gui', { docs: MAU.docs.costs.map((d) => ({ kind: 'costs', id: d.id })) })); const s = ok(await K(F1.cookie, 'GET', `doi-soat?lk=${L}&ky=${KY}`)); assert.equal(muc(s, 'chi').chua, 0); assert.equal(muc(s, 'thue').vao, 11200000 + 7680000);
  assert.ok(muc(s, 'thue').lech.some((x) => /12 số/.test(x.t) && x.docs.some((d) => d.no === 'NK011'))); assert.ok(muc(s, 'thue').lech.some((x) => /hóa đơn/.test(x.t) && x.docs.some((d) => d.no === 'XK007')));
  assert.equal(muc(ok(await K(F1.cookie, 'GET', `doi-soat?lk=${L}&ky=2026-11`)), 'mua').n, 0); for (const x of ['2026-13', "2026-12'", 'x']) assert.equal((await K(F1.cookie, 'GET', `doi-soat?lk=${L}&ky=${x}`)).status, 400);
});
test('thuế suất ở máy chủ trùng với quy tắc của phần mềm', () => {
  const window = {}; new Function('window', readFileSync('public/app/taxrule.js', 'utf8'))(window); let n = 0;
  for (const bizType of ['fresh', 'input', 'fmcg']) for (const vat of ['0%', '5%', '8%', '10%', 'KKKNT', '']) for (const ptype of ['', 'Phân bón']) for (const date of ['2026-12-31', '2027-01-01']) for (const tax of ['', '0000000003']) for (const name of ['Cty X', 'Siêu thị Y', 'Bà Tư']) for (const vatFrom of ['', '2027-01-01']) {
    const st = { settings: { bizType }, products: [{ id: 'P', vat, ptype, vatFrom }], customers: [{ id: 'C', tax, name }] }, o = { outType: 'Sales', customerId: 'C', date, lines: [{ productId: 'P' }] };
    assert.deepEqual([thueSuat(st, o, o.lines[0])], window.TAX.rateOf(st, { fresh: !isTrade(st), isExport: () => false }, o), JSON.stringify([bizType, vat, ptype, date, tax, name])); n++;
  }
  assert.ok(n > 400);
});
test('tên giấy tờ công ty trùng với mục Hồ sơ pháp lý', () => { const s = readFileSync('public/app/dossier.js', 'utf8'), C = Object.fromEntries([...s.matchAll(/^ {2}\['(\w+)','company','([^']+)'/gm)].map((m) => [m[1], m[2]])); assert.deepEqual(GIAY, C); });
test('ghi kết quả: còn việc thì hỏi lại, số liệu đổi thì báo, đơn vị khác không đụng được', async () => {
  const b = ok(await K(F1.cookie, 'GET', `doi-soat?lk=${L}&ky=${KY}`)), m = muc(b, 'mua'), body = { lk: L, ky: KY, muc: 'mua', status: 'khop', mark: m.mark };
  assert.equal((await K(F1.cookie, 'POST', 'doi-soat', body)).body.code, 'CONFIRM'); assert.equal((await K(F1.cookie, 'POST', 'doi-soat', { ...body, mark: 'cu', confirm: true })).status, 409); assert.equal((await K(F2.cookie, 'POST', 'doi-soat', { ...body, confirm: true })).status, 404); assert.equal((await K(F2.cookie, 'GET', `doi-soat?lk=${L}`)).body.muc.length, 0);
  for (const x of [{ muc: 'toString' }, { status: 'x' }, { ky: '' }]) assert.equal((await K(F1.cookie, 'POST', 'doi-soat', { ...body, confirm: true, ...x })).status, 400);
  assert.equal((await K(F1.cookie, 'POST', 'doi-soat', { ...body, status: 'lech' })).status, 400, 'lệch phải ghi rõ chỗ lệch'); ok(await K(F1.cookie, 'POST', 'doi-soat', { ...body, confirm: true }));
  let x = muc(ok(await D('GET', 'doi-soat?ky=' + KY)), 'mua').kq; assert.deepEqual([x.status, x.doi], ['khop', false]);
  await T.state(A, (s) => { s.docs.receipts[0].lines[0].price += 1000; }); x = muc(ok(await D('GET', 'doi-soat?ky=' + KY)), 'mua').kq; assert.equal(x.doi, true, 'doanh nghiệp sửa giá thì kết quả cũ không còn hiệu lực');
  assert.equal((await D('POST', 'doi-soat', body)).status, 404, 'doanh nghiệp không tự xác nhận thay kế toán');
  ok(await K(F1.cookie, 'POST', 'doi-soat', { lk: L, ky: KY, muc: 'thue', status: 'lech', note: 'XK007 chưa có hóa đơn', mark: muc(b, 'thue').mark })); assert.ok((await T.all('SELECT title FROM notifications WHERE tenant_id = ?', A)).some((n) => /Thuế còn lệch/.test(n.title)));
});
test('giấy tờ công ty: chỉ giấy đã chia mới xem được, thôi chia là mất ngay', async () => {
  await T.state(A, (s) => { s.dossiers = [{ id: 'HS1', scope: 'company', type: 'dkkd', no: '0000000001' }, { id: 'HS2', scope: 'company', type: 'nhanhieu', no: 'KIN' }, { id: 'HS3', scope: 'supplier', refId: 'S1', type: 'msvt', no: 'X' }]; });
  const tep = async (d) => (await T.run("INSERT INTO attachments (tenant_id, doc_kind, doc_id, name, mime, size, data, created_by, category) VALUES (?, 'dossiers', ?, 'a.pdf', 'application/pdf', 4, ?, 'x', 'other')", A, d, new Uint8Array([37, 80, 68, 70]))).meta.last_row_id, f1 = await tep('HS1'), f2 = await tep('HS2');
  const xem = (c, f, x = XEM) => K(c, 'GET', `tep-cong-ty/${f}?lk=${L}`, null, x), cty = async () => muc(ok(await K(F1.cookie, 'GET', `doi-soat?lk=${L}&ky=${KY}`)), 'cty');
  assert.equal((await cty()).giay.length, 0); assert.equal((await xem(F1.cookie, f1)).status, 404); assert.equal((await D('POST', 'chia-giay', { id: 'HS3', on: true })).status, 404, 'giấy của người bán không chia ở đây');
  ok(await D('POST', 'chia-giay', { id: 'HS1', on: true })); const g = await cty(); assert.deepEqual(g.giay.map((x) => x.id), ['HS1']); assert.ok(!JSON.stringify(g).includes('KIN'));
  assert.equal((await xem(F1.cookie, f1)).status, 200); assert.equal((await xem(F1.cookie, f1, {})).status, 403); assert.equal((await xem(F1.cookie, f2)).status, 404); assert.equal((await xem(F2.cookie, f1)).status, 404);
  const thuKho = await T.user(A, 'U3'); assert.equal((await D('POST', 'chia-giay', { id: 'HS2', on: true }, thuKho)).status, 403); assert.equal((await D('GET', 'doi-soat', null, thuKho)).status, 403);
  ok(await D('POST', 'chia-giay', { id: 'HS1', on: false })); assert.equal((await xem(F1.cookie, f1)).status, 404);
});
test('vào nhanh: đúng quyền mới vào được, có nhật ký, chỉ xem', async () => {
  const kt = await T.sup('chiketoan@sf.vn', { perms: ['ketoan'] }), en = await T.sup('chivao@sf.vn', { perms: ['enter'] });
  for (const c of [kt, en]) assert.equal((await S(c, 'POST', 'vao', { firm_id: F1.id })).status, 403); for (const c of [chu, F1.cookie, '']) assert.equal((await T.app('POST', '/api/super/ke-toan/vao', { cookie: c, body: { firm_id: F1.id } })).status, 401); assert.equal((await S(own, 'POST', 'vao', { firm_id: 999 })).status, 404);
  const r = await S(own, 'POST', 'vao', { firm_id: F1.id }); ok(r); visit = r.cookie; assert.match(r.headers.get('Set-Cookie'), /^sfw_kt=[0-9a-f]{64}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=10800; Secure$/);
  const me = ok(await K(visit, 'GET', 'toi')); assert.equal(me.me.viaSuper, 'chu@sf.vn'); assert.ok(me.me.left > 2.9 * 36e5 && me.me.left <= 3 * 36e5); assert.ok(!('hash' in me.me) && !('sup' in me.me)); assert.equal(me.links.length, 2);
  assert.ok((await T.one("SELECT COUNT(*) AS n FROM kt_log WHERE actor = 'super:chu@sf.vn' AND action = 'Vào nhanh đơn vị kế toán'")).n === 1);
  const it = ok(await K(visit, 'GET', 'viec')).items[0], bo = ok(await K(visit, 'GET', 'bo/' + it.id)); ok(await K(visit, 'GET', 'phi')); ok(await K(visit, 'GET', 'doi-soat'));
  for (const [p, b] of [['xong', { id: it.id, v: bo.bo.v, hash: bo.bo.hash, confirm: true }], ['tra', { id: it.id, v: bo.bo.v, notes: [{ level: 'phai', body: 'x' }] }], ['bieu-phi', { dom: 1 }], ['doi-soat', { lk: L, ky: KY, muc: 'mua', status: '' }], ['mat-khau', { current: 'matkhaumoi1', next: 'matkhaumoi2' }], ['tra-loi/1', { body: 'x' }], ['nho-salefronts/1', {}]]) assert.equal((await K(visit, 'POST', p, b)).status, 403, p);
  assert.equal(ok(await K(visit, 'GET', 'bo/' + it.id)).bo.v, bo.bo.v); assert.equal((await T.app('GET', '/api/kt/toi', { cookie: visit })).status, 401);
});
test('vào nhanh: không đọc được yêu cầu chưa được nhờ xem', async () => {
  const id = ok(await D('POST', 'yeu-cau', { title: 'Chuyện riêng của hai bên', topic: 'Khác', body: 'nội dung kín' })).id, ds = ok(await K(visit, 'GET', 'yeu-cau')); assert.equal(ds.items.length, 1); assert.ok(!JSON.stringify(ds).includes('Chuyện riêng')); assert.equal((await K(visit, 'GET', 'yeu-cau/' + id)).status, 403); assert.equal((await K(visit, 'GET', 'tep-yeu-cau/1?yc=' + id, null, XEM)).status, 403);
  ok(await K(F1.cookie, 'GET', 'yeu-cau/' + id)); ok(await D('POST', 'nho-salefronts/' + id, {})); assert.match(JSON.stringify(ok(await K(visit, 'GET', 'yeu-cau/' + id))), /nội dung kín/);
});
test('vào nhanh: nhân sự chỉ thấy doanh nghiệp được giao, thiếu quyền phí thì không xem phí', async () => {
  v2 = (await S(nv, 'POST', 'vao', { firm_id: F1.id })).cookie; const me = ok(await K(v2, 'GET', 'toi')); assert.deepEqual(me.links.map((l) => l.code), ['DNB']); assert.ok(ok(await K(v2, 'GET', 'viec')).items.every((x) => x.tenant === 'Doanh nghiệp B'));
  const a = ok(await K(F1.cookie, 'GET', 'viec')).items.find((x) => x.tenant === 'Mô Phỏng A'); assert.equal((await K(v2, 'GET', 'bo/' + a.id)).status, 404); assert.equal((await K(v2, 'GET', `doi-soat?lk=${L}`)).status, 404); assert.equal((await K(v2, 'GET', 'phi')).status, 403);
  await T.run("UPDATE super_accounts SET perms = '[\"ketoan\"]' WHERE email = 'nv@sf.vn'"); assert.equal((await K(v2, 'GET', 'toi')).status, 401, 'rút quyền là mất ngay');
});
test('vào nhanh: thoát, hết giờ, khóa đơn vị, Superadmin đăng xuất đều hết hiệu lực', async () => {
  const vao = async () => (await S(own, 'POST', 'vao', { firm_id: F1.id })).cookie, chet = async (c) => assert.equal((await K(c, 'GET', 'toi')).status, 401);
  let c = await vao(); ok(await K(c, 'POST', 'logout', {})); await chet(c); const p = await T.app('GET', '/ke-toan', { cookie: c }); assert.deepEqual([p.status, new URL(p.location).pathname], [302, '/super/ke-toan']); assert.equal(new URL((await T.app('GET', '/ke-toan', {})).location).pathname, '/ke-toan/login');
  c = await vao(); await T.run("UPDATE kt_visits SET expires_at = datetime('now', '-1 minute') WHERE ended_at IS NULL"); await chet(c);
  c = await vao(); ok(await S(own, 'POST', 'don-vi', { id: F1.id, status: 'Locked' })); await chet(c); assert.equal((await S(own, 'POST', 'vao', { firm_id: F1.id })).status, 400); ok(await S(own, 'POST', 'don-vi', { id: F1.id, status: 'Active' }));
  c = await vao(); ok(await K(c, 'GET', 'toi')); await T.run('DELETE FROM super_sessions WHERE token_hash = ?', own.hash); await chet(c);
});
