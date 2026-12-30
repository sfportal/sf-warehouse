import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { notifyEvents, listNotifications } from '../functions/_lib/notify.js';
import { eventsFor } from '../functions/_lib/push.js';
import { TOPICS, claim, cleanPrefs, digestOn, isQuiet, savePrefs, topicOf, topicsOf } from '../functions/_lib/prefs.js';
import { digestOf, digestText, runDigests } from '../functions/_lib/digest.js';

// D1 giả trên SQLite của Node: đủ prepare/bind/first/all/run/batch cho các hàm được thử.
function d1() {
  const db = new DatabaseSync(':memory:');
  const wrap = (sql, v = []) => ({ bind: (...a) => wrap(sql, a), first: async () => db.prepare(sql).get(...v) || null, all: async () => ({ results: db.prepare(sql).all(...v) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...v).changes) } }) });
  db.exec(`CREATE TABLE tenants (id INTEGER PRIMARY KEY, status TEXT); CREATE TABLE accounts (id INTEGER PRIMARY KEY, tenant_id INT, user_id TEXT, is_owner INT, status TEXT);
    CREATE TABLE tenant_integrations (tenant_id INTEGER NOT NULL, kind TEXT NOT NULL, base_url TEXT, api_key TEXT, config TEXT, updated_by TEXT, updated_at TEXT, PRIMARY KEY (tenant_id, kind));
    CREATE TABLE push_subscriptions (id INTEGER PRIMARY KEY, tenant_id INT, account_id INT, endpoint TEXT, p256dh TEXT, auth TEXT, updated_at TEXT);
    CREATE TABLE notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id INT, at TEXT DEFAULT (datetime('now')), actor_id TEXT, actor_name TEXT, actor_role TEXT, event TEXT, doc_kind TEXT, doc_id TEXT, doc_no TEXT, title TEXT, body TEXT, perm TEXT, to_name TEXT);
    INSERT INTO tenants VALUES (1, 'Active'); INSERT INTO accounts VALUES (10, 1, 'QL', 0, 'Active'), (11, 1, 'KT', 0, 'Active'), (12, 1, 'NV', 0, 'Active'), (13, 1, NULL, 1, 'Active');`);
  return { raw: db, prepare: (sql) => wrap(sql) };
}
const S0 = () => ({ settings: { production: true }, roles: { 'Quản lý': { perms: ['approve'] }, 'Kế toán': { perms: ['post'] }, 'Xưởng': { perms: ['produce'] }, 'Kho': { perms: ['create_receipt'] } },
  users: [{ id: 'QL', name: 'Lan', role: 'Quản lý', status: 'Active' }, { id: 'KT', name: 'Tư', role: 'Kế toán', status: 'Active' }, { id: 'NV', name: 'Tám', role: 'Kho', status: 'Active' }, { id: 'X', name: 'Sáu', role: 'Xưởng', status: 'Active' }],
  products: [{ id: 'P1', name: 'Múi sấy', unit: 'kg' }], warehouses: [{ id: 'W1', code: 'KHO1' }], suppliers: [], customers: [{ id: 'C1', name: 'Khách A' }], docs: { receipts: [], outbounds: [], returns: [], disposals: [], adjustments: [], openings: [], costs: [] }, productions: [], counts: [], payments: [], dossiers: [] });
const clone = (x) => JSON.parse(JSON.stringify(x)), W = (id, S) => { const u = S.users.find((x) => x.id === id); return { id, name: u.name, role: u.role }; };
const step = (S, by, fn) => { const next = clone(S); fn(next); return { next, ev: notifyEvents(S, next, W(by, S)) }; };
const got = (ev, by, uid, S, prefs, now) => eventsFor(ev, { id: by }, { user_id: uid, is_owner: 0, prefs }, S, now).map((e) => e.event);

