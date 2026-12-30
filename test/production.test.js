// Sản xuất trong sổ kho: xuất đúng lô, giá tạm và giá thật, giá trị đang sản xuất, truy xuất ngược và xuôi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceSuppliers } from '../functions/_lib/docreq.js';
import { createDoc, rebuildAll, replay, validateDoc, reverseBlockers, prodCalc, prodWip, prodDrift, checkIntegrity, allLayers, allLedger, allAllocs, pk } from '../functions/_lib/engine.js';

const window = {}; new Function('window', readFileSync('public/app/trace.js', 'utf8'))(window); const { TRACE } = window;

const P = (id, name, price) => ({ id, code: id, name, unit: 'Kg', status: 'Active', trackLot: true, price });
export function plant() {
  const S = { ver: 3, meta: { seq: 0, counters: {}, idn: 0 }, settings: { production: { at: 'x' } }, products: [P('TRAI', 'Trái tươi'), P('MUI', 'Múi cấp đông'), P('KEM', 'Kem múi'), P('SAY', 'Sấy thăng hoa')],
    warehouses: [{ id: 'W1', code: 'K1', name: 'Kho', status: 'Active' }], suppliers: [{ id: 'S1', name: 'Vườn A', msvt: 'VN-1' }, { id: 'S2', name: 'Vườn B', msvt: 'VN-2' }], customers: [{ id: 'C1', name: 'Khách 1' }, { id: 'C2', name: 'Khách 2' }],
    productions: [], docs: { openings: [], receipts: [], costs: [], outbounds: [], returns: [], disposals: [], adjustments: [] }, derived: {}, audit: [], recalcLogs: [] };
  const post = (k, d) => { const x = createDoc(S, k, { warehouseId: 'W1', ...d }, 'A'); const e = validateDoc(S, k, x, { forPost: true }); assert.deepEqual(e, [], k); x.status = 'POSTED'; rebuildAll(S); assert.deepEqual(Object.values(S.derived).flatMap((r) => r.errors), []); return x; };
  const buy = (date, lot, qty, price, sup) => post('receipts', { date, supplierId: sup, lines: [{ productId: 'TRAI', lot, qty, price, location: 'A' }] });
  const into = (p, date, lines) => post('outbounds', { date, outType: 'Production', prodId: p.id, lines });
  const out = (p, date, lines) => post('adjustments', { date, prodId: p.id, reason: 'Nhập thành phẩm ' + p.no, lines: lines.map((l) => ({ adj: 'inc', type: 'IN', ...l })) });
  const order = (id, outs, more = {}) => { const p = { id, no: id, date: '2026-12-21', warehouseId: 'W1', status: 'OPEN', outs, costs: [], byproducts: [], ...more }; S.productions.push(p); return p; };
  const done = (p) => { const c = prodCalc(S, p); p.status = 'DONE'; p.costed = { total: c.total, units: c.units }; rebuildAll(S); return c; };
  return { S, post, buy, into, out, order, done };
}
const val = (S, id) => allLayers(S).filter((L) => L.productId === id).reduce((s, L) => s + L.remainingValue, 0);

