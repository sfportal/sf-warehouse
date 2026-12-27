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
const banHang = () => { const S = state(); S.products.push({ id: 'P2', code: 'P2', unit: 'Lon', status: 'Active' });
  S.docs.outbounds = [{ id: 'D1', no: 'XK001', seq: 1, date: '2026-12-28', status: 'APPROVED', outType: 'Sales', customerId: 'C1', warehouseId: 'W1', history: [], delivery: { status: 'transit', vehicle: '47C-1', note: 'Gọi trước' }, lines: [{ lineNo: 1, productId: 'P2', qty: 48, price: 1000 }] }]; return S; };
const giao = (x = {}) => ({ uid: 'g'.repeat(20), flow: 'dlv', doc: { id: 'D1', date: '2026-12-28', fieldAt: '2026-12-28T02:00:00Z', receiver: 'Anh Ba', lines: [{ lineNo: 1, qty: 48, realLot: 'L9' }], ...x } });

test('giao theo phiếu có sẵn: giữ thông tin xe văn phòng đã ghi, không đổi số liệu phiếu, chỉ xác nhận một lần', () => {
  const S = banHang(), r = addFieldDoc(S, giao({ collect: { amount: 48000, method: 'Tiền mặt' } }), who), d = S.docs.outbounds[0];
  assert.ok(r.delivered); assert.equal(d.status, 'APPROVED'); assert.equal(d.lines[0].qty, 48); assert.equal(d.delivery.vehicle, '47C-1'); assert.equal(d.delivery.status, 'done'); assert.equal(d.delivery.doneAt, '2026-12-28T09:00');
  assert.equal(d.delivery.lines[0].realLot, 'L9'); assert.equal(d.collect.amount, 48000); assert.equal(d.collect.by, 'NV cân');
  assert.ok(addFieldDoc(S, giao(), who).duplicate); assert.throws(() => addFieldDoc(S, { ...giao(), uid: 'h'.repeat(20) }, who), /đã được NV cân xác nhận giao/);
});
test('giao thiếu thì báo có vấn đề; giao vượt, lô hết hạn, phiếu nháp thì từ chối', () => {
  const S = banHang(); addFieldDoc(S, giao({ lines: [{ lineNo: 1, qty: 40 }] }), who); assert.equal(S.docs.outbounds[0].delivery.status, 'issue'); assert.match(S.docs.outbounds[0].delivery.note, /Gọi trước.*Giao thiếu 1 dòng/);
  assert.throws(() => addFieldDoc(banHang(), giao({ lines: [{ lineNo: 1, qty: 49 }] }), who), /từ 0 đến 48/);
  assert.throws(() => addFieldDoc(banHang(), giao({ lines: [{ lineNo: 1, qty: 1, realLot: 'L1', realExp: '2026-12-01' }] }), who), /hết hạn/);
  const N = banHang(); N.docs.outbounds[0].status = 'DRAFT'; assert.throws(() => addFieldDoc(N, giao(), who), /không giao được/);
});
test('nhập nhanh giữ nháp, người lập bổ sung giá rồi mới gửi duyệt; người khác hoặc bản đã bị sửa thì không', () => {
  const S = state(), b = body({ quick: true, submit: false }); b.doc.lines[0].price = ''; const r = addFieldDoc(S, b, who), d = S.docs.receipts[0]; assert.equal(d.status, 'DRAFT'); assert.equal(d.todo, true);
  const them = (x) => body({ uid: 'e'.repeat(20), edit: r.id, ...x });
  assert.throws(() => addFieldDoc(S, them(), { ...who, id: 'U8' }), /Không tìm thấy/); assert.throws(() => addFieldDoc(S, them({ base: 'cu' }), who), /vừa sửa/);
  const k = addFieldDoc(S, them(), who); assert.equal(k.id, r.id); assert.equal(k.status, 'SUBMITTED'); assert.equal(d.lines[0].price, 70000); assert.equal(d.todo, undefined); assert.equal(S.docs.receipts.length, 1);
  assert.ok(addFieldDoc(S, them(), who).duplicate); assert.throws(() => addFieldDoc(S, them({ uid: 'f'.repeat(20) }), who), /đã được gửi duyệt/);
});
test('xuất cho xưởng ghi mẻ và người nhận; bán lô đã hết hạn thì từ chối', () => {
  const S = banHang(), o = { date: '2026-12-28', warehouseId: 'W1', batchNo: 'ME-1', receiver: 'Tổ 1', lines: [{ productId: 'P2', qty: 3 }] };
  const r = addFieldDoc(S, { uid: 'x'.repeat(20), flow: 'use', submit: true, doc: o }, who), d = S.docs.outbounds.find((x) => x.id === r.id); assert.equal(d.outType, 'Internal'); assert.equal(d.batchNo, 'ME-1'); assert.equal(d.receiver, 'Tổ 1');
  assert.throws(() => addFieldDoc(S, { uid: 'y'.repeat(20), flow: 'sell', submit: true, doc: { ...o, customerId: 'C1', lines: [{ productId: 'P2', qty: 1, price: 1, realLot: 'L1', realExp: '2026-01-01' }] } }, who), /hết hạn/);
});