test('sản xuất: mỗi bước một tin, phiếu kho của mẻ không báo thêm lần nữa', () => {
  let S = S0(), r = step(S, 'X', (n) => n.productions.push({ id: 'SX1', no: 'SX001', status: 'OPEN', createdBy: 'Sáu', due: '2026-12-31', outs: [{ productId: 'P1', qty: 5 }], logs: [] }));
  assert.deepEqual(got(r.ev, 'X', 'QL', S), ['prodnew']); assert.match(r.ev[0].body, /Múi sấy × 5 kg · dự kiến xong 31\/12\/2026/); assert.deepEqual(got(r.ev, 'X', 'X', S), [], 'tự làm không tự nhận'); assert.deepEqual(got(r.ev, 'X', 'NV', S), []);
  S = r.next; r = step(S, 'X', (n) => n.docs.outbounds.push({ id: 'D1', no: 'XK001', status: 'POSTED', prodId: 'SX1', createdBy: 'Sáu', lines: [] }));
  assert.deepEqual(r.ev.map((e) => [e.event, e.doc_kind, e.title]), [['prodstep', 'productions', 'Sáu đưa nguyên liệu vào mẻ SX001']]);
  r = step(S, 'X', (n) => n.docs.adjustments.push({ id: 'D2', no: 'DC001', status: 'SUBMITTED', prodId: 'SX1', createdBy: 'Sáu', lines: [] })); assert.deepEqual(got(r.ev, 'X', 'QL', S), ['submitted'], 'chưa được ghi sổ thì vẫn là việc chờ duyệt'); assert.match(r.ev[0].title, /DC001 của mẻ SX001/);
  r = step(S, 'X', (n) => n.productions[0].logs.push({ at: '2026-12-30T08:00', stage: 'Sấy', note: 'Khay 1' })); assert.equal(r.ev[0].title, 'Mẻ SX001: Sấy'); assert.match(r.ev[0].body, /Sáu · Khay 1/);
  r = step(S, 'KT', (n) => { n.productions[0].status = 'DONE'; }); assert.deepEqual(got(r.ev, 'KT', 'X', S), ['proddone'], 'người mở mẻ biết mẻ đã xong');
  S.docs.outbounds.push({ id: 'D1', no: 'XK001', status: 'POSTED', prodId: 'SX1', createdBy: 'Sáu', lines: [] });
  r = step(S, 'KT', (n) => { n.productions[0].status = 'CANCELLED'; n.docs.outbounds[0].status = 'CANCELLED'; }); assert.equal(r.ev.length, 1, 'hủy mẻ: một tin, không kèm từng phiếu'); assert.match(r.ev[0].title, /đã hủy mẻ SX001/);
});

test('kiểm kê: người duyệt biết lệch bao nhiêu, người đếm biết kết quả', () => {
  let S = S0(); const L = (x) => ({ productId: 'P1', lot: x[0], unit: 'kg', book: x[1], counted: x[2] });
  S.counts.push({ id: 'K1', no: 'KK001', status: 'DRAFT', warehouseId: 'W1', createdBy: 'Tám', lines: [['A', 10, 10], ['B', 20, 14], ['C', 5, 6]].map(L) });
  let r = step(S, 'NV', (n) => { n.counts[0].lines[0].counted = 9; }); assert.equal(r.ev.length, 0, 'đang đếm không báo từng lần lưu');
  r = step(S, 'NV', (n) => { n.counts[0].status = 'SUBMITTED'; }); assert.match(r.ev[0].title, /KK001: lệch 2\/3 lô/); assert.match(r.ev[0].body, /KHO1 · Múi sấy lô B thiếu 6 kg; Múi sấy lô C thừa 1 kg/); assert.deepEqual(got(r.ev, 'NV', 'QL', S), ['submitted']); assert.deepEqual(got(r.ev, 'NV', 'KT', S), []);
  S = r.next; r = step(S, 'QL', (n) => { n.counts[0].status = 'APPROVED'; }); assert.deepEqual(got(r.ev, 'QL', 'NV', S), ['approved']);
  r = step(S, 'QL', (n) => { n.counts[0].status = 'DRAFT'; }); assert.deepEqual(got(r.ev, 'QL', 'NV', S), ['returned']);
});

