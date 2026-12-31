// Cổng kế toán: chạy đúng middleware và API trên SQLite, theo từng tình huống thật giữa Superadmin, doanh nghiệp và đơn vị kế toán.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { moiTruong } from './kt-moi-truong.js';
import { addWorkHours, sqlTime, vnMonth, vnDay, addDays, nextMonth } from '../functions/_lib/ketoan/lich.js';
import { commission, software } from '../functions/_lib/ketoan/tinhphi.js';
import { cfgOf, forApp, fileLock } from '../functions/_lib/ketoan/cauhinh.js';
import MAU from '../functions/_lib/samples/ke-toan-mo-phong.json';

let T, A, B, own, staff, chuA, ktA, khoA, chuB, F1, F2, L, KY = vnMonth();
const S = (c, m, p, body) => T.app(m, '/api/super/ke-toan/' + p, { cookie: c.cookie, body });
const D = (c, m, p, body, x) => T.app(m, '/api/kt/' + p, { cookie: c, body, ...x });
const K = (c, m, p, body, x) => T.app(m, '/api/ke-toan/' + p, { cookie: c, body, ...x });
const ok = (r, code = 200) => { assert.equal(r.status, code, JSON.stringify(r.body || '').slice(0, 400)); return r.body; };
const doc = (no) => { for (const k of ['receipts', 'costs', 'outbounds']) { const d = MAU.docs[k].find((x) => x.no === no); if (d) return { kind: k, id: d.id }; } };
const TERMS = { price_dom: 30000, price_exp: 150000, cap: '', com_kind: 'pt', com_rate: 10, com_min: 3000 };
const MOI = { auto_send: false, from_date: '2026-12-01', sla_h: 8, urgent_h: 4, agreed: true, consent: true };
const MA = (email) => 'KT' + email.replace(/\W/g, '').toUpperCase();
async function donVi(name, email) {
  const id = ok(await S(own, 'POST', 'don-vi', { name, code: MA(email), noAudit: true })).id; ok(await S(own, 'POST', 'tai-khoan', { firm_id: id, email, name: 'Kế toán ' + name, password: 'tamthoi123' }));
  let c = (await K('', 'POST', 'login', { code: MA(email), email, password: 'tamthoi123' })).cookie; ok(await K(c, 'POST', 'mat-khau', { current: 'tamthoi123', next: 'matkhaumoi1' })); return { id, cookie: c, email };
}
const viec = async (tt = '') => ok(await K(F1.cookie, 'GET', 'viec' + (tt && '?tt=' + tt))).items;
const bo = async (no, tt) => { const r = (await viec(tt)).find((x) => x.doc_no === no); assert.ok(r, 'không thấy ' + no); return ok(await K(F1.cookie, 'GET', 'bo/' + r.id)); };
const xong = async (no) => { const x = await bo(no); return K(F1.cookie, 'POST', 'xong', { id: x.bo.id, v: x.bo.v, hash: x.bo.hash, confirm: true }); };

before(async () => {
  T = await moiTruong(); own = await T.sup('chu@sf.vn', { owner: 1 }); A = await T.tenant('MPA', 'Mô Phỏng A'); B = await T.tenant('DNB', 'Doanh nghiệp B'); await T.pack(A); await T.pack(B);
  staff = await T.sup('nv@sf.vn', { perms: ['ketoan'], tenants: [A] }); chuA = await T.user(A); ktA = await T.user(A, 'U2'); khoA = await T.user(A, 'U3'); chuB = await T.user(B);
});

test('tính giờ làm việc, hoa hồng và phí phần mềm', () => {
  const at = (s) => Date.parse(s + '+07:00'), h = (s, n) => new Date(addWorkHours(at(s), n) + 7 * 36e5).toISOString().slice(0, 16);
  assert.equal(h('2027-01-04T08:00:00', 8), '2027-01-04T17:00'); assert.equal(h('2027-01-08T16:00:00', 4), '2027-01-11T11:00'); // chiều thứ Sáu sang thứ Hai
  assert.equal(h('2027-02-03T15:00:00', 8), '2027-02-11T15:00'); // qua Tết
  assert.equal(h('2027-01-09T10:00:00', 1), '2027-01-11T09:00'); assert.equal(h('2027-01-04T11:30:00', 1), '2027-01-04T13:30');
  const fees = [...Array(18).fill({ price: 30000 }), ...Array(4).fill({ price: 150000 })];
  assert.equal(fees.reduce((s, f) => s + f.price, 0), 1140000);
  assert.equal(commission({ com_kind: 'pt', com_rate: 10, com_min: 3000 }, fees), 114000); assert.equal(commission({ com_kind: 'bo', com_rate: 5000 }, fees), 110000); assert.equal(commission({ com_kind: 'thang', com_rate: 100000 }, fees), 100000);
  assert.equal(commission({ com_kind: 'bo', com_rate: 50000 }, [{ price: 30000 }]), 30000, 'không vượt phí'); assert.equal(commission({ com_kind: 'thang', com_rate: 100000 }, []), 0); assert.equal(commission({ com_kind: 'pt', com_rate: 10, com_min: 3000 }, [{ price: 0 }]), 0);
  assert.equal(software({ base: 290000, docs: 50, doc_price: 3000, sku: 200, sku_price: 500 }, { docs: 62, sku: 210 }).total, 290000 + 36000 + 5000);
});

