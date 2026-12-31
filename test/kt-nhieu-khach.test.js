// Cổng kế toán, phần 8 đến 10: nhân sự và giao khách, đơn vị nhiều khách, tin tóm tắt mỗi sáng.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { moiTruong } from './kt-moi-truong.js';
import { chayNhac, cauTomTat } from '../functions/_lib/ketoan/nhac.js';
import { quyenOf } from '../functions/_lib/ketoan/nhansu.js';
import { vnDay } from '../functions/_lib/ketoan/lich.js';

let T, own, F, chu, L = [], P = {}; const KY = '2026-12', XEM = { headers: { 'X-SF-Xem': '1' } }, N = 32;
const ok = (r, code = 200) => { assert.equal(r.status, code, JSON.stringify(r.body || '').slice(0, 400)); return r.body; };
const S = (m, p, body, c = own) => T.app(m, '/api/super/ke-toan/' + p, { cookie: c.cookie, body }), K = (c, m, p, body, x) => T.app(m, '/api/ke-toan/' + p, { cookie: c, body, ...x });
const vao = async (email, pw, code = 'KTMOPHONG') => { const r = await K('', 'POST', 'login', { code, email, password: pw }); return r.status === 200 ? r.cookie : r.status; };
async function nguoi(ten, role, by = chu, perms) { const email = ten + '@kt.vn', r = ok(await K(by, 'POST', 'nhan-su', { name: ten, email, role, perms, password: 'tamthoi123' })), c = await vao(email, 'tamthoi123'); ok(await K(c, 'POST', 'mat-khau', { current: 'tamthoi123', next: 'matkhaumoi1' })); return P[ten] = { id: r.id, c, email }; }
const LK = { auto_send: true, from_date: '2026-12-01', sla_h: 8, urgent_h: 4 }, thay = async (c) => ok(await K(c, 'GET', 'toi')).links.map((l) => l.id).sort((a, b) => a - b);
/** Gọi đến khi mọi khách đã đối chiếu xong, như máy khách làm. */
const den = async (c, p) => { let r, n = 0; do r = ok(await K(c, 'GET', p)); while (r.con && ++n < 40); assert.equal(r.con, 0); return r; };

before(async () => {
  T = await moiTruong(); own = await T.sup('chu@sf.vn', { owner: 1 });
  F = ok(await S('POST', 'don-vi', { name: 'Kế toán Mô Phỏng', code: 'ktmophong', max_staff: 7, noAudit: true })).id; ok(await S('POST', 'tai-khoan', { firm_id: F, email: 'chu@kt.vn', name: 'Chủ', password: 'tamthoi123' }));
  chu = await vao('chu@kt.vn', 'tamthoi123'); ok(await K(chu, 'POST', 'mat-khau', { current: 'tamthoi123', next: 'matkhaumoi1' }));
  const t = []; for (let i = 1; i <= N; i++) t.push(await T.tenant('DN' + i, i < 3 ? 'Trùng tên' : 'Doanh nghiệp ' + i)); await T.pack(t[0]); await T.pack(t[5]);
  assert.equal((await S('POST', 'lien-ket-nhieu', { firm_id: F, ...LK, items: [{ tenant_id: t[0], agreed: true, consent: true }, { tenant_id: t[1], agreed: true }] })).status, 400, 'từng doanh nghiệp phải đủ hai ô');
  assert.equal((await T.one('SELECT COUNT(*) AS n FROM kt_links')).n, 0); ok(await S('POST', 'lien-ket', { firm_id: F, tenant_id: t[0], agreed: true, consent: true, ...LK }));
  const r = ok(await S('POST', 'lien-ket-nhieu', { firm_id: F, ...LK, items: t.map((tenant_id) => ({ tenant_id, agreed: true, consent: true })) })); assert.equal(r.xong.length, N - 1); assert.deepEqual(r.loi.map((x) => x.tenant_id), [t[0]], 'đã liên kết rồi thì báo riêng, các doanh nghiệp khác vẫn xong');
  ok(await S('POST', 'cong-tac', { tenants: t, preset: 'giu', set: { kt: 'bat' } })); L = (await T.all('SELECT id, tenant_id FROM kt_links ORDER BY id'));
});