test('thu chi, ghi sổ, trả về, đảo: quản lý và kế toán đều biết, người lập chỉ nhận một tin', () => {
  let S = S0(), r = step(S, 'KT', (n) => n.payments.push({ id: 'T1', no: 'PT001', type: 'RECEIPT', partyId: 'C1', amount: 5e6, method: 'Tiền mặt', status: 'POSTED', createdBy: 'Tư' }));
  assert.match(r.ev[0].title, /Tư lập phiếu thu PT001: 5\.000\.000 đ/); assert.deepEqual(got(r.ev, 'KT', 'QL', S), ['received']); assert.deepEqual(got(r.ev, 'KT', 'NV', S), [], 'kho không thấy số tiền');
  S = r.next; r = step(S, 'KT', (n) => { n.payments[0].note = 'sửa'; }); assert.equal(r.ev.length, 0); r = step(S, 'KT', (n) => { n.payments[0].status = 'CANCELLED'; }); assert.match(r.ev[0].title, /đã hủy phiếu thu/);
  S.docs.receipts.push({ id: 'R1', no: 'NK001', status: 'APPROVED', createdBy: 'Tám', lines: [] });
  for (const [to, e] of [['POSTED', 'posted'], ['DRAFT', 'returned'], ['CANCELLED', 'reversed']]) { r = step(S, 'KT', (n) => { n.docs.receipts[0].status = to; }); assert.deepEqual(got(r.ev, 'KT', 'QL', S), [e]); assert.deepEqual(got(r.ev, 'KT', 'NV', S), [e]); }
});

test('mỗi người chọn loại tin và giờ yên lặng của mình', () => {
  const S = S0(), { ev } = step(S, 'NV', (n) => n.docs.receipts.push({ id: 'R1', no: 'NK001', status: 'SUBMITTED', createdBy: 'Tám', lines: [] }));
  assert.deepEqual(got(ev, 'NV', 'QL', S, '{"off":["phieu"]}'), ['submitted']); assert.deepEqual(got(ev, 'NV', 'QL', S, '{"off":["duyet"]}'), []); assert.deepEqual(got(ev, 'NV', 'QL', S, 'hỏng{'), ['submitted'], 'thiết lập hỏng thì coi như chưa đặt');
  const at = (h) => Date.parse('2026-12-30T00:00:00+07:00') + h * 3600e3, q = { off: [], quiet: { on: true, from: 21, to: 6 } };
  assert.deepEqual([20, 21, 23, 2, 6].map((h) => isQuiet(cleanPrefs(q), at(h))), [false, true, true, true, false]); assert.deepEqual(got(ev, 'NV', 'QL', S, q, at(22)), []);
  assert.equal(isQuiet(cleanPrefs({ quiet: { on: true, from: 12, to: 13 } }), at(12.5)), true); assert.equal(isQuiet(cleanPrefs({ quiet: { on: true, from: 7, to: 7 } }), at(7)), false);
  assert.deepEqual(cleanPrefs({ off: ['duyet', '__proto__', 5], digest: { on: 'x', hour: 99 }, la: 1 }), { off: ['duyet'], quiet: { on: false, from: 21, to: 6 }, digest: { on: null, hour: 18 } });
  assert.deepEqual(topicsOf(['approve'], S).map((t) => t.k), TOPICS.map((t) => t[0])); assert.deepEqual(topicsOf(['create_receipt'], S).map((t) => t.k), ['minh']); assert.ok(!topicsOf(['*'], { settings: {} }).some((t) => t.k === 'sx'), 'chưa bật module thì không hỏi về sản xuất');
  assert.equal(topicOf({ event: 'posted', doc_kind: 'receipts' }, true), 'minh');
  assert.equal(digestOn(cleanPrefs(null), ['approve']), true); assert.equal(digestOn(cleanPrefs(null), ['post']), false); assert.equal(digestOn(cleanPrefs({ digest: { on: true } }), ['create_receipt']), false, 'vai trò không xem được tiền thì không có bản tổng hợp');
});