test('chưa bật: ứng dụng nhận đúng dữ liệu như bản cũ, API trả lời "chưa có liên kết"', async () => {
  const r = ok(await T.app('POST', '/api/rpc/mi_get_state', { cookie: chuA, body: {} })); assert.deepEqual(Object.keys(r).sort(), ['account', 'accountLog', 'canExport', 'perms', 'rev', 'scope', 'state', 'superLeft', 'tenant', 'viaSuper']);
  assert.equal((await D(chuA, 'GET', 'soat')).status, 404); assert.equal((await D(chuA, 'POST', 'yeu-cau', { title: 'a', topic: 'Khác' })).status, 404); assert.equal((await D(chuA, 'GET', 'phi')).status, 404);
  assert.deepEqual(ok(await D(chuA, 'GET', 'goi')), { mode: 'mien', soon: null });
  for (const raw of [null, '', 'hong{', '[]', '5', '{"set":{"tep":"la","phi":9}}']) { assert.deepEqual(forApp({ kt: raw }), {}); assert.equal(fileLock(raw), false); assert.equal(cfgOf(raw).phi, 'mien'); }
  const f = ok(await T.app('GET', '/api/files?kind=receipts&doc=MP1', { cookie: chuA })).files; assert.ok(f.length); assert.equal((await T.app('GET', f[0].url + '?dl=1', { cookie: chuA })).status, 200);
});

test('chỉ Superadmin tạo được liên kết, đủ hai ô xác nhận, đúng phạm vi được giao', async () => {
  F1 = await donVi('Mô Phỏng B', 'kt@mophongb.vn'); F2 = await donVi('Đơn vị khác', 'kt@khac.vn');
  const base = { ...MOI, firm_id: F1.id, tenant_id: A, terms: TERMS };
  assert.equal((await S(own, 'POST', 'don-vi', { name: 'X' })).status, 400, 'phải xác nhận không kiểm toán');
  assert.equal((await S(own, 'POST', 'lien-ket', { ...base, consent: false })).status, 400);
  for (const c of [chuA, F1.cookie, '']) assert.equal((await T.app('POST', '/api/super/ke-toan/lien-ket', { cookie: c, body: base })).status, 401);
  for (const p of ['lien-ket', 'lien-ket-trang-thai', 'cong-tac']) { assert.equal((await K(F1.cookie, 'POST', p, base)).status, 404); assert.equal((await D(chuA, 'POST', p, base)).status, 404); }
  assert.equal((await S(staff, 'POST', 'lien-ket', { ...base, tenant_id: B })).status, 404); assert.equal((await S(staff, 'POST', 'lien-ket', base)).status, 403, 'nhân sự không đặt hoa hồng');
  const [r1, r2] = await Promise.all([S(own, 'POST', 'lien-ket', base), S(own, 'POST', 'lien-ket', { ...base, firm_id: F2.id })]);
  assert.deepEqual([r1.status, r2.status].sort(), [200, 409], 'mỗi doanh nghiệp một liên kết');
  L = (await T.one("SELECT id, firm_id FROM kt_links WHERE status = 'Active'")); assert.equal(L.firm_id, F1.id);
  assert.deepEqual(ok(await K(F1.cookie, 'GET', 'toi')).links, [], 'chưa bật công tắc thì chưa thấy khách');
});

