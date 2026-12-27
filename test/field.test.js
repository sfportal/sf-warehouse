// Nhận phiếu hiện trường ở máy chủ: gửi lặp không nhân đôi, tự sinh số phiếu và LOT, chỉ nhận trường đã biết.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addFieldDoc } from '../functions/_lib/field.js';

const state = (settings = { requireApproval: true }) => ({ settings, meta: { idn: 0, seq: 0, counters: {} }, products: [{ id: 'P1', code: 'P1', unit: 'kg', status: 'Active', trackLot: true }], warehouses: [{ id: 'W1', code: 'W1', status: 'Active' }],
  suppliers: [{ id: 'S1', code: 'NV001', name: 'Vườn A', status: 'Active' }], customers: [{ id: 'C1', code: 'C001', name: 'Đại lý', status: 'Active' }], locations: [], users: [], audit: [], docs: {} });
const who = { id: 'U7', name: 'NV cân', role: 'Thu mua hiện trường' };
const body = (x = {}) => ({ uid: 'a'.repeat(20), flow: 'buy', submit: true, doc: { date: '2026-12-28', warehouseId: 'W1', supplierId: 'S1', payMethod: 'Tiền mặt', lines: [{ productId: 'P1', qty: '150', price: '70000', weighs: [100, 55], tare: 5 }] }, ...x });

test('gửi lặp cùng uid chỉ ra một phiếu; người khác trùng uid vẫn là phiếu riêng', () => {
  const S = state(), a = addFieldDoc(S, body(), who), b = addFieldDoc(S, body(), who);
  assert.equal(b.id, a.id); assert.ok(b.duplicate); assert.equal(S.docs.receipts.length, 1); assert.equal(a.status, 'SUBMITTED');
  assert.notEqual(addFieldDoc(S, body(), { ...who, id: 'U8' }).id, a.id);
});
test('LOT tự sinh, không trùng giữa hai phiếu cùng ngày; giữ từng lần cân', () => {
  const S = state(); addFieldDoc(S, body(), who); addFieldDoc(S, body({ uid: 'b'.repeat(20) }), who);
  const [x, y] = S.docs.receipts.map((d) => d.lines[0]); assert.equal(x.lot, 'NV001-261228-01'); assert.equal(y.lot, 'NV001-261228-02'); assert.deepEqual(x.weighs, [100, 55]); assert.equal(S.docs.receipts[0].createdBy, 'NV cân');
});
test('người gửi không đặt được trạng thái, số phiếu, người lập, trường lạ', () => {
  const S = state(), b = body(); Object.assign(b.doc, { status: 'POSTED', no: 'NK999', createdBy: 'Giám đốc', postedBy: 'X', history: [{ to: '<img>' }], la: 1 }); b.doc.lines[0].allocCost = 9;
  addFieldDoc(S, b, who); const d = S.docs.receipts[0]; assert.equal(d.status, 'SUBMITTED'); assert.notEqual(d.no, 'NK999'); assert.equal(d.createdBy, 'NV cân'); assert.equal(d.postedBy, undefined); assert.equal(d.la, undefined); assert.equal(d.lines[0].allocCost, undefined); assert.equal(d.history.length, 1);
});
test('người bán mới tạo cùng phiếu, gửi lặp không tạo thêm', () => {
  const S = state(), b = body({ party: { name: 'Hộ mới', phone: '09', idNo: '066', status: 'X' } }); addFieldDoc(S, b, who); addFieldDoc(S, b, who);
  assert.equal(S.suppliers.length, 2); assert.equal(S.suppliers[1].status, 'Active'); assert.equal(S.docs.receipts[0].supplierId, S.suppliers[1].id);
});
test('chưa hợp lệ thì giữ nháp kèm lý do, dữ liệu hỏng thì từ chối', () => {
  const S = state({ requireApproval: true, requireLocation: true }), r = addFieldDoc(S, body(), who); assert.equal(r.status, 'DRAFT'); assert.match(r.warn, /vị trí/);
  assert.equal(addFieldDoc(state({}), body(), who).status, 'DRAFT');
  for (const x of [{ flow: 'x' }, { uid: 'ngan' }, { doc: { ...body().doc, date: 'hom nay' } }, { doc: { ...body().doc, lines: [] } }, { doc: { ...body().doc, lines: [{ productId: 'P1', qty: -1 }] } }, { party: { name: ' ' } }]) assert.throws(() => addFieldDoc(state(), body(x), who), (e) => e.status === 400, JSON.stringify(x));
});
