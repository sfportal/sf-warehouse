// Bộ mẫu HTX Xanh Krông Pắc: tính lại kho, tiền, giá thành, công nợ từ chứng từ gốc bằng phép cộng riêng, không dùng bộ tính kho của ứng dụng;
// rồi soi mùa vụ, sản lượng, chứng từ thuế, đủ các tình huống, và gói tệp, chữ ký số đi kèm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { rebuildAll, allLayers, allLedger, prodCalc, prodDrift, prodWip, checkIntegrity, validateDoc } from '../functions/_lib/engine.js';
import { readPack } from '../functions/_lib/samples/files.js';
import { verifyPdf, sha256, toHex } from '../functions/_lib/kyso/pades.js';

globalThis.window = globalThis; for (const f of ['dinhmuc', 'trace']) vm.runInThisContext(readFileSync('public/app/' + f + '.js', 'utf8'));
const S = JSON.parse(readFileSync('functions/_lib/samples/htx-krongpac-2026.json', 'utf8')); rebuildAll(S);
const END = S.meta.sampleEnd, sum = (a, f) => a.reduce((s, x) => s + f(x), 0), ok = (d) => d.status === 'POSTED', posted = (k) => S.docs[k].filter(ok), amt = (d) => sum(d.lines, (l) => l.qty * l.price), prod = (id) => S.products.find((p) => p.id === id);
const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, (m || '') + ' ' + a + ' ≠ ' + b), days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

/** Sổ kho viết lại từ đầu: hàng đợi nhập trước xuất trước theo ngày rồi số thứ tự, có lô chỉ định. */
function soKho() {
  const Q = new Map(), out = {}, take = [], q = (p, w) => Q.get(p + w) || Q.set(p + w, []).get(p + w), cap = new Map();
  posted('costs').forEach((c) => { const n = c.receiptId, r = S.docs.receipts.find((x) => x.id === n); c.lines.filter((l) => ['freight', 'loading'].includes(l.type)).forEach((l) => r.lines.forEach((x) => { const k = n + '|' + x.lineNo; cap.set(k, (cap.get(k) || 0) + (l.alloc[x.lineNo] || 0)); })); });
  const rank = { openings: 0, receipts: 1, returns: 2, adjustments: 3, outbounds: 4, disposals: 5 }, E = Object.keys(rank).flatMap((k) => posted(k).map((d) => ({ k, d })));
  const inn = (d) => d.lines.every((l) => l.type === 'IN' || l.adj === 'inc');
  E.sort((a, b) => a.d.date.localeCompare(b.d.date) || a.d.seq - b.d.seq);
  for (const { k, d } of E) for (const l of d.lines) { const A = q(l.productId, d.warehouseId);
    if (k === 'openings') A.push({ lot: l.lot, q: l.qty, c: l.price, t: l.originalDate }); else if (k === 'receipts') A.push({ lot: l.lot, q: l.qty, c: l.price + (cap.get(d.id + '|' + l.lineNo) || 0) / l.qty, t: d.date });
    else if (k === 'adjustments' && inn(d)) A.push({ lot: l.lot, q: l.qty, c: l.unitCost, t: d.date, prod: d.prodId, pid: l.productId }); else if (k === 'returns') { const s = take.filter((x) => x.doc === d.outboundId && x.pid === l.productId && x.L.lot === l.lot).at(-1); s.L.q += l.qty; s.back += l.qty; }
    else { let n = l.qty; const lot = l.pickLot || (k !== 'outbounds' && l.lot); for (const L of A.filter((x) => x.q > 1e-9 && (!lot || x.lot === lot)).sort((a, b) => a.t.localeCompare(b.t))) { const t = Math.min(n, L.q); L.q -= t; n -= t; take.push({ doc: d.id, pid: l.productId, L, q: t, back: 0, d, k }); if (n < 1e-9) break; } assert.ok(n < 1e-6, d.no + ' thiếu hàng ' + n); } }
  Q.forEach((A, k) => { out[k] = sum(A, (x) => x.q); }); return { Q, ton: out, take };
}
const K = soKho();