test('đổi công tắc: xem trước, báo trước 15 ngày, trả về như cũ', async () => {
  const p = ok(await S(own, 'POST', 'cong-tac', { tenants: [A], preset: 'daydu', dry: true })).items[0]; assert.equal(p.diff.length, 4); assert.equal(p.warn.length, 1);
  assert.equal((await S(own, 'POST', 'cong-tac', { tenants: [A], preset: 'daydu' })).status, 400); assert.equal((await S(staff, 'POST', 'cong-tac', { tenants: [A], preset: 'thu' })).status, 403, 'đổi phí cần quyền phí');
  ok(await S(own, 'POST', 'cong-tac', { tenants: [A], preset: 'thu' })); assert.equal(ok(await K(F1.cookie, 'GET', 'toi')).links.length, 1);
  assert.deepEqual(ok(await T.app('POST', '/api/rpc/mi_get_state', { cookie: chuA, body: {} })).kt, { lk: true, xem: false, tep: 'tai', thu: false, soon: null, mo: null });
  ok(await S(own, 'POST', 'cong-tac', { tenants: [A], preset: 'daydu', from: addDays(vnDay(), 15) })); const cfg = ok(await S(own, 'GET', 'tong')).tenants.find((t) => t.id === A).cfg; assert.equal(cfg.phi, 'tinh'); assert.equal(cfg.soon.set.tep, 'xem');
  ok(await S(own, 'POST', 'tra-ve', { tenant: A })); const back = ok(await S(own, 'GET', 'tong')).tenants.find((t) => t.id === A); assert.equal(back.cfg.soon, null); assert.equal(back.cfg.phi, 'tinh');
  assert.ok((await T.all("SELECT * FROM kt_log WHERE tenant_id = ? AND action LIKE '%công tắc%'", A)).length >= 3); assert.ok(!ok(await T.app('POST', '/api/rpc/mi_get_state', { cookie: chuB, body: {} })).kt, 'doanh nghiệp khác không đổi gì');
  ok(await S(own, 'POST', 'cong-tac', { tenants: [A], preset: 'cophi', consent: true }));
});

test('gửi soát 22 bộ: bấm hai lần không trùng, máy chỉ ra đúng chỗ chưa khớp, che căn cước', async () => {
  const all = ['receipts', 'costs', 'outbounds'].flatMap((k) => MAU.docs[k].map((d) => ({ kind: k, id: d.id }))); assert.equal(all.length, 22);
  assert.equal((await D(khoA, 'POST', 'gui', { docs: all })).status, 403, 'thủ kho không gửi được');
  const [a, b] = await Promise.all([D(ktA, 'POST', 'gui', { docs: all }), D(chuA, 'POST', 'gui', { docs: all })]); assert.equal(ok(a).sent + ok(b).sent, 22); assert.equal((await viec()).length, 22);
  const sai = async (no) => (await bo(no)).checks.filter((x) => !x.ok).map((x) => x.k).sort();
  assert.deepEqual(await sai('NK001'), []); assert.deepEqual(await sai('NK003'), ['tienmat']); assert.deepEqual(await sai('NK004'), ['cccd']); assert.deepEqual(await sai('NK011'), ['cccd']);
  assert.deepEqual(await sai('XK004'), ['phyto']); assert.deepEqual(await sai('XK007'), ['giay', 'hd']); assert.deepEqual(await sai('XK001'), []); assert.deepEqual(await sai('CP001'), []);
  const x = await bo('NK001'), raw = JSON.stringify(x); assert.ok(!raw.includes('000000000101')); assert.equal(x.doc.party.idNo, '••••••••0101'); assert.ok(!/giaVon|cost|derived/i.test(raw)); assert.equal(x.doc.amount, 577600000); assert.equal(x.fee.price, 30000); assert.equal((await bo('XK001')).fee.price, 150000);
});

test('tệp trong cổng chỉ xem, không mở thẳng được, không xem được tệp của bộ khác', async () => {
  const x = await bo('NK001'), h = { headers: { 'X-SF-Xem': '1' } }, u = `tep/${x.files[0].id}?bo=${x.bo.id}`;
  assert.equal((await K(F1.cookie, 'GET', u)).status, 403); const r = await K(F1.cookie, 'GET', u, null, h); assert.equal(r.status, 200); assert.equal(r.headers.get('Content-Disposition'), 'inline'); assert.equal(String.fromCharCode(...r.bytes.slice(0, 4)), '%PDF');
  const other = await T.one('SELECT id FROM attachments WHERE tenant_id = ? LIMIT 1', B), y = await bo('NK002'); assert.equal((await K(F1.cookie, 'GET', `tep/${other.id}?bo=${x.bo.id}`, null, h)).status, 404); assert.equal((await K(F1.cookie, 'GET', `tep/${y.files[0].id}?bo=${x.bo.id}`, null, h)).status, 404);
});

