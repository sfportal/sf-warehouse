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
const rows = (S, f = '2026-12-01', t = '2026-12-31') => T.cashRows(S, H, f, t);
const st = (S) => rows(S).map((r) => [r.s.id, r.date.slice(8), r.st, r.cash]).sort((x, y) => (x + '' < y + '' ? -1 : 1));

test('mua nhiều lần trong ngày cộng dồn đúng 5 triệu: tiền mặt bị nhắc, 4.999.999 thì không', () => {
  const S = state([rc('N1', 'A', '2026-12-05', 3e6), rc('N2', 'A', '2026-12-05', 2e6)], [pay('C1', 'A', '2026-12-06', 3e6, ['N1']), pay('C2', 'A', '2026-12-20', 2e6, ['N2'])]);
  assert.deepEqual(st(S), [['A', '05', 'rui', 5e6]]);
  S.docs.receipts[1].lines[0].price = 1999999; S.payments[1].amount = 1999999; assert.deepEqual(st(S), [['A', '05', 'duoi', 4999999]]);
});
test('trả một phần chuyển khoản, một phần tiền mặt: chỉ phần tiền mặt có rủi ro; phiếu hủy, phiếu thu không tính', () => {
  const S = state([rc('N1', 'A', '2026-12-05', 2e7)], [pay('C1', 'A', '2026-12-05', 1.7e7, ['N1'], { method: 'Chuyển khoản' }), pay('C2', 'A', '2026-12-06', 3e6, ['N1']),
    pay('C3', 'A', '2026-12-09', 9e6, [], { status: 'CANCELLED' }), pay('C4', 'A', '2026-12-10', 9e6, [], { type: 'RECEIPT' })]);
  const [r] = rows(S); assert.equal(rows(S).length, 1); assert.deepEqual([r.st, r.buy, r.cash, r.bank], ['rui', 2e7, 3e6, 1.7e7]);
});
test('phiếu chi không chọn chứng từ thì trừ vào ngày mua cũ nhất, giống trang công nợ', () => {
  const S = state([rc('N1', 'A', '2026-12-05', 3e6), rc('N2', 'A', '2026-12-06', 4.9e6), rc('N3', 'A', '2026-12-07', 8e6)], [pay('C1', 'A', '2026-12-08', 7.9e6)]);
  assert.deepEqual(st(S), [['A', '05', 'duoi', 3e6], ['A', '06', 'duoi', 4.9e6], ['A', '07', 'chua', 0]]);
});
test('ứng trước bằng tiền mặt chưa ứng với phiếu nhập: cộng theo ngày chi', () => {
  const S = state([], [pay('C1', 'A', '2026-12-07', 3e6), pay('C2', 'A', '2026-12-07', 2e6), pay('C3', 'B', '2026-12-07', 4e6), pay('C4', 'A', '2026-12-08', 4e6)]);
  assert.deepEqual(st(S), [['A', '07', 'rui', 5e6], ['A', '08', 'duoi', 4e6], ['B', '07', 'duoi', 4e6]]);
});
test('địa bàn khó khăn chỉ miễn cho cá nhân bán theo Bảng kê 02', () => {
  const sup = [{ id: 'A', kind: 'Nhà vườn', hardArea: true }, { id: 'B', kind: 'Doanh nghiệp', hardArea: true }];
  const S = state([rc('N1', 'A', '2026-12-05', 9e6), rc('N2', 'B', '2026-12-05', 9e6, 'invoice'), rc('N3', 'A', '2026-12-06', 9e6, 'invoice')],
    [pay('C1', 'A', '2026-12-05', 9e6, ['N1']), pay('C2', 'B', '2026-12-05', 9e6, ['N2']), pay('C3', 'A', '2026-12-06', 9e6, ['N3'])], sup);
  assert.deepEqual(st(S), [['A', '05', 'mien', 9e6], ['A', '06', 'rui', 9e6], ['B', '05', 'rui', 9e6]]);
});
test('hóa đơn: hạn lập trong nước là ngày giao, xuất khẩu là ngày làm việc sau thông quan', () => {
  const X = { fresh: true, isExport: (o) => !!o.containerNo };
  const o = (id, date, x = {}) => ({ id, date, status: 'POSTED', outType: 'Sales', lines: [{ productId: 'P', qty: 1, price: 1 }], ...x });
  assert.equal(T.lateDays(X, o('1', '2026-12-28'), '2026-12-28'), 0); assert.equal(T.lateDays(X, o('1', '2026-12-28'), '2027-01-02'), 5);
  const c = o('2', '2026-12-28', { containerNo: 'T', exportInfo: { customsDate: '2026-12-31' } });
  assert.equal(T.invoiceDue(X, c), '2027-01-04', 'qua Tết dương lịch và cuối tuần'); assert.equal(T.lateDays(X, c, '2027-01-04'), 0);
  assert.equal(T.lateDays(X, o('3', '2026-12-28', { containerNo: 'T' }), '2027-01-30'), null, 'chưa có ngày thông quan');
  assert.equal(T.lateDays(X, o('4', '2026-12-28', { taxInfo: { vatNo: '9', vatDate: '2026-12-30' } }), '2027-02-01'), 2);
  const S = { docs: { outbounds: [o('1', '2026-12-28'), o('2', '2026-12-28', { vatNo: ' 12 ' }), o('3', '2026-12-28', { exportInfo: { vatNo: '5' } }), o('4', '2026-12-28', { taxInfo: { vatNo: '6' } }), o('5', '2026-12-28', { outType: 'Internal' }), o('6', '2026-12-28', { status: 'DRAFT' })] } };
  assert.deepEqual(T.noInvoice(S, '2026-12-01', '2026-12-31').map((x) => x.id), ['1']);
});
test('thuế suất dự kiến theo ngày giao, mặt hàng, loại khách', () => {
  const S = { products: [{ id: 'a', vat: '8%' }, { id: 'b', vat: '10%', vatFrom: '2027-01-01' }, { id: 'c', vat: '5%' }, { id: 'd', vat: '5%', ptype: 'Phân bón' }], customers: [{ id: 'dn', name: 'Công ty A' }, { id: 'mst', name: 'Shop', tax: '0312345678' }, { id: 'le', name: 'Tạp hóa Cô Ba' }] };
  const r = (fresh, pid, cid, date, exp) => T.rateOf(S, { fresh, isExport: () => !!exp }, { date, customerId: cid, lines: [{ productId: pid }] })[0];
  assert.equal(r(false, 'a', 'le', '2026-12-31'), '8%'); assert.equal(r(false, 'a', 'le', '2027-01-01'), '10%'); assert.equal(r(false, 'b', 'le', '2026-12-31'), '8%', 'danh mục đã đổi, hàng giao năm cũ vẫn 8%');
  assert.equal(r(false, 'd', 'le', '2027-01-01'), '5%'); assert.equal(r(true, 'c', 'dn', '2026-12-31'), 'KKKNT'); assert.equal(r(true, 'c', 'mst', '2026-12-31'), 'KKKNT'); assert.equal(r(true, 'c', 'le', '2026-12-31'), '5%'); assert.equal(r(true, 'c', 'dn', '2026-12-31', 1), '0%');
});
test('hoàn thuế: từ 300 triệu, tối đa 10% doanh thu xuất khẩu, bù trừ trong nước trước', () => {
  assert.deepEqual(T.refund(5e8, 0, 4e9), { left: 5e8, cap: 4e8, ok: true, pay: 4e8, carry: 1e8, lack: 0 });
  assert.deepEqual([T.refund(299999999, 0, 9e9).ok, T.refund(299999999, 0, 9e9).lack, T.refund(3e8, 0, 9e9).pay], [false, 1, 3e8]);
  const x = T.refund(3.5e8, 6e7, 9e9); assert.deepEqual([x.ok, x.left, x.pay, x.carry], [false, 2.9e8, 0, 2.9e8]);
});
test('thuế đầu vào chia theo lượng lấy từ từng phiếu nhập', () => {
  const S = { docs: { receipts: [{ id: 'R1', lines: [{ qty: 100 }] }, { id: 'R2', lines: [{ qty: 300 }] }], costs: [{ status: 'POSTED', receiptIds: ['R1', 'R2'], lines: [{ type: 'vat', amount: 4e6 }, { type: 'transport', amount: 9e9 }] }, { status: 'DRAFT', receiptIds: ['R1'], lines: [{ type: 'vat', amount: 1e9 }] }] } };
  const al = [{ outboundId: 'X', srcId: 'R1', qty: 100 }, { outboundId: 'X', srcId: 'R2', qty: 150 }, { outboundId: 'Y', srcId: 'R2', qty: 150 }];
  assert.equal(T.vatInOf(S, al, { id: 'X' }, (c) => c.receiptIds), 2.5e6); assert.equal(T.vatInOf(S, al, { id: 'Y' }, (c) => c.receiptIds), 1.5e6);
});
test('hồ sơ người bán Bảng kê 02 chấm đủ 5 mục', () => {
  const S = state([rc('N1', 'A', '2026-12-05', 6e6), rc('N2', 'L', '2026-12-05', 2e6)], [pay('C1', 'A', '2026-12-05', 6e6, ['N1']), pay('C2', 'L', '2026-12-05', 2e6, ['N2'])],
    [{ id: 'A', kind: 'Nhà vườn', idNo: '066422911267', address: 'x' }, { id: 'L', kind: 'Lái cá nhân', idNo: '123', address: 'x' }]);
  const r = T.bkRows(S, H, '2026-12-01', '2026-12-31', (id) => (id === 'N1' ? { photo: 1 } : {})), by = Object.fromEntries(r.map((x) => [x.s.id, x]));
  assert.deepEqual(by.A.it, { idNo: 'ok', address: 'ok', land: 'miss', weigh: 'ok', pay: 'rui' }); assert.equal(by.A.ok + '/' + by.A.all, '3/5');
  assert.deepEqual(by.L.it, { idNo: 'sai', address: 'ok', land: 'na', weigh: 'miss', pay: 'ok' }); assert.equal(by.L.ok + '/' + by.L.all, '2/4');
});
test('hạn nộp năm 2027 không rơi vào cuối tuần, đủ kỳ', () => {
  for (const p of ['m', 'q']) for (const x of T.deadlines(p)) assert.ok(![0, 6].includes(new Date(x.d + 'T00:00:00Z').getUTCDay()), x.d);
  assert.equal(T.workday('2027-02-20'), '2027-02-22'); assert.equal(T.workday('2027-06-20'), '2027-06-21'); assert.equal(T.workday('2027-01-20'), '2027-01-20');
  assert.equal(T.deadlines('m').filter((x) => /tháng \d/.test(x.t)).length, 12); assert.equal(T.deadlines('q').filter((x) => /quý \d/.test(x.t)).length, 4);
  assert.ok(T.deadlines('q').some((x) => x.d === '2027-05-04' && /quý 1/.test(x.t)), 'hạn 30/4 trùng nghỉ lễ'); assert.equal(T.nextWork('2027-01-01'), '2027-01-04');
  assert.deepEqual(T.upcoming('q', '2027-01-26', 7).map((x) => x.d), ['2027-02-01']); assert.equal(T.upcoming('q', '2027-01-10', 7).length, 0);
});
test('rà thuế suất: phân bón, thuốc BVTV không bị gợi ý sang 10%', () => {
  const p = (id, vat, ptype, status = 'Active') => ({ id, vat, ptype, status });
  const S = { products: [p('1', '8%'), p('2', '8%', 'Phân bón'), p('3', '5%', 'Thuốc bảo vệ thực vật'), p('4', '10%'), p('5', '8%', '', 'Inactive'), p('6', '', 'Phân bón')] };
  assert.deepEqual(T.vat8(S).map((x) => x.id), ['1']); assert.deepEqual(T.vatChem(S).map((x) => x.id), ['2']);
});
test('ngưỡng doanh thu', () => {
  assert.equal(T.nearMark(7e9), null); assert.equal(T.nearMark(8.5e9)[0], 1e10); assert.equal(T.nearMark(1.1e10), null); assert.equal(T.nearMark(4.5e10)[0], 5e10);
  assert.equal(T.nextMark(1e10)[0], 1e10, 'đúng 10 tỷ là chưa vượt'); assert.equal(T.nextMark(1e10 + 1)[0], 5e10); assert.equal(T.nextMark(6e10), null);
  assert.deepEqual([3e9, 3e9 + 1, 5e10, 5e10 + 1].map(T.citRate), ['15%', '17%', '17%', '20%']);
});
test('doanh thu trừ hàng trả lại theo giá phiếu gốc', () => {
  const S = { docs: { outbounds: [{ id: 'X', status: 'POSTED', outType: 'Sales', date: '2026-11-30', lines: [{ productId: 'P', qty: 100, price: 1000 }] }], returns: [{ status: 'POSTED', outboundId: 'X', date: '2026-12-02', lines: [{ productId: 'P', qty: 30 }] }, { status: 'DRAFT', outboundId: 'X', date: '2026-12-02', lines: [{ productId: 'P', qty: 9 }] }] } };
  const m = T.months(S, H, 2026); assert.equal(m[10], 100000); assert.equal(m[11], -30000); assert.equal(T.revenue(S, H, 2026), 70000);
});
test('ngành nào cũng có nội dung, mỗi quy định có văn bản và việc cần làm', () => {
  for (const t of ['fresh', 'input', 'fmcg']) { assert.ok(T.forBiz(T.NEWS, t).length >= 8); assert.ok(T.forBiz(T.GUIDES, t).length >= 3); }
  for (const n of T.NEWS) { assert.ok(n.law && n.when && n.say && n.do.length, n.id); assert.match(n.url, /^https:\/\/(vanban|xaydungchinhsach)\.chinhphu\.vn\//, 'nguồn phải là trang nhà nước: ' + n.id); }
  assert.ok(!T.forBiz(T.NEWS, 'fmcg').some((n) => n.id === 'bk02')); assert.doesNotMatch(JSON.stringify([T.NEWS, T.GUIDES]), /undefined|NaN|—|→/);
});