test('chứng từ hợp lệ, trong vụ 01/8 đến 31/12/2026, sổ kho khớp từng lô, không âm', () => {
  assert.equal(S.meta.keepDates, true); const all = Object.entries(S.docs).flatMap(([k, v]) => v.map((d) => ({ k, d }))); assert.ok(all.length > 350);
  for (const { k, d } of all) { assert.ok(d.date >= '2026-08-01' && d.date <= END, d.no); if (d.status !== 'CANCELLED') assert.deepEqual(validateDoc(S, k, d, {}), [], d.no); for (const h of d.history) assert.ok(S.users.some((u) => u.name === h.by), d.no); }
  assert.ok(checkIntegrity(S).every((x) => x.ok)); assert.deepEqual(Object.values(S.derived).flatMap((r) => r.errors || []), []); assert.ok(allLayers(S).every((l) => l.remaining > -1e-6));
  const nos = Object.values(S.docs).flat().map((d) => d.no).concat(S.payments.map((p) => p.no)); assert.equal(new Set(nos).size, nos.length);
});
test('tồn kho cộng tay từng mặt hàng, từng kho bằng tồn của phần mềm', () => {
  for (const w of S.warehouses) for (const p of S.products) { const r = S.derived[p.id + '|' + w.id]; near(K.ton[p.id + w.id] || 0, r ? sum(r.layers, (l) => l.remaining) : 0, 1e-6, w.code + ' ' + p.code); }
});
test('tiền không tự sinh, tự mất: đầu kỳ + mua + chi phí = giá vốn + tồn + đang làm + hủy, hao, dùng nội bộ', () => {
  const v = (f) => sum(allLedger(S).filter(f), (x) => x.value), pid = new Set(['outbounds', 'returns', 'adjustments'].flatMap((k) => S.docs[k].filter((d) => d.prodId).map((d) => d.id)));
  const vao = sum(posted('openings').concat(posted('receipts')), amt) + sum(posted('costs'), (c) => sum(c.lines.filter((l) => ['freight', 'loading'].includes(l.type)), (l) => l.amount));
  const done = S.productions.filter((p) => p.status === 'DONE'), them = sum(done, (p) => sum(p.costs, (c) => c.amount) - sum(p.byproducts, (b) => b.amount) - (p.abnormal || 0)), ra = -v((x) => !pid.has(x.docId) && x.value < 0) - v((x) => !pid.has(x.docId) && x.type === 'Hoàn hàng');
  const cho = sum(S.productions.filter((p) => p.status === 'OPEN'), (p) => { const c = prodCalc(S, p); return prodWip(S, p) + sum(c.rows, (r) => r.tempValue) - c.material; }), ton = sum(allLayers(S), (l) => l.remaining * l.unitCost), wip = sum(S.productions, (p) => prodWip(S, p));
  near(vao + them + cho, ra + ton + wip, 400, 'cân đối');
});
test('giá thành từng mẻ tính lại đúng, so được với công thức; có mẻ vượt mức, mất điện, đang làm, chờ hoàn tất', () => {
  const N = globalThis.NORM, bad = [];
  for (const p of S.productions) { const c = prodCalc(S, p); assert.equal(prodDrift(S, p), 0, p.no); if (p.status !== 'DONE') continue;
    const lay = K.take.filter((t) => t.d.prodId === p.id && t.k === 'outbounds'), nl = sum(lay.filter((t) => t.L.prod == null), (t) => (t.q - t.back) * t.L.c), ban = sum(lay.filter((t) => t.L.prod), (t) => { const m = S.productions.find((x) => x.id === t.L.prod); return (t.q - t.back) * m.costed.units[t.pid]; });
    near(p.costed.material, nl + ban, 30, p.no + ' nguyên liệu'); near(p.costed.total, nl + ban + sum(p.costs, (x) => x.amount) - sum(p.byproducts, (b) => b.amount) - (p.abnormal || 0), 30, p.no + ' giá thành'); near(sum(p.costed.rows, (r) => r.cost), p.costed.total, 1);
    const cmp = N.compare(p.std, c.inputs.map((a) => ({ productId: a.productId, qty: a.net, cost: a.cost })), c.outs, prod); if (cmp.bad.some((r) => r.level === 'over')) bad.push(p.no); assert.ok(!cmp.bad.some((r) => ['miss', 'extra'].includes(r.level)), p.no);
    const kgIn = sum(c.inputs.filter((a) => prod(a.productId).unit === 'Kg'), (a) => a.net), kgOut = sum(c.outs, (o) => o.qty * prod(o.productId).weightKg), y = kgOut / kgIn; assert.ok(y > .27 && y < .335, p.no + ' thu hồi ' + y); if (p.recipeId > 'CT2') assert.ok(kgIn / kgOut >= 3 && kgIn / kgOut <= 4); }
  assert.ok(bad.length >= 1 && bad.length <= 4, bad.join()); assert.ok(new Set(S.productions.map((p) => p.std.no + p.std.ver)).size >= 5); assert.ok(S.productions.some((p) => p.abnormal > 0));
  const open = S.productions.filter((p) => p.status === 'OPEN'); assert.ok(open.some((p) => prodCalc(S, p).outs.length) && open.some((p) => !prodCalc(S, p).outs.length));
});
test('công nợ: tiền trả không vượt tiền hàng, cấn trừ hai bên bằng nhau, có nợ quá hạn, trả một phần, ứng trước', () => {
  const P = S.payments.filter((p) => p.status !== 'CANCELLED'), no = (kind, party, key) => new Map(S[party === 'customer' ? 'customers' : 'suppliers'].map((x) => [x.id, sum(posted(kind).filter((d) => d[key] === x.id && (kind === 'receipts' || d.outType === 'Sales')), (d) => Math.round(amt(d))) - sum(P.filter((p) => p.party === party && p.partyId === x.id), (p) => p.amount)]));
  const tra = no('receipts', 'supplier', 'supplierId'), thu = no('outbounds', 'customer', 'customerId'); for (const [id, v] of [...tra, ...thu]) assert.ok(v > -1, id + ' trả dư ' + v);
  assert.ok(sum([...tra.values()], (v) => v) > 1e8 && sum([...thu.values()], (v) => v) > 5e8); const ct = P.filter((p) => p.method === 'Cấn trừ công nợ'); assert.ok(ct.length >= 20); near(sum(ct.filter((p) => p.type === 'PAY'), (p) => p.amount), sum(ct.filter((p) => p.type === 'RECEIPT'), (p) => p.amount), 0);
  for (const r of ct.filter((p) => p.type === 'RECEIPT')) assert.ok(ct.some((p) => p.type === 'PAY' && p.partyId === 'S' + r.partyId.slice(1) && p.amount === r.amount), r.no);
  for (const o of posted('outbounds').filter((d) => d.outType === 'Sales')) { const v = sum(P.filter((p) => p.docIds.includes(o.id) && p.docIds.length === 1), (p) => p.amount); assert.ok(v <= amt(o) + 1, o.no); }
  assert.ok(posted('outbounds').filter((o) => o.outType === 'Sales' && o.dueDate < END && !P.some((p) => p.docIds.includes(o.id))).length >= 2); assert.ok(P.every((p) => p.amount > 0 && p.date <= END)); assert.ok(S.payments.some((p) => p.status === 'CANCELLED'));
});
test('đúng mùa vụ và sức của vườn: sản lượng không quá đăng ký, trái tươi không nằm kho quá 4 ngày, giá trong khoảng thị trường', () => {
  for (const s of S.suppliers.filter((x) => x.area)) { const kg = sum(posted('receipts').filter((r) => r.supplierId === s.id), (r) => sum(r.lines, (l) => l.qty)); assert.ok(kg <= s.planQty && s.planQty / s.area <= 17000, s.name + ' ' + kg); }
  for (const l of allLayers(S).filter((x) => /^P[1-5]$/.test(x.productId) && x.remaining > .001)) assert.ok(days(l.receiptDate, END) <= 4, l.lot);
  const G = { P1: [70, 102], P2: [55, 82], P3: [25, 39], P4: [44, 52], P5: [25, 30] }; for (const r of posted('receipts')) for (const l of r.lines) if (G[l.productId]) assert.ok(l.price >= G[l.productId][0] * 1000 && l.price <= G[l.productId][1] * 1000, r.no + ' ' + l.price);
  for (const o of posted('outbounds').filter((d) => d.containerNo)) { const kg = sum(o.lines, (l) => l.qty); assert.ok(kg >= 8000 && kg <= 18000, o.no + ' ' + kg); for (const l of o.lines) assert.ok(amt({ lines: [l] }) > 0 && l.pickLot); }
  for (const p of S.products.filter((x) => /^P([6-9]|1\d)$/.test(x.id))) { const sale = posted('outbounds').filter((d) => d.outType === 'Sales'), q = sale.flatMap((d) => d.lines.filter((l) => l.productId === p.id)); if (!q.length) continue; const cost = K.take.filter((t) => t.pid === p.id && t.d.outType === 'Sales'), gia = sum(q, (l) => l.qty * l.price) / sum(q, (l) => l.qty), von = sum(cost, (t) => t.q * (t.L.prod ? S.productions.find((x) => x.id === t.L.prod).costed ? S.productions.find((x) => x.id === t.L.prod).costed.units[p.id] : t.L.c : t.L.c)) / sum(cost, (t) => t.q); assert.ok(gia > von * 1.04 && gia < von * 1.75, p.code + ' bán ' + Math.round(gia) + ' vốn ' + Math.round(von)); }
});
test('chứng từ thuế: bảng kê, hóa đơn, chuyển khoản; chỉ một lần tiền mặt vượt ngưỡng để thấy cảnh báo', () => {
  const nos = posted('outbounds').map((o) => o.vatNo || (o.exportInfo || {}).vatNo).filter(Boolean); assert.equal(new Set(nos).size, nos.length); const rui = [];
  for (const r of posted('receipts')) { const s = S.suppliers.find((x) => x.id === r.supplierId); assert.ok(r.purchaseDoc === 'invoice' ? r.invoiceNo && s.tax : r.bkNo && /^\d{12}$/.test(s.idNo) && s.address, r.no); if (amt(r) >= 5e6 && S.payments.some((p) => p.docIds.includes(r.id) && p.method === 'Tiền mặt') && !s.hardArea) rui.push(r.no); }
  assert.equal(rui.length, 1); const thieu = posted('outbounds').filter((o) => o.outType === 'Sales' && !o.containerNo && !o.vatNo); assert.equal(thieu.length, 1);
  for (const o of posted('outbounds').filter((d) => (d.exportInfo || {}).customsDate)) assert.ok(o.exportInfo.vatDate >= o.exportInfo.customsDate && o.exportInfo.vatDate <= END, o.no);
});
test('đủ tình huống để chủ hợp tác xã xem từng tính năng', () => {
  const st = (k, s) => S.docs[k].filter((d) => d.status === s).length; assert.ok(st('receipts', 'SUBMITTED') && st('outbounds', 'SUBMITTED') && st('outbounds', 'DRAFT') && st('outbounds', 'CANCELLED')); for (const k of ['openings', 'costs', 'returns', 'disposals', 'adjustments']) assert.ok(posted(k).length, k);
  assert.ok(S.counts.some((c) => c.status === 'SUBMITTED' && c.lines.some((l) => l.cause === 'cho')) && S.counts.filter((c) => c.status === 'APPROVED').length >= 5); assert.ok(posted('outbounds').some((d) => d.collect)); assert.ok(posted('outbounds').some((d) => d.lotCheck)); assert.ok(posted('outbounds').some((d) => d.delivery && d.delivery.status === 'transit'));
  assert.ok(posted('disposals').some((d) => !d.approver)); assert.ok(S.dossiers.some((d) => d.expires && d.expires < END)); assert.ok(allLayers(S).some((l) => l.remaining > 0 && l.expDate && days(END, l.expDate) < 90)); assert.equal(Object.keys(S.taxBook).filter((k) => k.startsWith('close:')).length, 4);
  for (const m of ['Sales', 'Internal', 'Production', 'Custom']) assert.ok(posted('outbounds').some((d) => d.outType === m), m);
});
test('gói tệp: mỗi tệp gắn đúng chứng từ, mỗi nhóm không quá 3 tệp; chữ ký số còn nguyên, chứng thư ghi rõ thử nghiệm', async () => {
  const b = readFileSync('public/mau/htx-krongpac-2026.bin'), K2 = readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), n = {};
  for (const f of K2.files) { const L = f.kind === 'dossiers' ? S.dossiers : S.docs[f.kind]; assert.ok(L.some((d) => d.id === f.doc), f.name); const k = f.kind + f.doc + f.cat; n[k] = (n[k] || 0) + 1; assert.ok(n[k] <= 3 && f.b[1] < 1048576); assert.equal(new TextDecoder().decode(K2.bytes(f.b).slice(0, 5)), '%PDF-'); }
  const co = new Set(K2.files.filter((f) => f.kind === 'receipts').map((f) => f.doc)); assert.equal(posted('receipts').filter((r) => !co.has(r.id)).length, 3);
  const ky = K2.docs.filter((d) => d.s); assert.equal(ky.length, 6); assert.equal(K2.docs.length, 9); assert.match(new TextDecoder('latin1').decode(Uint8Array.from(atob(K2.cert.b64), (c) => c.charCodeAt(0))), /KH/);
  for (const d of ky) { const u = new Uint8Array(K2.bytes(d.s)), v = (await verifyPdf(u)).at(-1); assert.ok(v.ok && v.demo && v.certValidAtSigning, d.title); assert.equal(toHex(await sha256(u)), d.ssha); }
});
test('truy xuất container: đủ mã số vùng trồng, nơi bán bao bì không bị tính là thiếu; chỉ container cuối còn một vườn chưa có mã', () => {
  const C = posted('outbounds').filter((o) => o.containerNo), thieu = (o) => globalThis.TRACE.back(S, o).suppliers.filter((x) => !x.pack && !x.supplier.msvt).map((x) => x.supplier.id);
  C.slice(0, -1).forEach((o) => assert.deepEqual(thieu(o), [], o.no)); assert.deepEqual(thieu(C.at(-1)), ['S29']); assert.ok(globalThis.TRACE.back(S, C.at(-1)).suppliers.some((x) => x.pack));
});
test('xét nghiệm: container trái tươi có phiếu riêng, container đông lạnh mọi lô đều đạt trước ngày đi; không còn giấy buôn bán phân bón', () => {
  const D = S.dossiers, dat = (d) => d && Object.values(d.tests).every((v) => v === 'ok') && d.sampled <= d.issued;
  for (const o of posted('outbounds').filter((x) => x.containerNo)) { if (o.warehouseId === 'W1') { const d = D.find((x) => x.scope === 'order' && x.refId === o.id); assert.ok(dat(d) && d.issued <= o.date, o.no); }
    else for (const l of o.lines) { const d = D.find((x) => x.type === 'kiemlo' && x.lot === l.pickLot && x.refId === l.productId && !x.replaced); assert.ok(dat(d) && d.issued <= o.date, o.no + ' ' + l.pickLot); } }
  assert.ok(D.some((d) => d.replaced && d.tests && d.tests.visinh === 'fail')); assert.ok(!D.some((d) => d.type === 'phanbon')); assert.equal(D.filter((d) => d.type === 'luuhanh').length, 4);
});