test('trả lại, doanh nghiệp bổ sung, soát lại; phí chỉ ghi một lần', async () => {
  const x = await bo('NK004'), id = x.bo.id;
  assert.equal((await K(F1.cookie, 'POST', 'tra', { id, v: x.bo.v, notes: [{ level: 'nen', body: 'Nên ghi rõ hơn' }] })).status, 400, 'phải có ít nhất một việc phải sửa');
  ok(await K(F1.cookie, 'POST', 'tra', { id, v: x.bo.v, notes: [{ level: 'phai', rule: 'cccd', body: 'Căn cước thiếu số' }, { level: 'phai', cat: 'invoice', body: 'Bảng kê 6.150 kg, phiếu 6.510 kg' }, { level: 'nen', body: 'Nên ghi diện tích' }] }));
  assert.equal((await K(F1.cookie, 'POST', 'xong', { id, v: x.bo.v, hash: x.bo.hash, confirm: true })).status, 409, 'bản cũ không ghi đè');
  const notes = ok(await D(ktA, 'GET', 'soat')).notes.filter((n) => n.review_id === id); assert.equal(notes.length, 3);
  assert.equal((await D(chuB, 'POST', 'xu-ly', { id: notes[0].id, reply: 'x' })).status, 404); assert.equal((await D(ktA, 'POST', 'xu-ly', { id: notes[0].id, reply: '' })).status, 400);
  assert.equal(ok(await D(ktA, 'POST', 'xu-ly', { id: notes[0].id, reply: 'Đã sửa' })).back, false); const [a, b] = await Promise.all([0, 1].map(() => D(ktA, 'POST', 'xu-ly', { id: notes[1].id, reply: 'Đã lập lại bảng kê' }))); assert.ok(ok(a).back !== ok(b).back);
  const y = await bo('NK004'); assert.equal(y.bo.redo, 'tra_loi'); assert.equal(y.notes.filter((n) => n.status === 'mo').length, 1, 'việc nên sửa không chặn'); assert.ok(y.checks.find((c) => c.k === 'cccd').answered);
  const need = await K(F1.cookie, 'POST', 'xong', { id, v: y.bo.v, hash: y.bo.hash }); assert.equal(need.status, 409); assert.equal(need.body.code, 'CONFIRM');
  const go = () => K(F1.cookie, 'POST', 'xong', { id, v: y.bo.v, hash: y.bo.hash, confirm: true }), two = await Promise.all([go(), go()]); assert.deepEqual(two.map((r) => r.status).sort(), [200, 409], 'hai người cùng bấm');
  assert.equal((await T.one('SELECT COUNT(*) AS n FROM kt_fees WHERE review_id = ?', id)).n, 1);
  // Sửa phiếu sau khi đã soát: quay lại chờ soát, không tính thêm phí
  await T.state(A, (s) => { s.docs.receipts.find((d) => d.no === 'NK004').lines[0].qty = 6150; }); const z = await bo('NK004'); assert.equal(z.bo.redo, 'sua'); assert.equal(z.fee.mode, 'da_ghi'); ok(await xong('NK004')); assert.equal((await T.one('SELECT COUNT(*) AS n FROM kt_fees WHERE review_id = ?', id)).n, 1);
  // Đổi ghi chú, thêm ảnh hàng: không phải soát lại
  await T.state(A, (s) => { s.docs.receipts.find((d) => d.no === 'NK004').note = 'ghi chú khác'; }); await T.run("INSERT INTO attachments (tenant_id, doc_kind, doc_id, name, mime, size, data, category) VALUES (?, 'receipts', 'x', 'a', 'image/png', 1, x'00', 'photo')", A); assert.ok(!(await viec()).some((v) => v.doc_no === 'NK004'));
});

test('soát trước giờ xe chạy, ghi sổ xong thì soát sau, một lần phí; phiếu hủy rời hàng chờ', async () => {
  await T.state(A, (s) => { const o = structuredClone(s.docs.outbounds.find((d) => d.no === 'XK004')); Object.assign(o, { id: 'TR1', no: 'XK009', status: 'SUBMITTED', date: '2026-12-30' }); s.docs.outbounds.push(o, { ...structuredClone(o), id: 'TR2', no: 'XK010' }); });
  const depart = new Date(Date.now() + 5 * 36e5).toISOString(); assert.equal((await D(ktA, 'POST', 'gui', { docs: [{ kind: 'outbounds', id: 'TR1' }], depart: '2020-01-01T00:00:00Z' })).status, 400);
  assert.equal(ok(await D(ktA, 'POST', 'gui', { docs: [{ kind: 'outbounds', id: 'TR1' }, { kind: 'outbounds', id: 'TR2' }], depart })).sent, 2);
  const x = await bo('XK009'); assert.equal(x.bo.flow, 'truoc'); assert.equal(x.bo.due_at, sqlTime(Date.parse(depart))); assert.ok(!x.checks.some((c) => c.k === 'hd'), 'chưa đòi hóa đơn GTGT'); ok(await xong('XK009'));
  await T.state(A, (s) => { s.docs.outbounds.find((d) => d.id === 'TR1').status = 'POSTED'; s.docs.outbounds.find((d) => d.id === 'TR2').status = 'CANCELLED'; });
  const y = await bo('XK009'); assert.equal(y.bo.flow, 'sau'); assert.equal(y.bo.redo, 'sau'); assert.ok(!(await viec()).some((v) => v.doc_no === 'XK010')); ok(await xong('XK009'));
  assert.equal((await T.one("SELECT COUNT(*) AS n FROM kt_fees WHERE doc_no = 'XK009'")).n, 1); const f = await T.one("SELECT id FROM kt_fees WHERE doc_no = 'XK009'"); ok(await S(own, 'POST', 'bo-phi', { id: f.id, reason: 'Bộ thử, không tính' }));
  await T.state(A, (s) => { s.docs.outbounds.find((d) => d.id === 'TR1').status = 'CANCELLED'; }); await viec(); assert.equal((await T.one("SELECT gone FROM kt_reviews WHERE doc_no = 'XK009'")).gone, 1);
});

