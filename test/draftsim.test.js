// Tổng quan "Gồm chứng từ nháp": mô phỏng ghi sổ mọi chứng từ chưa ghi sổ, không đổi dữ liệu gốc.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { docPairs, replay, pk, rebuildAll, allAllocs, allLayers } from '../functions/_lib/engine.js';

const window = {};
new Function('window', readFileSync('public/app/draftsim.js', 'utf8'))(window);
const sim = (S) => window.draftSim(S, { docPairs, replay, pk });

let seq = 0;
const doc = (id, status, date, lines, extra) => ({ id, no: id, seq: ++seq, status, date, warehouseId: 'W1', lines: lines.map((l, i) => ({ lineNo: i + 1, ...l })), ...extra });
function state(docs) {
  const S = { products: [{ id: 'P1' }], warehouses: [{ id: 'W1' }], settings: {}, derived: {},
    docs: { openings: [], receipts: [], costs: [], outbounds: [], returns: [], disposals: [], adjustments: [], ...docs } };
  rebuildAll(S); return S;
}
const cogs = (S, id) => allAllocs(S).filter((a) => a.outboundId === id).reduce((s, a) => s + a.totalCost, 0);
const left = (S) => allLayers(S).reduce((s, L) => s + L.remaining, 0);

test('phiếu nháp, chờ duyệt, đã duyệt được tính FIFO như đã ghi sổ; dữ liệu gốc giữ nguyên', () => {
  const S = state({
    receipts: [doc('N1', 'POSTED', '2026-12-01', [{ productId: 'P1', lot: 'A', qty: 100, price: 10 }]), doc('N2', 'DRAFT', '2026-12-02', [{ productId: 'P1', lot: 'B', qty: 50, price: 20 }]), doc('N3', 'CANCELLED', '2026-12-02', [{ productId: 'P1', lot: 'C', qty: 999, price: 1 }])],
    outbounds: [doc('X1', 'SUBMITTED', '2026-12-03', [{ productId: 'P1', qty: 80, price: 30 }]), doc('X2', 'APPROVED', '2026-12-04', [{ productId: 'P1', qty: 40, price: 30 }])],
  });
  const before = JSON.stringify(S), r = sim(S);
  assert.equal(JSON.stringify(S), before);
  assert.equal(cogs(r.S, 'X1'), 800); // 80 × 10
  assert.equal(cogs(r.S, 'X2'), 600); // 20 × 10 + 20 × 20
  assert.equal(left(r.S), 30); assert.equal(left(S), 100);
  assert.equal(r.used.length, 3); assert.deepEqual([r.shorts, r.others, r.skipped], [[], [], []]);
});

test('phiếu xuất vượt tồn: giá vốn ước theo giá nhập bình quân, không bằng 0', () => {
  const S = state({ receipts: [doc('N1', 'POSTED', '2026-12-01', [{ productId: 'P1', lot: 'A', qty: 10, price: 10 }]), doc('N2', 'POSTED', '2026-12-01', [{ productId: 'P1', lot: 'B', qty: 30, price: 20 }])],
    outbounds: [doc('X1', 'DRAFT', '2026-12-03', [{ productId: 'P1', qty: 100, price: 30 }])] });
  const r = sim(S);
  assert.equal(r.shorts.length, 1); assert.equal(r.shorts[0].short, 60);
  assert.equal(cogs(r.S, 'X1'), 1750); // (10×10 + 30×20) / 40 = 17,5
});

test('chi phí thu mua nháp vào giá vốn; bản nháp thiếu thông tin bị bỏ qua và được liệt kê', () => {
  const S = state({ receipts: [doc('N1', 'POSTED', '2026-12-01', [{ productId: 'P1', lot: 'A', qty: 10, price: 10 }]), doc('N2', 'DRAFT', '2026-12-02', [{ productId: '', qty: '', price: '' }])],
    outbounds: [doc('X1', 'POSTED', '2026-12-03', [{ productId: 'P1', qty: 10, price: 30 }]), doc('X2', 'DRAFT', '2026-12-03', [{ productId: 'P1', qty: 5 }], { warehouseId: '' })],
    costs: [doc('C1', 'DRAFT', '2026-12-02', [{ type: 'freight', amount: 50, capitalize: true, sign: 1, alloc: { 1: 50 } }], { receiptIds: ['N1'], warehouseId: undefined })] });
  const r = sim(S);
  assert.equal(cogs(S, 'X1'), 100); assert.equal(cogs(r.S, 'X1'), 150);
  assert.deepEqual(r.skipped.map((x) => x.d.id).sort(), ['N2', 'X2']);
});
