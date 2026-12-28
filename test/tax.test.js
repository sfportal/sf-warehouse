// Thuế & tuân thủ: mốc thời hạn, ngưỡng tiền mặt 5 triệu theo ngày, thuế suất, nội dung theo ngành.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const window = {};
new Function('window', readFileSync('public/app/taxrule.js', 'utf8'))(window);
const T = window.TAX;

const amt = (d) => d.lines.reduce((s, l) => s + l.qty * l.price, 0);
const H = { rcAmt: amt, obAmt: amt, isBk: (d) => d.purchaseDoc === 'bk02', isPerson: (s) => s.kind === 'Nhà vườn' };
const rc = (id, supplierId, date, v, purchaseDoc = 'bk02') => ({ id, supplierId, date, status: 'POSTED', purchaseDoc, lines: [{ qty: 1, price: v }] });
const pay = (id, partyId, date, amount, docIds = [], x = {}) => ({ id, type: 'PAY', party: 'supplier', partyId, date, amount, docIds, method: 'Tiền mặt', status: 'POSTED', ...x });
const state = (receipts, payments, suppliers = [{ id: 'A', kind: 'Nhà vườn' }]) => ({ suppliers, payments, docs: { receipts } });
const risk = (S) => { const r = T.cashRisk(S, H, '2026-12-01', '2026-12-31'); return [r.risk.map((p) => p.id), r.exempt.map((p) => p.id)]; };

test('mua nhiều lần trong ngày cộng dồn từ 5 triệu: phiếu chi tiền mặt nhỏ vẫn bị nhắc', () => {
  const S = state([rc('N1', 'A', '2026-12-05', 3e6), rc('N2', 'A', '2026-12-05', 2e6)], [pay('C1', 'A', '2026-12-06', 3e6, ['N1']), pay('C2', 'A', '2026-12-20', 2e6, ['N2'])]);
  assert.deepEqual(risk(S), [['C1', 'C2'], []]);
});
test('trả gộp nhiều ngày mua nhỏ, chuyển khoản, phiếu hủy, phiếu thu: không nhắc', () => {
  const S = state([rc('N1', 'A', '2026-12-05', 3e6), rc('N2', 'A', '2026-12-06', 4.9e6)], [pay('C1', 'A', '2026-12-07', 7.9e6, ['N1', 'N2']),
    pay('C2', 'A', '2026-12-08', 9e6, [], { method: 'Chuyển khoản' }), pay('C3', 'A', '2026-12-09', 9e6, [], { status: 'CANCELLED' }), pay('C4', 'A', '2026-12-10', 9e6, [], { type: 'RECEIPT' })]);
  assert.deepEqual(risk(S), [[], []]);
});
test('phiếu chi không gắn chứng từ: cộng tiền mặt trong ngày của từng người bán', () => {
  const S = state([], [pay('C1', 'A', '2026-12-07', 3e6), pay('C2', 'A', '2026-12-07', 2e6), pay('C3', 'B', '2026-12-07', 4e6), pay('C4', 'A', '2026-12-08', 4e6)]);
  assert.deepEqual(risk(S), [['C1', 'C2'], []]);
});
test('địa bàn khó khăn chỉ miễn cho cá nhân bán theo Bảng kê 02', () => {
  const sup = [{ id: 'A', kind: 'Nhà vườn', hardArea: true }, { id: 'B', kind: 'Doanh nghiệp', hardArea: true }];
  const S = state([rc('N1', 'A', '2026-12-05', 9e6), rc('N2', 'B', '2026-12-05', 9e6, 'invoice'), rc('N3', 'A', '2026-12-06', 9e6, 'invoice')],
    [pay('C1', 'A', '2026-12-05', 9e6, ['N1']), pay('C2', 'B', '2026-12-05', 9e6, ['N2']), pay('C3', 'A', '2026-12-06', 9e6, ['N3'])], sup);
  assert.deepEqual(risk(S), [['C2', 'C3'], ['C1']]);
});
test('hạn nộp năm 2027 không rơi vào cuối tuần, đủ kỳ', () => {
  for (const p of ['m', 'q']) for (const x of T.deadlines(p)) assert.ok(![0, 6].includes(new Date(x.d + 'T00:00:00Z').getUTCDay()), x.d);
  assert.equal(T.workday('2027-02-20'), '2027-02-22'); assert.equal(T.workday('2027-06-20'), '2027-06-21'); assert.equal(T.workday('2027-01-20'), '2027-01-20');
  assert.equal(T.deadlines('m').filter((x) => /tháng \d/.test(x.t)).length, 12); assert.equal(T.deadlines('q').filter((x) => /quý \d/.test(x.t)).length, 4);
  assert.deepEqual(T.upcoming('q', '2027-01-26', 7).map((x) => x.d), ['2027-02-01']); assert.equal(T.upcoming('q', '2027-01-10', 7).length, 0);
});
test('rà thuế suất: phân bón, thuốc BVTV không bị gợi ý sang 10%', () => {
  const p = (id, vat, ptype, status = 'Active') => ({ id, vat, ptype, status });
  const S = { products: [p('1', '8%'), p('2', '8%', 'Phân bón'), p('3', '5%', 'Thuốc bảo vệ thực vật'), p('4', '10%'), p('5', '8%', '', 'Inactive'), p('6', '', 'Phân bón')] };
  assert.deepEqual(T.vat8(S).map((x) => x.id), ['1']); assert.deepEqual(T.vatChem(S).map((x) => x.id), ['2']);
});
test('ngưỡng doanh thu', () => {
  assert.equal(T.nearMark(7e9), null); assert.equal(T.nearMark(8.5e9)[0], 1e10); assert.equal(T.nearMark(1.1e10), null); assert.equal(T.nearMark(4.5e10)[0], 5e10);
});
test('ngành nào cũng có nội dung, mỗi quy định có văn bản và việc cần làm', () => {
  for (const t of ['fresh', 'input', 'fmcg']) { assert.ok(T.forBiz(T.NEWS, t).length >= 8); assert.ok(T.forBiz(T.GUIDES, t).length >= 3); }
  for (const n of T.NEWS) assert.ok(n.law && n.when && n.say && n.do.length, n.id);
  assert.ok(!T.forBiz(T.NEWS, 'fmcg').some((n) => n.id === 'bk02')); assert.doesNotMatch(JSON.stringify([T.NEWS, T.GUIDES]), /undefined|NaN|—|→/);
});