test('soát hết 22 bộ: phí 1.140.000 đ, hoa hồng 114.000 đ, bảng kê và khoản thu không ghi trùng', async () => {
  for (const v of await viec()) ok(await xong(v.doc_no)); assert.equal((await viec()).length, 0);
  const p = ok(await D(chuA, 'GET', 'phi')); assert.equal(p.fees.filter((f) => !f.void).length, 22); assert.equal(p.sum, 1140000); assert.ok(!/com_|hoa hồng|hh/i.test(JSON.stringify(p)), 'doanh nghiệp không thấy hoa hồng');
  const m = ok(await S(own, 'GET', 'phi?ky=' + KY)).thang[0]; assert.equal(m.thu.phi, 1140000); assert.equal(m.thu.hh, 114000); assert.equal(ok(await K(F1.cookie, 'GET', 'phi')).thang[0].thu.hh, 114000);
  // đối chiếu độc lập: cộng thẳng trong database
  assert.equal((await T.one("SELECT SUM(MAX(CAST(ROUND(price * 0.1) AS INTEGER), 3000)) AS s FROM kt_fees WHERE void = 0")).s, 114000);
  assert.equal((await S(own, 'POST', 'chot', { ky: KY, firm: F1.id })).status, 400, 'chưa tới ngày chốt'); assert.equal((await S(staff, 'POST', 'chot', { ky: KY, firm: F1.id })).status, 403);
  const old = nextMonth(KY, -2); await T.run('UPDATE kt_fees SET period = ?', old); await T.run('UPDATE kt_terms SET from_period = ?', old);
  const two = await Promise.all([0, 1].map(() => S(own, 'POST', 'chot', { ky: old, firm: F1.id }))); assert.deepEqual(two.map((r) => r.status).sort(), [200, 409]);
  const s = ok(await K(F1.cookie, 'GET', 'phi?ky=' + old)).bangKe[0]; assert.equal(s.amount, 114000); assert.ok(s.due_on >= addDays(vnDay(), 10), 'chốt trễ vẫn đủ 10 ngày để trả'); assert.equal(ok(await K(F2.cookie, 'GET', 'phi?ky=' + old)).bangKe.length, 0);
  assert.equal((await S(own, 'POST', 'bo-phi', { id: 1, reason: 'muộn' })).status, 409, 'đã chốt thì không sửa');
  assert.equal((await S(own, 'POST', 'thu', { id: s.id, amount: 14000.5, ref: 'FT1' })).status, 400); const pay = await Promise.all([0, 1].map(() => S(own, 'POST', 'thu', { id: s.id, amount: 14000, ref: 'ft 001' }))); assert.deepEqual(pay.map((r) => r.status).sort(), [200, 409]);
  await T.run('UPDATE kt_statements SET due_on = ?', addDays(vnDay(), -5)); assert.equal(ok(await D(chuA, 'GET', 'soat')).stop, ''); await T.run('UPDATE kt_statements SET due_on = ?', addDays(vnDay(), -7)); assert.match(ok(await D(chuA, 'GET', 'soat')).stop, /tạm ngừng nhận bộ mới/);
  await T.state(A, (x) => { x.docs.receipts.push({ ...structuredClone(x.docs.receipts[0]), id: 'M1', no: 'NK013' }); }); assert.equal((await D(ktA, 'POST', 'gui', { docs: [{ kind: 'receipts', id: 'M1' }] })).status, 409);
  ok(await S(own, 'POST', 'thu', { id: s.id, amount: 100000, ref: 'FT002' })); assert.equal(ok(await D(ktA, 'POST', 'gui', { docs: [{ kind: 'receipts', id: 'M1' }] })).sent, 1);
});