test('tổng hợp cuối ngày: đúng số trong ngày theo giờ Việt Nam và việc còn chờ', () => {
  const S = S0(), now = Date.parse('2026-12-30T18:30:00+07:00'), l = (qty, price) => [{ productId: 'P1', qty, price }];
  S.docs.receipts.push({ id: 'R1', no: 'NK001', date: '2026-12-30', status: 'POSTED', lines: l(10, 1e5) }, { id: 'R2', no: 'NK002', date: '2026-12-27', status: 'SUBMITTED', lines: l(1, 1) }, { id: 'R3', no: 'NK003', date: '2026-12-30', status: 'CANCELLED', lines: l(9, 9e6), history: [{ to: 'CANCELLED', at: '2026-12-30T03:00:00Z' }] });
  S.docs.outbounds.push({ id: 'X1', no: 'XK001', date: '2026-12-30', outType: 'Sales', status: 'POSTED', lines: l(3, 2e6), delivery: { at: '2026-12-29T17:30:00Z', short: 1, status: 'issue' }, collect: { amount: 5e5 } }, { id: 'X2', no: 'XK002', date: '2026-12-30', outType: 'Production', prodId: 'SX1', status: 'POSTED', lines: l(3, 0) });
  S.payments.push({ id: 'T1', type: 'PAY', date: '2026-12-30', amount: 1.5e9, status: 'POSTED' }); S.productions.push({ id: 'SX1', no: 'SX001', status: 'OPEN', due: '2026-12-29', createdAt: '2026-12-20T00:00:00Z', logs: [{ at: '2026-12-30T08:00' }] }); S.dossiers.push({ id: 'H1', expires: '2026-12-01' }, { id: 'H2', expires: '2027-06-01' });
  const g = digestOf(S, now), t = Object.fromEntries(g.today.map((x) => [x.t, x.v])), w = Object.fromEntries(g.todo.map((x) => [x.t, x.v]));
  assert.deepEqual(t, { 'Nhập kho': '1 phiếu đã ghi sổ, 1 triệu', 'Bán hàng': '1 phiếu đã ghi sổ, 6 triệu', 'Giao hàng': '1 đơn đã giao, 1 đơn giao thiếu', 'Thu, chi': 'Thu 0 đ · chi 1,5 tỷ', 'Sản xuất': '1 lần ghi nhật ký, 1 mẻ đang làm', 'Đảo, hủy phiếu': '1 phiếu: NK003' });
  assert.deepEqual(w, { 'Phiếu kho chờ duyệt': '1 phiếu, 1 phiếu từ 2 ngày trước', 'Tiền hiện trường chờ xác nhận': '1 khoản, 500.000 đ', 'Mẻ sản xuất trễ hẹn': 'SX001', 'Giấy tờ hết hạn, sắp hết hạn': '1 đã hết hạn' });
  assert.equal(digestText(g).title, 'Tổng hợp 30/12: 4 việc cần xử lý'); assert.equal(digestOf(S0(), now).empty, true);
});

test('tổng hợp gửi đúng người, đúng giờ, mỗi ngày một lần dù gọi nhiều lần cùng lúc', async () => {
  const db = d1(), env = { DB: db }, S = S0(), at = (h) => Date.parse('2026-12-30T00:00:00+07:00') + h * 3600e3; S.docs.receipts.push({ id: 'R1', no: 'NK001', date: '2026-12-30', status: 'SUBMITTED', lines: [] });
  await savePrefs(db, 1, 11, 'kt', { digest: { on: true, hour: 20 } });
  assert.equal(await runDigests(env, 1, S, at(17.9)), 0); assert.deepEqual((await Promise.all([runDigests(env, 1, S, at(18)), runDigests(env, 1, S, at(18))])).reduce((a, b) => a + b), 2, 'quản lý và chủ sở hữu');
  assert.equal(await runDigests(env, 1, S, at(19)), 0); assert.equal(await runDigests(env, 1, S, at(20.5)), 1, 'kế toán tự bật, giờ riêng'); assert.equal(await runDigests(env, 1, S, at(23)), 0); assert.equal(await runDigests(env, 1, S, at(42)), 2, 'ngày sau gửi tiếp');
  const see = async (id, acc) => { const u = S.users.find((x) => x.id === id); return (await listNotifications(db, { tid: 1, account: { id: acc }, user: u, perms: S.roles[u.role].perms }, 0, 50)).map((n) => n.event); };
  assert.deepEqual(await see('QL', 10), ['digest', 'digest']); assert.deepEqual(await see('KT', 11), ['digest']); assert.deepEqual(await see('NV', 12), []);
  const ins = db.raw.prepare("INSERT INTO notifications (tenant_id, actor_id, event, doc_kind, title, perm, to_name) VALUES (1, 'KT', ?, 'receipts', 't', ?, ?)"); ins.run('posted', 'approve', 'Tám'); for (let i = 0; i < 210; i++) ins.run('created', 'post', null);
  assert.deepEqual(await see('NV', 12), ['posted'], 'tin của mình không bị 210 tin của kế toán đẩy ra'); assert.deepEqual((await see('QL', 10))[0], 'posted');
  assert.equal(await runDigests(env, 1, S0(), at(66)), 0, 'ngày trống không gửi'); assert.equal(await claim(db, 1, 'digest:10', '2027-01-01'), false, 'nhưng đã tính là xong trong ngày');
});