test('giá thành khớp bài toán bóc múi 5.000 kg, sổ kho cân', () => {
  const { S, buy, into, out, order, done } = plant();
  buy('2026-12-20', 'NK142', 5000, 34500, 'S1');
  const p = order('SX014', [{ productId: 'MUI', qty: 1465, price: 190000 }, { productId: 'KEM', qty: 99, price: 90000 }], { costs: [{ amount: 15000000 }, { amount: 3910000 }, { amount: 9384000 }], byproducts: [{ amount: 550000 }] });
  into(p, '2026-12-21', [{ productId: 'TRAI', qty: 5000, pickLot: 'NK142' }]);
  assert.equal(prodWip(S, p), 172500000, 'nguyên liệu nằm trong sản xuất');
  out(p, '2026-12-24', [{ productId: 'MUI', lot: 'M1', qty: 1465, unitCost: 120000, expDate: '2028-06-24' }, { productId: 'KEM', lot: 'K1', qty: 99, unitCost: 50000 }]);
  assert.equal(val(S, 'MUI'), 1465 * 120000, 'đang giá tạm'); assert.equal(prodWip(S, p), 0);
  const c = done(p);
  assert.equal(c.total, 200244000); assert.equal(Math.round(c.units.MUI), 132446); assert.equal(Math.round(c.units.KEM), 62737);
  assert.ok(Math.abs(val(S, 'MUI') + val(S, 'KEM') - 200244000) <= 1, 'giá trị thành phẩm bằng tổng chi phí, không mất đồng nào');
  assert.ok(checkIntegrity(S).every((x) => x.ok)); assert.equal(allLayers(S).find((L) => L.lot === 'M1').expDate, '2028-06-24');
  assert.deepEqual([...new Set(allLedger(S).map((x) => x.type))], ['Nhập kho', 'Xuất sản xuất', 'Nhập từ sản xuất']);
});
test('bán bằng giá tạm rồi hoàn tất thì giá vốn của phiếu bán đổi theo giá thật', () => {
  const { S, post, buy, into, out, order, done } = plant();
  buy('2026-12-20', 'A', 100, 10000, 'S1'); const p = order('SX1', [{ productId: 'MUI', qty: 50, price: 50000 }]);
  into(p, '2026-12-21', [{ productId: 'TRAI', qty: 100 }]); out(p, '2026-12-22', [{ productId: 'MUI', lot: 'M', qty: 50, unitCost: 15000 }]);
  const x = post('outbounds', { date: '2026-12-23', outType: 'Sales', customerId: 'C1', lines: [{ productId: 'MUI', qty: 20, price: 50000 }] }), cogs = () => allAllocs(S).filter((a) => a.outboundId === x.id).reduce((s, a) => s + a.totalCost, 0);
  assert.equal(cogs(), 300000); p.costs.push({ amount: 250000 }); done(p); assert.equal(cogs(), 500000);
});
test('chỉ định lô thì trừ đúng lô, để trống vẫn theo FIFO, lô thiếu thì báo thiếu', () => {
  const { S, post, buy } = plant(); buy('2026-12-01', 'A', 100, 10000, 'S1'); buy('2026-12-02', 'B', 100, 20000, 'S2');
  const s = (l) => post('outbounds', { date: '2026-12-05', outType: 'Sales', customerId: 'C1', lines: [{ productId: 'TRAI', price: 1, ...l }] });
  const b = s({ qty: 30, pickLot: 'B' }), f = s({ qty: 30 });
  assert.deepEqual(allAllocs(S).map((a) => [a.outboundId === b.id ? 'b' : 'f', a.lot, a.qty]), [['b', 'B', 30], ['f', 'A', 30]]);
  const d = createDoc(S, 'outbounds', { date: '2026-12-06', warehouseId: 'W1', outType: 'Sales', customerId: 'C1', lines: [{ productId: 'TRAI', qty: 90, pickLot: 'B' }] }, 'A'); d.status = 'POSTED';
  const e = replay(S, 'TRAI', 'W1').errors; assert.equal(e.length, 1); assert.equal(e[0].lot, 'B'); assert.equal(e[0].short, 20); assert.ok(f);
});
test('trả lại phần thừa thì chỉ tính phần đã dùng; phiếu đã hoàn tất không cho đảo, không cho trả thêm', () => {
  const { S, post, buy, into, out, order, done } = plant(); buy('2026-12-20', 'A', 100, 10000, 'S1');
  const p = order('SX1', [{ productId: 'MUI', price: 1 }]), i = into(p, '2026-12-21', [{ productId: 'TRAI', qty: 100, pickLot: 'A' }]);
  post('returns', { date: '2026-12-21', outboundId: i.id, prodId: p.id, reason: 'Trả nguyên liệu thừa', lines: [{ productId: 'TRAI', lot: 'A', qty: 20 }] });
  const o = out(p, '2026-12-22', [{ productId: 'MUI', lot: 'M', qty: 40, unitCost: 0 }]); const c = done(p);
  assert.equal(c.material, 800000); assert.equal(c.units.MUI, 20000);
  assert.match(reverseBlockers(S, 'adjustments', o).join(), /mở lại phiếu sản xuất/); assert.match(validateDoc(S, 'returns', { date: '2026-12-23', no: 'x', warehouseId: 'W1', outboundId: i.id, prodId: p.id, lines: [{ productId: 'TRAI', lot: 'A', qty: 1 }] }, { forPost: true }).join(), /đã hoàn tất/);
});
test('chi phí mua về muộn: báo giá thành đã chốt lệch với sổ kho', () => {
  const { S, post, buy, into, out, order, done } = plant(); const r = buy('2026-12-20', 'A', 100, 10000, 'S1'); const p = order('SX1', [{ productId: 'MUI', price: 1 }]);
  into(p, '2026-12-21', [{ productId: 'TRAI', qty: 100 }]); out(p, '2026-12-22', [{ productId: 'MUI', lot: 'M', qty: 50, unitCost: 0 }]); done(p); assert.equal(prodDrift(S, p), 0);
  post('costs', { date: '2026-12-25', receiptId: r.id, lines: [{ type: 'freight', amount: 100000, capitalize: true, sign: 1, method: 'qty', alloc: { 1: 100000 } }] });
  assert.equal(prodDrift(S, p), 100000); done(p); assert.equal(prodDrift(S, p), 0); assert.equal(val(S, 'MUI'), 1100000);
});
test('truy xuất: đơn hàng sấy thăng hoa dò qua hai cấp sản xuất về đủ hai vườn, dò xuôi ra đúng khách', () => {
  const { S, post, buy, into, out, order, done } = plant();
  buy('2026-12-18', 'VA', 3000, 30000, 'S1'); buy('2026-12-19', 'VB', 2000, 30000, 'S2'); buy('2026-12-19', 'VC', 500, 30000, 'S2');
  const p1 = order('SX1', [{ productId: 'MUI', price: 1 }]); into(p1, '2026-12-20', [{ productId: 'TRAI', qty: 3000, pickLot: 'VA' }, { productId: 'TRAI', qty: 2000, pickLot: 'VB' }]); out(p1, '2026-12-21', [{ productId: 'MUI', lot: 'M1', qty: 1500, unitCost: 1 }]); done(p1);
  const p2 = order('SX2', [{ productId: 'SAY', price: 1 }]); into(p2, '2026-12-22', [{ productId: 'MUI', qty: 600, pickLot: 'M1' }]); out(p2, '2026-12-26', [{ productId: 'SAY', lot: 'SAY1', qty: 180, unitCost: 1 }]); done(p2);
  const x = post('outbounds', { date: '2026-12-27', outType: 'Sales', customerId: 'C1', lines: [{ productId: 'SAY', qty: 100, price: 1 }] }); post('outbounds', { date: '2026-12-27', outType: 'Sales', customerId: 'C2', lines: [{ productId: 'MUI', qty: 200, price: 1, pickLot: 'M1' }] });
  let t = TRACE.back(S, x); assert.deepEqual(t.suppliers.map((s) => s.supplier.msvt), ['VN-1', 'VN-2']); assert.deepEqual(t.prods.map((z) => z.prod.no), ['SX2', 'SX1']); assert.equal(t.conf, 'fifo', 'phiếu bán chưa xác nhận lô');
  assert.deepEqual(t.buys.map((b) => [b.lot, b.share]), [['VA', 0.6], ['VB', 0.4]]); assert.equal(t.gaps.length, 0);
  x.lotCheck = { lines: { 1: [{ lot: 'SAY1', qty: 100 }] } }; assert.equal(TRACE.back(S, x).conf, 'ok');
  const f = TRACE.forward(S, 'TRAI', 'VA'); assert.deepEqual(f.customers.map((c) => [c.customerId, c.qty]).sort(), [['C1', 100], ['C2', 200]]); assert.deepEqual(f.lots.map((l) => [l.lot, l.remaining]), [['VA', 0], ['M1', 700], ['SAY1', 80]]);
  assert.equal(TRACE.forward(S, 'TRAI', 'VC').customers.length, 0);
});
test('truy xuất nói rõ chỗ đứt nguồn và lô thực giao khác FIFO', () => {
  const { S, post, buy } = plant(); post('openings', { date: '2026-11-30', lines: [{ productId: 'TRAI', lot: 'CU', originalDate: '2026-11-01', qty: 50, price: 1 }] }); buy('2026-12-02', 'B', 100, 20000, 'S2');
  const x = post('outbounds', { date: '2026-12-05', outType: 'Sales', customerId: 'C1', lines: [{ productId: 'TRAI', qty: 40, price: 1 }] }); let t = TRACE.back(S, x); assert.equal(t.conf, 'gap'); assert.equal(t.gaps[0].kind, 'open');
  x.lines[0].realLot = 'B'; t = TRACE.back(S, x); assert.equal(t.conf, 'ok'); assert.equal(t.suppliers[0].supplier.id, 'S2'); assert.equal(TRACE.forward(S, 'TRAI', 'CU').customers.length, 0); assert.equal(TRACE.forward(S, 'TRAI', 'B').customers[0].qty, 40);
  assert.equal(S.derived[pk('TRAI', 'W1')].allocs[0].lot, 'CU', 'sổ kho không đổi');
});
test('nguyên liệu và thành phẩm ở hai kho khác nhau: giá thành, giá vốn, truy xuất vẫn đúng', () => {
  const { S, post, buy, into, out, order, done } = plant(); S.warehouses.push({ id: 'W2', code: 'K2', name: 'Kho thành phẩm', status: 'Active' }); buy('2026-12-20', 'A', 100, 10000, 'S1');
  const p = order('SX1', [{ productId: 'MUI', qty: 40, price: 50000 }], { costs: [{ amount: 200000 }] }); into(p, '2026-12-21', [{ productId: 'TRAI', qty: 100, pickLot: 'A' }]);
  post('adjustments', { date: '2026-12-22', warehouseId: 'W2', prodId: p.id, reason: 'Nhập thành phẩm', lines: [{ adj: 'inc', type: 'IN', productId: 'MUI', lot: 'M', qty: 40, unitCost: 1 }] });
  const x = post('outbounds', { date: '2026-12-23', warehouseId: 'W2', outType: 'Sales', customerId: 'C1', lines: [{ productId: 'MUI', qty: 10, price: 50000 }] }); done(p);
  assert.equal(prodCalc(S, p).units.MUI, 30000); assert.equal(allAllocs(S).filter((a) => a.outboundId === x.id).reduce((s, a) => s + a.totalCost, 0), 300000); assert.equal(val(S, 'MUI'), 900000); assert.ok(checkIntegrity(S).every((c) => c.ok));
  assert.deepEqual(TRACE.back(S, x).suppliers.map((v) => v.supplier.id), ['S1']);
});
test('thuế đầu vào của hàng tự sản xuất: gộp từ nguyên liệu qua nhiều mẻ, chia hết cho hàng bán', () => {
  const w = {}; new Function('window', readFileSync('public/app/taxrule.js', 'utf8'))(w);
  const { S, post, buy, into, out, order, done } = plant(), r = buy('2026-12-18', 'VA', 1000, 30000, 'S1'); buy('2026-12-18', 'VB', 1000, 30000, 'S2');
  S.docs.costs.push({ id: 'CP', status: 'POSTED', receiptId: r.id, lines: [{ type: 'vat', amount: 1500000 }] });
  const p1 = order('SX1', [{ productId: 'MUI', price: 1 }]), i = into(p1, '2026-12-19', [{ productId: 'TRAI', qty: 1000, pickLot: 'VA' }, { productId: 'TRAI', qty: 500, pickLot: 'VB' }]);
  post('returns', { date: '2026-12-19', outboundId: i.id, prodId: p1.id, reason: 'Trả thừa', lines: [{ productId: 'TRAI', lot: 'VA', qty: 200 }] });
  out(p1, '2026-12-20', [{ productId: 'MUI', lot: 'M1', qty: 400, unitCost: 1 }]); done(p1);
  const p2 = order('SX2', [{ productId: 'SAY', price: 1 }]); into(p2, '2026-12-21', [{ productId: 'MUI', qty: 200, pickLot: 'M1' }]); out(p2, '2026-12-22', [{ productId: 'SAY', lot: 'S', qty: 50, unitCost: 1 }]); done(p2);
  const sale = (productId, qty) => post('outbounds', { date: '2026-12-23', outType: 'Sales', customerId: 'C1', lines: [{ productId, qty, price: 1 }] }), v = (o) => w.TAX.vatInOf(S, allAllocs(S), o, (c) => [c.receiptId]);
  const say = sale('SAY', 50); assert.deepEqual(sourceSuppliers(S, say, allAllocs(S)).map((x) => x.id), ['S1', 'S2'], 'API dò được người bán qua hai mẻ');
  assert.equal(v(say), 600000); assert.equal(v(sale('MUI', 100)), 300000); assert.equal(v(sale('TRAI', 200)), 300000);
});