test('giá mới từ tháng sau; trần phí mỗi tháng chặn đúng', async () => {
  await T.run('DELETE FROM kt_terms'); const e = { id: L.id, from_date: MOI.from_date, sla_h: 8, urgent_h: 4 }; ok(await S(own, 'POST', 'lien-ket', { ...e, terms: { ...TERMS, cap: 50000 } })); ok(await xong('NK013'));
  assert.equal((await S(own, 'POST', 'lien-ket', { ...e, terms: { ...TERMS, price_dom: 40000, from_period: KY } })).status, 400, 'tháng đã có phí thì không đổi giá'); ok(await S(own, 'POST', 'lien-ket', { ...e, terms: { ...TERMS, price_dom: 40000, cap: 50000 } })); assert.ok(await T.one('SELECT 1 FROM kt_terms WHERE from_period = ?', nextMonth(KY)));
  await T.state(A, (x) => { for (const i of [2, 3]) x.docs.receipts.push({ ...structuredClone(x.docs.receipts[0]), id: 'M' + i, no: 'NK01' + (2 + i) }); }); ok(await D(ktA, 'POST', 'gui', { docs: [{ kind: 'receipts', id: 'M2' }, { kind: 'receipts', id: 'M3' }] })); ok(await xong('NK014')); ok(await xong('NK015'));
  assert.deepEqual((await T.all("SELECT price FROM kt_fees WHERE period = ? ORDER BY id", KY)).map((x) => x.price), [30000, 20000, 0]);
});

test('yêu cầu hỗ trợ: tạo, trả lời, tự đóng, mở lại, nội dung chỉ mở cho Salefronts khi được nhờ', async () => {
  const key = 'k'.repeat(20), body = { title: 'Hóa đơn 0000301 lập ngày 11/12 có trễ không?', topic: 'Hóa đơn', body: 'Hàng thông quan ngày 05/12.', key, doc_kind: 'outbounds', doc_id: doc('XK001').id };
  assert.equal((await D(khoA, 'POST', 'yeu-cau', body)).status, 403); assert.equal((await D(ktA, 'POST', 'yeu-cau', { ...body, title: 'x'.repeat(121) })).status, 400); assert.equal((await D(ktA, 'POST', 'yeu-cau', { ...body, title: ' ' })).status, 400);
  const [a, b] = await Promise.all([0, 1].map(() => D(ktA, 'POST', 'yeu-cau', body))); const id = ok(a).id; assert.equal(ok(b).id, id); assert.equal((await T.one('SELECT COUNT(*) AS n FROM kt_messages')).n, 1);
  assert.equal((await K(F2.cookie, 'GET', 'yeu-cau/' + id)).status, 404); assert.equal((await D(chuB, 'GET', 'yeu-cau/' + id)).status, 404); assert.equal((await K(F2.cookie, 'POST', 'tra-loi/' + id, { body: 'x' })).status, 404);
  const t = ok(await K(F1.cookie, 'GET', 'yeu-cau')).items[0]; assert.equal(t.doc_no, 'XK001'); assert.ok(t.due_at > sqlTime(Date.now()));
  const sup = ok(await S(own, 'GET', 'yeu-cau')).items[0]; assert.equal(sup.title, null); assert.equal(sup.topic, 'Hóa đơn'); assert.equal((await S(own, 'GET', 'yeu-cau/' + id)).status, 403);
  const fees = (await T.one('SELECT COUNT(*) AS n FROM kt_fees')).n; ok(await K(F1.cookie, 'POST', 'tra-loi/' + id, { body: 'Hóa đơn phải lập chậm nhất ngày làm việc tiếp theo sau thông quan.' })); assert.equal((await T.one('SELECT status FROM kt_tickets WHERE id = ?', id)).status, 'doanh_nghiep'); assert.equal((await T.one('SELECT COUNT(*) AS n FROM kt_fees')).n, fees);
  assert.ok((await T.all("SELECT * FROM notifications WHERE tenant_id = ? AND doc_id = ?", A, 'ketoan.yc.' + id)).length, 'có báo cho doanh nghiệp'); assert.equal(ok(await D(ktA, 'GET', 'toi')).dem.yc, 1);
  await T.run("UPDATE kt_tickets SET close_at = datetime('now', '-1 minute') WHERE id = ?", id); assert.equal(ok(await D(ktA, 'GET', 'yeu-cau')).items[0].status, 'xong'); assert.equal((await K(F1.cookie, 'POST', 'tra-loi/' + id, { body: 'x' })).status, 409);
  ok(await D(ktA, 'POST', 'mo-lai/' + id, {})); ok(await D(ktA, 'POST', 'dong/' + id, {})); await T.run("UPDATE kt_tickets SET closed_at = datetime('now', '-8 days') WHERE id = ?", id); assert.equal((await D(ktA, 'POST', 'mo-lai/' + id, {})).status, 409);
  await T.run("UPDATE kt_tickets SET closed_at = datetime('now') WHERE id = ?", id); ok(await D(ktA, 'POST', 'mo-lai/' + id, {})); ok(await K(F1.cookie, 'POST', 'nho-salefronts/' + id, {})); assert.equal(ok(await S(own, 'GET', 'yeu-cau/' + id)).tin.length, 2); assert.ok(await T.one("SELECT 1 FROM kt_log WHERE action = 'Xem nội dung yêu cầu'"));
  const form = new FormData(); form.append('body', ''); form.append('file', new File([new Uint8Array([0xff, 0xd8, 0xff, 1])], '../a.jpg')); ok(await T.app('POST', '/api/kt/tra-loi/' + id, { cookie: ktA, form })); const bad = new FormData(); bad.append('file', new File(['<script>'], 'a.pdf')); assert.equal((await T.app('POST', '/api/kt/tra-loi/' + id, { cookie: ktA, form: bad })).status, 400);
  const m = (await T.one('SELECT id, file_name FROM kt_messages WHERE file_name IS NOT NULL')); assert.equal(m.file_name, '.._a.jpg'); assert.equal((await K(F1.cookie, 'GET', `tep-yeu-cau/${m.id}?yc=${id}`, null, { headers: { 'X-SF-Xem': '1' } })).status, 200); assert.equal((await K(F2.cookie, 'GET', `tep-yeu-cau/${m.id}?yc=${id}`, null, { headers: { 'X-SF-Xem': '1' } })).status, 404);
});