test('mã đơn vị: bắt buộc, không trùng, sai mã không vào được, đã dùng thì không đổi', async () => {
  assert.equal((await S('POST', 'don-vi', { name: 'X', noAudit: true })).status, 400); for (const code of ['AB', 'CÓ DẤU', 'A B C', "A'--"]) assert.equal((await S('POST', 'don-vi', { name: 'X', code, noAudit: true })).status, 400, code);
  assert.equal((await S('POST', 'don-vi', { name: 'X', code: 'KTMOPHONG', noAudit: true })).status, 409); const f2 = ok(await S('POST', 'don-vi', { name: 'Hai', code: 'KTHAI', noAudit: true })).id;
  assert.equal(await vao('chu@kt.vn', 'matkhaumoi1', 'KTHAI'), 401); assert.equal(await vao('chu@kt.vn', 'matkhaumoi1', ''), 400); assert.equal(typeof await vao('chu@kt.vn', 'matkhaumoi1', ' ktmophong '), 'string');
  assert.equal((await S('POST', 'don-vi', { id: F, name: 'Kế toán Mô Phỏng', code: 'KHAC' })).status, 409); ok(await S('POST', 'don-vi', { id: f2, name: 'Hai', code: 'KTHAI2' })); ok(await S('POST', 'don-vi', { id: F, name: 'Kế toán Mô Phỏng', max_staff: 7 }));
  const me = ok(await K(chu, 'GET', 'toi')).me; assert.deepEqual([me.code, me.vai], ['KTMOPHONG', 'Chủ đơn vị']); assert.ok(!('mine' in me) && !('hash' in me));
});
test('đơn vị một người: khách tự thuộc về người đó, không cần giao', async () => {
  const r = await den(chu, 'khach?ky=' + KY); assert.equal(r.items.length, N); assert.ok(r.items.every((x) => x.pt_ten === 'Chủ')); assert.equal(ok(await T.app('GET', '/api/kt/toi', { cookie: await T.user(L[0].tenant_id) })).dem.nguoi, 'Chủ');
});
test('nhân viên được giao 3 trên 32 khách: không mở được gì của 29 khách còn lại, kể cả gọi thẳng máy chủ', async () => {
  const nv = await nguoi('an', 'soat'), G = L.slice(0, 3).map((l) => l.id); assert.deepEqual(await thay(nv.c), [], 'chưa giao thì chưa thấy khách nào'); assert.equal(ok(await K(nv.c, 'GET', 'viec')).total, 0);
  ok(await K(chu, 'POST', 'giao', { links: G, main: nv.id })); assert.deepEqual(await thay(nv.c), G); assert.equal((await den(nv.c, 'khach')).items.length, 3); assert.equal(ok(await K(nv.c, 'GET', 'viec')).total, 60); assert.equal(ok(await K(nv.c, 'GET', 'doi-soat-tong?ky=' + KY)).items.length, 3);
  const X = L[5], bo = await T.one("SELECT r.id, a.id AS f FROM kt_reviews r JOIN attachments a ON a.tenant_id = r.tenant_id AND a.doc_kind = r.doc_kind AND a.doc_id = r.doc_id WHERE r.link_id = ? LIMIT 1", X.id), dn = await T.user(X.tenant_id), yc = ok(await T.app('POST', '/api/kt/yeu-cau', { cookie: dn, body: { title: 'Kín', topic: 'Khác', body: 'nội dung' } })).id;
  ok(await K(chu, 'GET', 'bo/' + bo.id)); assert.equal((await K(chu, 'GET', `tep/${bo.f}?bo=${bo.id}`, null, XEM)).status, 200);
  for (const [m, p, b] of [['GET', 'bo/' + bo.id], ['GET', `tep/${bo.f}?bo=${bo.id}`], ['GET', 'yeu-cau/' + yc], ['POST', 'tra-loi/' + yc, { body: 'x' }], ['POST', 'nho-salefronts/' + yc, {}], ['GET', `tep-yeu-cau/1?yc=${yc}`], ['GET', `doi-soat?lk=${X.id}&ky=${KY}`], ['GET', `tep-cong-ty/1?lk=${X.id}`], ['POST', 'tra', { id: bo.id, v: 1, notes: [{ body: 'x' }] }], ['POST', 'xong', { id: bo.id, v: 1, hash: 'x' }]]) assert.equal((await K(nv.c, m, p, b, XEM)).status, 404, p);
  for (const p of ['viec?tt=tat_ca&lk=' + X.id, 'yeu-cau?lk=' + X.id, 'viec?tt=tat_ca&nguoi=0', 'yeu-cau']) assert.equal(ok(await K(nv.c, 'GET', p)).total, 0, p); assert.equal(ok(await K(nv.c, 'GET', 'doi-soat-tong?lk=' + X.id)).items.length, 0);
  for (const [m, p, b] of [['GET', 'phi'], ['POST', 'bieu-phi', { dom: 1 }], ['GET', 'nhan-su'], ['POST', 'nhan-su', { name: 'x', email: 'x@x.vn', role: 'soat', password: 'tamthoi123' }], ['POST', 'giao', { links: [G[0]], main: nv.id }], ['POST', 'ban-giao-khach', { from: 1, to: nv.id }], ['POST', 'doi-soat', { lk: G[0], ky: KY, muc: 'mua', status: 'khop' }]]) assert.equal((await K(nv.c, m, p, b)).status, 403, p);
  const b1 = ok(await K(nv.c, 'GET', 'bo/' + ok(await K(nv.c, 'GET', 'viec')).items[0].id)); assert.equal(b1.fee, null, 'không thấy phí'); ok(await K(nv.c, 'POST', 'xong', { id: b1.bo.id, v: b1.bo.v, hash: b1.bo.hash, confirm: true }));
  ok(await K(chu, 'POST', 'giao', { links: [G[2]], main: '' })); assert.deepEqual(await thay(nv.c), G.slice(0, 2), 'bỏ giao là mất ngay'); ok(await K(chu, 'POST', 'giao', { links: [G[2]], main: nv.id }));
});
test('trưởng nhóm giao khách trong số khách của mình; chỉ xem thì không ghi được gì', async () => {
  const tn = await nguoi('thu', 'truong'), x = await nguoi('chi', 'xem'), M = L.slice(3, 9).map((l) => l.id); ok(await K(chu, 'POST', 'giao', { links: M, main: tn.id, phu: [x.id] })); assert.deepEqual(await thay(x.c), M);
  assert.equal((await K(tn.c, 'POST', 'giao', { links: [L[0].id], main: P.an.id })).status, 404); ok(await K(tn.c, 'POST', 'giao', { links: [M[0]], main: P.an.id })); assert.ok((await thay(tn.c)).includes(M[0]), 'giao đi vẫn còn xem được'); assert.ok((await thay(P.an.c)).includes(M[0])); assert.ok((await thay(x.c)).includes(M[0]), 'người phối hợp giữ nguyên');
  assert.equal((await K(tn.c, 'POST', 'nhan-su', { name: 'x', email: 'x@x.vn', role: 'xem', password: 'tamthoi123' })).status, 403); const ds = ok(await K(tn.c, 'GET', 'nhan-su')); assert.ok(!ds.full && !JSON.stringify(ds).includes('@kt.vn')); assert.deepEqual(ds.links.map((l) => l.id).sort((a, b) => a - b), M);
  const id = ok(await K(x.c, 'GET', 'viec')).items[0].id, b = ok(await K(x.c, 'GET', 'bo/' + id)); for (const [p, y] of [['xong', { id, v: b.bo.v, hash: b.bo.hash, confirm: true }], ['tra', { id, v: b.bo.v, notes: [{ body: 'x' }] }], ['tra-loi/1', { body: 'x' }], ['mau', { title: 'a', body: 'b' }]]) assert.equal((await K(x.c, 'POST', p, y)).status, 403, p);
  assert.equal((await K(tn.c, 'POST', 'doi-soat', { lk: M[1], ky: KY, muc: 'chi', status: 'lech', note: 'thiếu', mark: ok(await K(tn.c, 'GET', `doi-soat?lk=${M[1]}&ky=${KY}`)).muc[1].mark })).status, 200);
});
test('quản lý nhân sự: không tự nâng quyền, không chiếm tài khoản nhiều quyền hơn, luôn còn một chủ', async () => {
  const hr = await nguoi('ha', 'soat', chu, ['soat', 'nhansu']); assert.deepEqual(quyenOf('soat', '["bieuphi"]'), ['bieuphi', 'phi']); assert.deepEqual(quyenOf('soat', 'hong{'), ['soat', 'traloi']); assert.deepEqual(quyenOf('la', null), []);
  const U = (c, b) => K(c, 'POST', 'nhan-su', b); assert.equal((await U(hr.c, { name: 'x', email: 'x@x.vn', role: 'chu', password: 'tamthoi123' })).status, 403); assert.equal((await U(hr.c, { name: 'x', email: 'x@x.vn', role: 'xem', perms: ['phi'], password: 'tamthoi123' })).status, 403); assert.equal((await U(hr.c, { id: hr.id, name: 'ha', role: 'truong' })).status, 409);
  const cid = (await T.one("SELECT id FROM kt_accounts WHERE email = 'chu@kt.vn'")).id; for (const id of [cid, P.thu.id, P.an.id]) assert.equal((await K(hr.c, 'POST', 'nhan-su-mk', { id, password: 'chiemdoat1' })).status, 403); assert.equal((await K(hr.c, 'POST', 'nhan-su-khoa', { id: cid, status: 'Locked' })).status, 403);
  assert.equal((await K(chu, 'POST', 'nhan-su-khoa', { id: cid, status: 'Locked' })).status, 409, 'không tự khóa mình'); const c2 = await nguoi('dong', 'chu');
  const two = await Promise.all([K(chu, 'POST', 'nhan-su-khoa', { id: c2.id, status: 'Locked' }), K(c2.c, 'POST', 'nhan-su-khoa', { id: cid, status: 'Locked' })]); assert.ok(two.filter((r) => r.status === 200).length <= 1); assert.ok((await T.one("SELECT COUNT(*) AS n FROM kt_accounts WHERE firm_id = ? AND role = 'chu' AND status = 'Active'", F)).n >= 1, 'hai chủ khóa nhau cùng lúc vẫn còn một chủ');
  await T.run("UPDATE kt_accounts SET status = CASE id WHEN ? THEN 'Active' ELSE 'Locked' END WHERE role = 'chu' AND firm_id = ?", cid, F); chu = await vao('chu@kt.vn', 'matkhaumoi1');
  const f2 = ok(await S('POST', 'don-vi', { name: 'Khác', code: 'KTKHAC', noAudit: true })).id; ok(await S('POST', 'tai-khoan', { firm_id: f2, email: 'chu@khac.vn', name: 'K', password: 'tamthoi123' })); const k = await vao('chu@khac.vn', 'tamthoi123', 'KTKHAC'); ok(await K(k, 'POST', 'mat-khau', { current: 'tamthoi123', next: 'matkhaumoi1' }));
  assert.equal((await K(k, 'POST', 'nhan-su-mk', { id: P.an.id, password: 'chiemdoat1' })).status, 404); assert.equal((await K(k, 'POST', 'giao', { links: [L[0].id], main: '' })).status, 404); assert.equal((await K(k, 'POST', 'nhan-su', { name: 'x', email: 'an@kt.vn', role: 'xem', password: 'tamthoi123' })).status, 409); assert.equal((await K(chu, 'POST', 'giao', { links: [L[0].id], main: (await T.one("SELECT id FROM kt_accounts WHERE email = 'chu@khac.vn'")).id })).status, 400);
});
test('đủ số nhân sự thì không thêm được, bấm dồn cũng không vượt', async () => {
  await T.run("UPDATE kt_firms SET max_staff = (SELECT COUNT(*) + 1 FROM kt_accounts WHERE firm_id = ? AND status = 'Active') WHERE id = ?", F, F); const r = await Promise.all([1, 2, 3].map((i) => K(chu, 'POST', 'nhan-su', { name: 'n' + i, email: `n${i}@kt.vn`, role: 'xem', password: 'tamthoi123' }))); assert.deepEqual(r.map((x) => x.status).sort(), [200, 409, 409]); ok(await S('POST', 'don-vi', { id: F, name: 'Kế toán Mô Phỏng', max_staff: 30 }));
});
test('nghỉ việc: khóa và chuyển hết khách một lần, bị đăng xuất ngay, lịch sử giữ tên cũ', async () => {
  const cu = await thay(P.an.c), nhan = P.thu, truoc = await thay(nhan.c); ok(await K(chu, 'POST', 'nhan-su-khoa', { id: P.an.id, status: 'Locked', to: nhan.id })); assert.equal((await K(P.an.c, 'GET', 'toi')).status, 401); assert.equal(await vao('an@kt.vn', 'matkhaumoi1'), 403);
  assert.deepEqual(await thay(nhan.c), [...new Set([...cu, ...truoc])].sort((a, b) => a - b)); assert.equal((await T.one('SELECT COUNT(*) AS n FROM kt_assign WHERE account_id = ?', P.an.id)).n, 0); for (const id of cu) assert.equal((await T.one('SELECT account_id AS a FROM kt_assign WHERE link_id = ? AND main = 1', id)).a, nhan.id);
  assert.equal(ok(await K(chu, 'GET', 'viec?tt=da_soat')).items[0].approved_by, 'an'); assert.equal(ok(await K(chu, 'GET', 'viec?nguoi=' + nhan.id + '&tt=tat_ca')).total, (await T.one("SELECT COUNT(*) AS n FROM kt_reviews r JOIN kt_assign a ON a.link_id = r.link_id AND a.main = 1 WHERE a.account_id = ?", nhan.id)).n);
  assert.ok((await T.all("SELECT 1 FROM kt_log WHERE action IN ('Thêm nhân sự', 'Giao khách', 'Khóa nhân sự')")).length >= 6); const t = ok(await S('GET', 'tong')); assert.ok(t.extra.giao.some((g) => g.account_id === nhan.id)); assert.equal(t.accounts.find((a) => a.id === nhan.id).role, 'truong');
});
test('Bàn việc: chia trang không mất dòng, lọc theo mã khách, tìm số phiếu, ký tự lạ không phá câu lệnh', async () => {
  const a = await den(chu, 'viec?tt=tat_ca'), all = new Set(); assert.equal(a.total, N * 20); for (let i = 1; i <= Math.ceil(a.total / 50); i++) for (const x of ok(await K(chu, 'GET', 'viec?tt=tat_ca&trang=' + i)).items) all.add(x.id); assert.equal(all.size, N * 20);
  assert.equal(ok(await K(chu, 'GET', 'viec?tt=tat_ca&lk=' + L[1].id)).total, 20, 'hai khách trùng tên không bị gộp'); assert.equal(ok(await K(chu, 'GET', 'viec?tt=tat_ca&q=nk001')).total, N); for (const q of ['%', '_', "'", '\\']) assert.equal(ok(await K(chu, 'GET', 'viec?tt=tat_ca&q=' + encodeURIComponent(q))).total, 0, q);
  assert.equal(ok(await K(chu, 'GET', 'viec?tt=tat_ca&loai=xk&lk=' + L[1].id)).total, (await T.one("SELECT COUNT(*) AS n FROM kt_reviews WHERE link_id = ? AND is_export = 1", L[1].id)).n); assert.equal(ok(await K(chu, 'GET', 'viec?tt=tat_ca&loai=toString&trang=-1')).trang, 1); assert.equal(ok(await K(chu, 'GET', 'viec?trang=999')).items.length > 0, true);
});
test('đối soát tổng khớp với từng khách, đổi số liệu thì tính lại, mục trống là không phát sinh', async () => {
  const A = L[1], xem = async () => (await den(chu, 'doi-soat-tong?ky=' + KY)).items.find((x) => x.id === A.id), mot = async (ky = KY) => ok(await K(chu, 'GET', `doi-soat?lk=${A.id}&ky=${ky}`)); let d = await mot(); assert.deepEqual((await xem()).ds.map((x) => x.st), d.muc.map((m) => m.st));
  ok(await K(chu, 'POST', 'doi-soat', { lk: A.id, ky: KY, muc: 'mua', status: 'khop', mark: d.muc[0].mark, confirm: true })); assert.equal((await xem()).ds[0].st, 'khop'); const q0 = T.DB.queries; await xem(); assert.ok(T.DB.queries - q0 < 25, 'không đổi gì thì không tính lại: ' + (T.DB.queries - q0));
  await T.state(A.tenant_id, (s) => { s.docs.receipts[0].lines[0].price += 500; }); assert.equal((await xem()).ds[0].st, 'doi'); d = await mot('2027-01'); assert.equal(d.muc[0].st, 'khong'); assert.equal(d.muc[5].st, 'chua'); assert.equal((await K(chu, 'POST', 'doi-soat', { lk: A.id, ky: '2027-01', muc: 'mua', status: 'khop', mark: d.muc[0].mark, confirm: true })).status, 409);
  const k = (await den(chu, 'khach?ky=' + KY)).items.find((x) => x.id === A.id); assert.equal(k.ds[0], 'doi'); assert.equal(k.can, 20);
});
test('câu trả lời mẫu: dùng chung trong đơn vị, đơn vị khác không xóa được', async () => {
  ok(await K(chu, 'POST', 'mau', { title: 'Hóa đơn trễ', body: 'Kê khai vào kỳ nhận.' })); const m = ok(await K(P.thu.c, 'GET', 'mau')).items; assert.equal(m.length, 1); const k = await vao('chu@khac.vn', 'matkhaumoi1', 'KTKHAC'); assert.equal(ok(await K(k, 'GET', 'mau')).items.length, 0); ok(await K(k, 'POST', 'mau-xoa', { id: m[0].id })); assert.equal(ok(await K(chu, 'GET', 'mau')).items.length, 1); ok(await K(chu, 'POST', 'mau-xoa', { id: m[0].id })); assert.equal(ok(await K(chu, 'GET', 'mau')).items.length, 0);
});
test('tin mỗi sáng: đúng giờ, đúng khách của từng người, một lần mỗi ngày', async () => {
  const b64 = (n, f) => Buffer.from(Array.from({ length: n }, (_, i) => (i ? 7 : f))).toString('base64url'), may = (x) => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + x, keys: { p256dh: b64(65, 4), auth: b64(16, 1) } });
  assert.equal((await K(chu, 'POST', 'nhac', { ...may('a'), endpoint: 'https://xau.example/x' })).status, 400); ok(await K(chu, 'POST', 'nhac', may('a'))); ok(await K(P.chi.c, 'POST', 'nhac', may('b'))); assert.ok(ok(await K(chu, 'GET', 'nhac')).key);
  const sent = [], gui = async (env, subs) => { sent.push(...subs); return subs.map((s) => ({ status: s.sub.endpoint.endsWith('b') ? 410 : 201 })); }, luc = (h) => Date.parse(`2027-01-04T${h}:05:00+07:00`);
  await chayNhac(T.env, luc('07'), gui); await chayNhac(T.env, luc('13'), gui); await chayNhac(T.env, Date.parse('2027-01-03T08:05:00+07:00'), gui); assert.equal(sent.length, 0, 'ngoài giờ, Chủ nhật'); await Promise.all([chayNhac(T.env, luc('08'), gui), chayNhac(T.env, luc('08'), gui)]); await chayNhac(T.env, luc('09'), gui); assert.equal(sent.length, 2);
  assert.ok(!/Doanh nghiệp \d|Trùng tên/.test(JSON.stringify(sent.map((s) => s.payload)))); const so = (s) => +/Tất cả (\d+)/.exec(s.payload.body)[1]; assert.ok(so(sent.find((s) => s.sub.endpoint.endsWith('b'))) < so(sent.find((s) => s.sub.endpoint.endsWith('a')))); assert.equal((await T.one('SELECT COUNT(*) AS n FROM kt_devices')).n, 1, 'máy đã gỡ thì xóa'); assert.equal(cauTomTat([{ cho: 3 }]), null);
});
test('200 khách: mọi trang mở được, đủ dòng, số truy vấn không tăng theo số khách', async () => {
  const t = []; for (let i = N + 1; i <= 200; i++) t.push(await T.tenant('DN' + i, 'Khách ' + i, { settings: {}, docs: { receipts: [], costs: [], outbounds: [] }, products: [], suppliers: [], customers: [] }));
  for (let i = 0; i < t.length; i += 50) ok(await S('POST', 'lien-ket-nhieu', { firm_id: F, ...LK, items: t.slice(i, i + 50).map((tenant_id) => ({ tenant_id, agreed: true, consent: true })) })); ok(await S('POST', 'cong-tac', { tenants: t, set: { kt: 'bat' } }));
  let max = 0; const dem = async (p) => { const q = T.DB.queries, r = ok(await K(chu, 'GET', p)); max = Math.max(max, T.DB.queries - q); return r; }; let r, n = 0; do r = await dem('khach?ky=' + KY); while (r.con && ++n < 30); assert.equal(r.items.length, 200); assert.equal(r.con, 0); assert.ok(max < 700, 'lần đầu nhiều nhất ' + max);
  for (const p of ['khach', 'viec', 'viec?tt=tat_ca&nguoi=0', 'yeu-cau', 'doi-soat-tong', 'doi-soat', 'phi', 'nhan-su', 'toi']) { await den(chu, 'khach'); const q = T.DB.queries; ok(await K(chu, 'GET', p)); assert.ok(T.DB.queries - q < 40, p + ' ' + (T.DB.queries - q)); }
  assert.ok(vnDay());
});
