// Bộ mẫu HTX bóc múi cấp đông: cộng lại độc lập từ chứng từ, soi thời gian mẻ, giấy tờ, thanh toán, sản lượng theo diện tích.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rebuildAll, allLayers, allAllocs, prodCalc, prodDrift, prodWip, checkIntegrity, validateDoc } from '../functions/_lib/engine.js';

const S = JSON.parse(readFileSync('functions/_lib/samples/durian-prod-30d.json', 'utf8')); rebuildAll(S);
const END = S.meta.sampleEnd, sum = (a, f) => a.reduce((s, x) => s + f(x), 0), posted = (k) => S.docs[k].filter((d) => d.status === 'POSTED'), days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const amt = (d) => sum(d.lines, (l) => l.qty * l.price), done = S.productions.filter((p) => p.status === 'DONE'), near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, (m || '') + ' ' + a + ' ≠ ' + b);

test('đủ 30 ngày, chứng từ hợp lệ, không âm kho, mọi ngày không ở tương lai', () => {
  const all = Object.entries(S.docs).flatMap(([k, v]) => v.map((d) => ({ k, d }))); assert.ok(all.length > 100);
  for (const { k, d } of all) { assert.ok(days(d.date, END) >= 0 && days(d.date, END) <= 30, d.no); assert.deepEqual(validateDoc(S, k, d, {}), [], d.no); }
  assert.deepEqual(Object.values(S.derived).flatMap((r) => r.errors || []), []); assert.ok(allLayers(S).every((l) => l.remaining > -1e-6)); void checkIntegrity;
});
test('tiền vào bằng tiền ra: mua + chi phí = giá vốn + tồn + đang làm + hủy + hao hụt', () => {
  const buy = sum(posted('receipts'), amt), cap = sum(posted('costs'), (d) => sum(d.lines.filter((l) => l.capitalize), (l) => l.amount)), made = sum(done, (p) => sum(p.costs, (c) => c.amount) - sum(p.byproducts, (b) => b.amount) - (p.abnormal || 0));
  const A = allAllocs(S), sale = sum(A.filter((a) => !a.prodId && a.outboundId && S.docs.outbounds.some((o) => o.id === a.outboundId)), (a) => (a.qty - (a.returnedQty || 0)) * a.unitCost), stock = sum(allLayers(S), (l) => l.remaining * l.unitCost), wip = sum(S.productions, (p) => prodWip(S, p));
  const other = sum(A.filter((a) => !S.docs.outbounds.some((o) => o.id === a.outboundId)), (a) => a.qty * a.unitCost); // phiếu hủy, điều chỉnh giảm
  const lost = other || sum(posted('disposals').concat(posted('adjustments').filter((d) => !d.prodId)).flatMap((d) => d.lines), (l) => l.qty * allLayers(S).find((x) => x.lot === l.lot && x.productId === l.productId).unitCost);
  // Mẻ chờ hoàn tất nhập kho theo giá tạm đã gồm công, điện, bao bì chưa ghi sổ: trừ phần chưa ghi đó ra
  const temp = sum(S.productions.filter((p) => p.status === 'OPEN'), (p) => { const c = prodCalc(S, p); return prodWip(S, p) + sum(c.rows, (r) => r.tempValue) - c.material; });
  near(buy + cap + made + temp, sale + stock + wip + lost, 50, 'cân đối giá trị'); assert.ok(wip > 0);
});
test('giá thành đã chốt khớp tính lại; kg vào bằng kg xuất cho mẻ', () => {
  assert.equal(S.productions.length, 12); assert.equal(done.length, 10);
  for (const p of done) { assert.equal(prodDrift(S, p), 0, p.no); const c = prodCalc(S, p); near(sum(c.rows, (r) => r.cost), c.material + c.other - c.by - c.abnormal, 1, p.no); }
});
test('mẻ đúng quy trình: 3 đến 4 ngày, ủ chín trước khi bóc, đông -35°C trên 1 giờ, tâm -18°C rồi mới đóng gói; thu hồi quanh 30%', () => {
  for (const p of done) {
    const c = prodCalc(S, p), out = c.outs.map((o) => o.date).sort().at(-1); assert.equal(days(p.date, out), 3, p.no);
    const t = (f) => p.logs.find(f).at, u = t((l) => l.stage === 'Ủ chín'), b = t((l) => l.stage === 'Rửa, bóc múi'), f = t((l) => l.stage === 'Cấp đông' && l.temp <= -35), k = t((l) => l.stage === 'Cấp đông' && l.temp === -18), g = t((l) => l.stage === 'Đóng gói'), h = (x, y) => (Date.parse(y) - Date.parse(x)) / 36e5;
    assert.ok(h(u, b) >= 36 && h(u, b) <= 72, p.no + ' ủ'); assert.ok(h(b, f) <= 10); assert.ok(h(f, k) >= 1); assert.ok(g > k);
    const kg = sum(c.inputs, (a) => a.net), y = sum(c.outs, (o) => o.qty) / kg; assert.ok(kg > 7000 && kg < 10500, p.no + ' ' + kg); assert.ok(y > .28 && y < .33, p.no + ' ' + y); assert.ok(sum(c.outs, (o) => o.qty) + p.byproducts[0].qty < kg);
    const main = c.rows[0], price = p.outs[0].price; assert.ok(main.unit < price && main.unit > price * .65, p.no + ' giá thành ' + main.unit);
  }
});
test('không để trái tươi nằm kho quá 4 ngày, hàng bán ra chỉ lấy lô đã có phiếu kiểm nghiệm', () => {
  for (const l of allLayers(S).filter((x) => x.warehouseId === 'W1' && x.remaining > 0.001)) assert.ok(days(l.receiptDate, END) <= 4, l.lot);
  for (const o of posted('outbounds').filter((d) => d.containerNo)) for (const l of o.lines) { const k = S.dossiers.find((d) => d.type === 'kiemlo' && d.lot === l.pickLot); assert.ok(k && k.issued <= o.date, l.pickLot); assert.ok(l.qty > 0); }
  for (const o of posted('outbounds').filter((d) => d.containerNo)) { const kg = sum(o.lines, (l) => l.qty); assert.ok(kg <= 12000 && kg >= 9000); assert.equal(kg % 10, 0); }
});
test('mua bán đúng quy định: chuyển khoản từ 5 triệu một ngày, đủ CCCD, sản lượng hợp với diện tích, bán ra có hóa đơn trong ngày', () => {
  for (const r of posted('receipts')) { const s = S.suppliers.find((x) => x.id === r.supplierId), P = S.payments.filter((p) => (p.docIds || []).includes(r.id)); if (P.length) near(sum(P, (p) => p.amount), amt(r), 1, r.no); if (amt(r) >= 5e6) assert.ok(P.every((p) => p.method === 'Chuyển khoản'), r.no); assert.ok(r.purchaseDoc === 'invoice' ? r.invoiceNo : r.bkNo && /^\d{12}$/.test(s.idNo) && s.address, r.no); assert.ok(s.msvt); }
  for (const s of S.suppliers.filter((x) => x.area)) { const kg = sum(posted('receipts').filter((r) => r.supplierId === s.id), (r) => sum(r.lines, (l) => l.qty)); assert.ok(kg <= s.planQty && s.planQty / s.area / 1000 <= 17, s.name + ' ' + kg + '/' + s.planQty); }
  for (const o of posted('outbounds').filter((d) => d.outType === 'Sales' && !d.containerNo)) assert.ok(o.vatNo && o.taxInfo.vatDate === o.date, o.no);
  const x = posted('outbounds').find((d) => (d.exportInfo || {}).customsDate); assert.ok(x.exportInfo.vatDate >= x.exportInfo.customsDate); near(sum(S.payments.filter((p) => p.docIds.includes(x.id)), (p) => p.amount), amt(x), 1);
  const nos = posted('outbounds').map((o) => o.vatNo || (o.exportInfo || {}).vatNo).filter(Boolean); assert.equal(new Set(nos).size, nos.length);
});