test('tệp chỉ xem: chặn tải mọi vai trò, xuất bảng cơ bản, bàn giao 72 giờ rồi tự khóa', async () => {
  await T.run("INSERT INTO tenant_integrations (tenant_id, kind, config) VALUES (?, 'data_export', 'on')", A); const st = async (c) => ok(await T.app('POST', '/api/rpc/mi_get_state', { cookie: c, body: {} })); assert.equal((await st(chuA)).canExport, true);
  ok(await S(own, 'POST', 'cong-tac', { tenants: [A], set: { tep: 'xem' }, consent: true })); const v = await st(chuA); assert.equal(v.canExport, false); assert.equal(v.kt.xem, true);
  const h = { headers: { 'X-SF-Xem': '1' } }; for (const c of [chuA, ktA]) { const f = ok(await T.app('GET', '/api/files?kind=receipts&doc=MP1', { cookie: c })).files[0].url; assert.equal((await T.app('GET', f, { cookie: c })).status, 403); assert.equal((await T.app('GET', f + '?dl=1', { cookie: c, ...h })).status, 403); assert.equal((await T.app('GET', f, { cookie: c, ...h })).status, 200); }
  const x = ok(await D(ktA, 'GET', 'xuat?ky=2026-12')); assert.deepEqual(x.head, ['Ngày', 'Số phiếu', 'Loại phiếu', 'Đối tác', 'Tổng tiền']); assert.ok(x.rows.length >= 22); assert.equal(x.rows.find((r) => r[1] === 'XK001')[4], 1964610000); assert.ok(!/SR-A|lot/i.test(JSON.stringify(x))); assert.equal((await D(ktA, 'GET', 'xuat?ky=2026')).status, 400); assert.equal((await D(khoA, 'GET', 'xuat?ky=2026-12')).status, 403);
  for (let i = 0; i < 101; i++) await T.run("INSERT INTO kt_views (tenant_id, side, who, file_id) VALUES (?, 'dn', 'soi@a.vn', ?)", A, 9000 + i);
  assert.equal((await D(ktA, 'POST', 'ban-giao', { reason: 'Khác' })).status, 403); const ask = { reason: 'Cơ quan thuế hoặc cơ quan nhà nước yêu cầu' }, two = await Promise.all([0, 1].map(() => D(chuA, 'POST', 'ban-giao', ask))); assert.deepEqual(two.map((r) => r.status).sort(), [200, 409]);
  const id = ok(await S(own, 'GET', 'ban-giao')).items[0].id; assert.equal((await S(staff, 'POST', 'ban-giao', { id, ok: true })).status, 403); assert.equal((await S(own, 'POST', 'ban-giao', { id, ok: false, answer: 'không' })).status, 409, 'không từ chối yêu cầu của cơ quan thuế'); ok(await S(own, 'POST', 'ban-giao', { id, ok: true }));
  const f = ok(await T.app('GET', '/api/files?kind=receipts&doc=MP1', { cookie: chuA })).files[0].url; assert.equal((await T.app('GET', f + '?dl=1', { cookie: chuA })).status, 200); assert.equal((await st(chuA)).canExport, true);
  const raw = JSON.parse((await T.one("SELECT config FROM tenant_integrations WHERE kind = 'ketoan' AND tenant_id = ?", A)).config); await T.run("UPDATE tenant_integrations SET config = ? WHERE kind = 'ketoan' AND tenant_id = ?", JSON.stringify({ ...raw, mo: new Date(Date.now() - 1000).toISOString() }), A); assert.equal((await T.app('GET', f + '?dl=1', { cookie: chuA })).status, 403, 'hết 72 giờ tự khóa');
});

test('hai đơn vị, hai doanh nghiệp: không lẫn dữ liệu; phiên bên này không dùng được bên kia', async () => {
  ok(await S(own, 'POST', 'lien-ket', { ...MOI, firm_id: F2.id, tenant_id: B, auto_send: true, terms: TERMS })); ok(await S(own, 'POST', 'cong-tac', { tenants: [B], preset: 'thu' }));
  const v = ok(await K(F2.cookie, 'GET', 'viec')).items; assert.equal(v.length, 20, 'tự gửi phiếu nhập và phiếu xuất bán đã ghi sổ'); assert.ok(v.every((x) => x.tenant === 'Doanh nghiệp B')); assert.equal((await K(F1.cookie, 'GET', 'bo/' + v[0].id)).status, 404); assert.equal((await K(F1.cookie, 'POST', 'tra', { id: v[0].id, v: 1, notes: [{ body: 'x' }] })).status, 404);
  assert.equal((await K(chuA, 'GET', 'viec')).status, 401); assert.equal((await D(F1.cookie, 'GET', 'soat')).status, 401); assert.equal((await S({ cookie: F1.cookie }, 'GET', 'tong')).status, 401); assert.equal((await K(own.cookie, 'GET', 'viec')).status, 401);
  for (const p of ['/api//ke-toan/viec', '/api/%6be-toan/viec']) assert.notEqual((await T.app('GET', p, { cookie: chuA })).status, 200); assert.equal((await T.app('GET', '/ke-toan', { cookie: chuA })).location, 'https://kho.example/ke-toan/login'); assert.equal((await T.app('POST', '/api/ke-toan/tra', { cookie: F1.cookie, body: {}, headers: { Origin: 'https://xau.example' } })).status, 403);
  const tong = ok(await S(staff, 'GET', 'tong')); assert.deepEqual(tong.tenants.map((t) => t.id), [A]); assert.ok(tong.links.every((l) => l.tenant_id === A));
});

test('Superadmin vào nhanh chỉ xem; tạm dừng, tắt công tắc, khóa tài khoản có hiệu lực ngay', async () => {
  const via = await T.user(A, null, 'chu@sf.vn', own.hash); ok(await D(via, 'GET', 'soat')); assert.equal((await D(via, 'POST', 'gui', { docs: [doc('NK001')] })).status, 403);
  const x = (await viec('da_soat'))[0]; ok(await S(own, 'POST', 'lien-ket-trang-thai', { id: L.id, status: 'Paused' })); assert.equal((await K(F1.cookie, 'GET', 'bo/' + x.id)).status, 404); assert.deepEqual(ok(await K(F1.cookie, 'GET', 'yeu-cau')).items, []); assert.ok(ok(await D(ktA, 'GET', 'yeu-cau')).items.length, 'doanh nghiệp vẫn đọc được yêu cầu cũ'); assert.equal((await D(ktA, 'POST', 'yeu-cau', { title: 'a', topic: 'Khác' })).status, 409);
  ok(await S(own, 'POST', 'lien-ket-trang-thai', { id: L.id, status: 'Active' })); ok(await K(F1.cookie, 'GET', 'bo/' + x.id)); ok(await S(own, 'POST', 'cau-dao', { off: true })); assert.equal((await K(F1.cookie, 'GET', 'bo/' + x.id)).status, 404); assert.ok(!ok(await T.app('POST', '/api/rpc/mi_get_state', { cookie: chuA, body: {} })).kt); assert.equal((await S(staff, 'POST', 'cau-dao', { off: false })).status, 403);
  ok(await S(own, 'POST', 'cau-dao', { off: false })); ok(await K(F1.cookie, 'GET', 'bo/' + x.id)); ok(await S(own, 'POST', 'don-vi', { id: F1.id, status: 'Locked' })); assert.equal((await K(F1.cookie, 'GET', 'viec')).status, 401); assert.equal((await K('', 'POST', 'login', { code: MA(F1.email), email: F1.email, password: 'matkhaumoi1' })).status, 403);
});

test('nhập sai mật khẩu nhiều lần thì bị chặn', async () => { let last; for (let i = 0; i < 12; i++) last = (await K('', 'POST', 'login', { code: MA(F2.email), email: F2.email, password: 'sai' + i })).status; assert.equal(last, 429); });

test('máy chủ chưa chạy cập nhật dữ liệu: phần mềm kho vẫn chạy, cổng kế toán báo chưa cài', async () => {
  const X = await moiTruong({ migrations: /^00(0\d|1\d|20)/ }), a = await X.tenant('CU', 'Bản cũ'), c = await X.user(a), s = await X.sup('chu@sf.vn', { owner: 1 }); ok(await X.app('POST', '/api/rpc/mi_get_state', { cookie: c, body: {} }));
  assert.equal((await X.app('GET', '/api/super/ke-toan/tong', { cookie: s.cookie })).status, 503); assert.equal((await X.app('GET', '/api/ke-toan/viec', { cookie: '' })).status, 401);
});
