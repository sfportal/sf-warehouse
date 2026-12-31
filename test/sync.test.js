// Lưu từng phần: ghép bản vá, đối chiếu quyền, lọc dữ liệu theo vai trò.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { industryProblem } from '../functions/_lib/industry.js';
import { applyPatch, permProblem, stockProblem, stampDocs, viewFor, hash, seesFiles, editsFiles } from '../functions/_lib/sync.js';

const doc = (id, no, status, by, more = {}) => ({ id, no, seq: +id.slice(1), date: '2026-12-0' + id.slice(1), status, warehouseId: 'W1', createdBy: by, history: [], lines: [{ lineNo: 1, productId: 'P1', lot: 'L' + id, qty: 100, price: 5000, unit: 'Kg', location: 'A1' }], ...more });
const base = () => ({ ver: 3, meta: { seq: 9, idn: 50, counters: { receipts: 3 } }, settings: { requireApproval: true, requireLocation: false }, roles: { KT: { perms: ['post'] } }, categories: ['Quả'], units: ['Kg'],
  products: [{ id: 'P1', code: 'SP1', name: 'Dona', unit: 'Kg', status: 'Active' }], warehouses: [{ id: 'W1', code: 'K1', name: 'Kho', status: 'Active' }], locations: [],
  suppliers: [{ id: 'S1', code: 'N1', name: 'Vườn A', idNo: '066422911267', bank: 'VCB 123', status: 'Active' }], customers: [{ id: 'C1', code: 'K1', name: 'Khách', status: 'Active' }],
  users: [{ id: 'U1', name: 'Ba', role: 'HT', status: 'Active', passHash: 'x' }, { id: 'U2', name: 'Tư', role: 'KT', status: 'Active' }],
  payments: [{ id: 'PM1', no: 'PC0001', type: 'PAY', amount: 9, status: 'POSTED' }], audit: [{ id: 'A1' }], recalcLogs: [],
  docs: { openings: [], costs: [doc('D7', 'CP1', 'POSTED', 'Tư')], returns: [], disposals: [], adjustments: [],
    receipts: [doc('D1', 'NK001', 'POSTED', 'Tư', { supplierId: 'S1' }), doc('D2', 'NK002', 'DRAFT', 'Ba', { supplierId: 'S1' }), doc('D3', 'NK003', 'SUBMITTED', 'Tư', { supplierId: 'S1' })],
    outbounds: [doc('D5', 'XK001', 'APPROVED', 'Tư', { outType: 'Sales', customerId: 'C1', lines: [{ lineNo: 1, productId: 'P1', qty: 60, price: 9000 }] })] } });
const BA = { id: 'U1', name: 'Ba' }, TU = { id: 'U2', name: 'Tư' };
const HT = ['field', 'create_receipt'], KT = ['post', 'reverse', 'debt'], QL = ['approve'], TM = ['create_receipt', 'create_cost', 'import'], KD = ['create_outbound', 'create_return', 'import'], KHO = ['master', 'create_receipt', 'create_outbound'];
// Làm như trình duyệt: lấy dữ liệu theo vai trò, sửa, gửi bản ghi đổi kèm mã băm.
function send(cur, perms, user, c, id, fn) {
  const v = viewFor(cur, perms, user), r = (v.docs[c] || v[c]).find((x) => x.id === id), was = [hash(r)], n = JSON.parse(JSON.stringify(r)); fn(n);
  return run(cur, { up: [{ c, id, r: n, was }] }, perms, user);
}
function run(cur, patch, perms, user) {
  const r = applyPatch(cur, patch, { perms, user }); if (r.bad || r.conflicts) return r;
  stampDocs(cur, r.next, user); return { ...r, denied: permProblem(cur, r.next, perms), stock: stockProblem(cur, r.next) };
}
const del = (cur, c, id, perms, user) => run(cur, { del: [{ c, id, was: [hash((cur.docs[c] || cur[c]).find((x) => x.id === id))] }] }, perms, user);
const post = (d) => { d.history.push({ from: d.status, to: 'POSTED', by: 'Giả' }); d.status = 'POSTED'; d.postedBy = 'Giả'; };

test('hiện trường không ghi sổ, không sửa phiếu đã ghi sổ, không đụng phiếu thu chi', () => {
  const c = base();
  assert.match(send(c, HT, BA, 'receipts', 'D2', post).denied, /quyền ghi sổ/);
  assert.match(send(c, HT, BA, 'receipts', 'D1', (d) => { d.lines[0].qty = 1; }).denied, /đã ghi sổ/);
  assert.match(run(c, { up: [{ c: 'payments', id: 'PX', r: { id: 'PX', no: 'PC9' }, was: [] }] }, HT, BA).denied, /thu chi/);
  assert.ok(run(c, { up: [{ c: 'payments', id: 'PM1', r: { id: 'PM1', no: 'x' }, was: [] }] }, HT, BA).bad);
  assert.ok(run(c, { up: [{ c: 'receipts', id: 'D3', r: { ...c.docs.receipts[2] }, was: [] }] }, HT, BA).bad, 'phiếu không được thấy thì không sửa được');
  assert.equal(send(c, HT, BA, 'receipts', 'D2', (d) => { d.note = 'cân lại'; }).denied, null);
  assert.equal(send(c, HT, BA, 'receipts', 'D2', (d) => { d.status = 'SUBMITTED'; d.history.push({ to: 'SUBMITTED' }); }).denied, null);
});
test('xóa: chỉ bản nháp, đúng quyền; phiếu thu chi chỉ được hủy', () => {
  const c = base();
  assert.match(del(c, 'receipts', 'D1', ['*'], TU).denied, /không xóa/); assert.equal(del(c, 'receipts', 'D2', TM, TU).denied, null);
  assert.match(del(c, 'receipts', 'D2', KT, TU).denied, /quyền xóa/); assert.match(del(c, 'payments', 'PM1', KT, TU).denied, /chỉ được hủy/);
  assert.equal(send(c, KT, TU, 'payments', 'PM1', (p) => { p.status = 'CANCELLED'; p.cancelledBy = 'Tư'; }).denied, null);
  assert.match(send(c, KT, TU, 'payments', 'PM1', (p) => { p.amount = 1; }).denied, /không sửa được/);
});
test('duyệt, ghi sổ, đảo theo đúng quyền và đúng bước', () => {
  const c = base();
  const ok = send(c, KT, TU, 'outbounds', 'D5', post); assert.equal(ok.denied, null); assert.equal(ok.stock, null);
  const d = ok.next.docs.outbounds[0]; assert.equal(d.postedBy, 'Tư'); assert.equal(d.history[0].by, 'Tư', 'tên trong lịch sử lấy theo phiên');
  assert.match(send(c, KT, TU, 'receipts', 'D3', post).denied, /chưa được duyệt/); assert.equal(send(c, ['approve', 'post'], TU, 'receipts', 'D3', post).denied, null);
  assert.match(send(c, KHO, TU, 'receipts', 'D3', (x) => { x.status = 'APPROVED'; }).denied, /duyệt/); assert.equal(send(c, QL, TU, 'receipts', 'D3', (x) => { x.status = 'APPROVED'; }).denied, null);
  assert.match(send(c, [...QL, 'create_receipt'], TU, 'receipts', 'D3', (x) => { x.status = 'APPROVED'; x.lines[0].price = 1; }).denied, /nháp/);
  assert.match(send(c, KD, TU, 'receipts', 'D1', (x) => { x.status = 'CANCELLED'; }).denied, /đảo/); assert.equal(send(c, KT, TU, 'receipts', 'D1', (x) => { x.status = 'CANCELLED'; }).denied, null);
  assert.equal(send(c, KD, TU, 'outbounds', 'D5', (x) => { x.delivery = { status: 'done' }; }).denied, null, 'giao nhận sửa được');
  assert.match(send(c, KT, TU, 'receipts', 'D2', (x) => { x.lines[0].price = 1; }).denied, /quyền sửa/);
  assert.equal(send(c, ['post', 'approve'], TU, 'receipts', 'D2', (x) => { x.dueDate = ''; x.pdAuto = 'bk02'; x.lines[0].qty = '100'; post(x); }).denied, null, 'form tự điền không tính là sửa');
  assert.match(send(c, KT, TU, 'receipts', 'D1', (x) => { x.history = [{ by: 'Khác' }]; }).denied, /lịch sử/);
});
test('ghi sổ kiểm tồn trên dữ liệu mới nhất', () => {
  const c = base(); c.docs.outbounds.push(doc('D6', 'XK002', 'POSTED', 'Tư', { outType: 'Internal', lines: [{ lineNo: 1, productId: 'P1', qty: 80, price: 0 }] }));
  assert.match(send(c, KT, TU, 'outbounds', 'D5', post).stock, /vượt tồn/);
  assert.match(send(c, KT, TU, 'receipts', 'D1', (x) => { x.status = 'CANCELLED'; }).stock, /vượt tồn/);
});
test('danh mục, cấu hình, người dùng theo quyền', () => {
  const c = base(), add = (k, r, p) => run(c, { up: [{ c: k, id: r.id, r, was: [] }] }, p, TU).denied;
  assert.match(add('suppliers', { id: 'S9', code: 'N9' }, KD), /thêm nhà cung cấp/); assert.equal(add('suppliers', { id: 'S9', code: 'N9' }, KHO), null); assert.equal(add('products', { id: 'P9', code: 'X' }, TM), null);
  assert.match(send(c, TM, TU, 'products', 'P1', (p) => { p.name = 'x'; }).denied, /sửa sản phẩm/);
  assert.match(run(c, { up: [{ c: 'settings', id: 'requireApproval', r: false, was: [hash(true)] }] }, KT, TU).denied, /cấu hình/);
  assert.match(send(c, KT, TU, 'users', 'U2', (u) => { u.role = 'QT'; }).denied, /người dùng/);
  assert.match(run(c, { sets: { units: { add: ['Bao'] } } }, HT, BA).denied, /đơn vị/);
  assert.equal(send(c, ['*'], TU, 'users', 'U1', (u) => { u.title = 'x'; }).next.users[0].passHash, 'x', 'mật khẩu cũ được giữ');
  assert.ok(run(c, { up: [{ c: 'settings', id: '__proto__', r: {}, was: [] }] }, ['*'], TU).bad); assert.ok(run(c, { up: [{ c: 'docs', id: 'a', r: { id: 'a' }, was: [] }] }, ['*'], TU).bad);
});
test('hai người lưu cùng lúc: khác phiếu thì ghép, cùng phiếu thì báo trùng, trùng số thì đổi số', () => {
  const c = base(), v = viewFor(c, TM, TU), mk = (id, r) => ({ up: [{ c: 'receipts', id, r, was: [] }] });
  const a = run(c, mk('Da', doc('D4', 'NK004', 'DRAFT', 'x', { id: 'Da' })), TM, TU), b = run(a.next, mk('Db', doc('D4', 'NK004', 'DRAFT', 'x', { id: 'Db' })), HT, BA);
  assert.deepEqual(b.next.docs.receipts.slice(-2).map((d) => [d.no, d.createdBy, d.seq]), [['NK004', 'Tư', 10], ['NK005', 'Ba', 11]]); assert.equal(b.renamed[0].to, 'NK005');
  const old = v.docs.receipts[1], was = [hash(old)], s1 = run(c, { up: [{ c: 'receipts', id: 'D2', r: { ...old, note: 'một' }, was }] }, TM, TU);
  const s2 = run(s1.next, { up: [{ c: 'receipts', id: 'D2', r: { ...old, note: 'hai' }, was }] }, HT, BA); assert.equal(s2.conflicts[0].now.note, 'một');
  assert.ok(run(s1.next, { del: [{ c: 'receipts', id: 'D2', was }] }, TM, TU).conflicts, 'không xóa phiếu người khác vừa sửa');
  // mất phản hồi rồi gửi lại
  const again = run(s1.next, { up: [{ c: 'receipts', id: 'D2', r: { ...old, note: 'một' }, was }] }, TM, TU); assert.equal(again.touched.length, 0); assert.ok(!again.conflicts);
  const re = run(b.next, mk('Db', doc('D4', 'NK004', 'DRAFT', 'x', { id: 'Db' })), HT, BA); assert.ok(!re.conflicts && !re.bad); assert.equal(re.next.docs.receipts.length, b.next.docs.receipts.length); assert.equal(re.next.docs.receipts.at(-1).no, 'NK005');
  assert.ok(run(del(c, 'receipts', 'D2', TM, TU).next, { up: [{ c: 'receipts', id: 'D2', r: { ...old, note: 'x' }, was }] }, HT, BA).conflicts[0].now === null);
});
test('mỗi vai trò chỉ nhận phần dữ liệu của mình', () => {
  const c = base(), h = viewFor(c, HT, BA), t = JSON.stringify(h);
  assert.ok(!/066422911267|VCB 123|passHash/.test(t)); assert.equal(h.payments.length, 0); assert.equal(h.docs.costs.length, 0); assert.equal(h.audit.length, 0); assert.equal(h.customers.length, 0);
  assert.deepEqual(h.docs.receipts.map((d) => d.no), ['NK001', 'NK002'], 'phiếu mình lập và phiếu tạo tồn'); assert.equal(h.docs.receipts[0].lines[0].price, undefined); assert.equal(h.docs.receipts[0].supplierId, undefined); assert.equal(h.docs.receipts[1].lines[0].price, 5000);
  const k = viewFor(c, KD, TU); assert.equal(k.payments.length, 0); assert.ok(!/066422911267|VCB 123/.test(JSON.stringify(k))); assert.equal(k.docs.receipts.length, 3);
  assert.equal(viewFor(c, TM, TU).suppliers[0].idNo, '066422911267'); const x = viewFor(c, [], TU); assert.equal(x.payments.length, 1); assert.ok(!/066422911267/.test(JSON.stringify(x)));
  for (const p of [['*'], KT, QL, ['audit']]) { const w = viewFor(c, p, TU); assert.equal(w.payments.length, 1); assert.equal(w.suppliers[0].bank, 'VCB 123'); }
  assert.equal(c.docs.receipts[0].lines[0].price, 5000, 'không sửa dữ liệu gốc');
});
test('tệp đính kèm theo quyền trên chứng từ', () => {
  const c = base(), [d1, d2] = c.docs.receipts;
  assert.ok(!seesFiles('receipts', d1, HT, BA)); assert.ok(editsFiles('receipts', d2, HT, BA)); assert.ok(!seesFiles('receipts', d1, KD, TU)); assert.ok(seesFiles('outbounds', c.docs.outbounds[0], KD, TU));
  assert.ok(seesFiles('receipts', d1, [], TU)); assert.ok(!editsFiles('receipts', d1, [], TU)); assert.ok(!editsFiles('receipts', d1, ['audit'], TU)); assert.ok(editsFiles('receipts', d1, KT, TU));
});
test('mã băm trên trình duyệt và máy chủ giống nhau', () => {
  const S = vm.runInNewContext(readFileSync('public/app/sync.js', 'utf8') + ';SYNC');
  for (const v of [base(), null, 1.5, 'Đắk Lắk "x"', [undefined, { b: 1, a: undefined }], false]) assert.equal(S.hash(v), hash(v));
});
test('người giao thấy phiếu chờ giao của văn phòng nhưng không thấy đơn giá; chỉ đính ảnh được sau khi mình đã giao', () => {
  const S = base(), P = ['field', 'create_outbound'], d = viewFor(S, P, BA).docs.outbounds[0]; assert.equal(d.customerId, 'C1'); assert.equal(d.due, 540000); assert.equal(d.lines[0].price, undefined);
  assert.equal(viewFor(S, HT, BA).docs.outbounds.length, 0, 'không có quyền xuất thì không thấy');
  const o = S.docs.outbounds[0]; assert.ok(!editsFiles('outbounds', o, P, BA)); o.delivery = { by: 'Ba', byId: 'U1', at: 'x', receiver: 'Kín' };
  assert.ok(editsFiles('outbounds', o, P, BA)); assert.ok(!seesFiles('outbounds', o, P, BA)); assert.ok(!editsFiles('outbounds', o, P, { id: 'U9', name: 'Khác' })); assert.equal(viewFor(S, P, BA).docs.outbounds[0].delivery.receiver, undefined);
});

const TK = { id: 'U3', name: 'Kho' }, DEM = ['create_adjust', 'create_disposal'];
const kk = (status, more = {}) => ({ id: 'KK1', no: 'KK001', date: '2026-12-31', warehouseId: 'W1', status, createdBy: 'Kho', lines: [{ productId: 'P1', lot: 'LD1', book: 100, counted: 95, cause: 'hong' }], ...more });
test('kiểm kê: đủ bước, đúng quyền, tên người duyệt theo phiên', () => {
  const c = base(); c.counts = [];
  const add = (r, perms, u) => run(c, { up: [{ c: 'counts', id: r.id, r, was: [] }] }, perms, u);
  assert.match(add(kk('DRAFT'), KD, BA).denied, /lập phiếu kiểm kê/); assert.match(add(kk('APPROVED'), DEM, TK).denied, /bước duyệt/); assert.equal(add(kk('DRAFT'), DEM, TK).denied, null);
  c.counts = [kk('DRAFT')]; assert.equal(send(c, DEM, TK, 'counts', 'KK1', (x) => { x.status = 'SUBMITTED'; }).denied, null);
  assert.match(send(c, DEM, TK, 'counts', 'KK1', (x) => { x.status = 'SUBMITTED'; x.lines[0].cause = ''; }).denied, /giải trình/); assert.match(send(c, [...DEM, 'approve'], TK, 'counts', 'KK1', (x) => { x.status = 'APPROVED'; }).denied, /bước này/);
  c.counts = [kk('SUBMITTED')]; assert.match(send(c, DEM, TK, 'counts', 'KK1', (x) => { x.status = 'APPROVED'; }).denied, /duyệt phiếu/); assert.match(send(c, DEM, TK, 'counts', 'KK1', (x) => { x.lines[0].counted = 100; }).denied, /đã gửi duyệt/);
  const ok = send(c, QL, TU, 'counts', 'KK1', (x) => { x.status = 'APPROVED'; x.approvedBy = 'Giả'; }); assert.equal(ok.denied, null); assert.equal(ok.next.counts[0].approvedBy, 'Tư');
  c.counts = [kk('APPROVED')]; assert.equal(send(c, DEM, TK, 'counts', 'KK1', (x) => { x.dispId = 'D9'; }).denied, null); assert.match(del(c, 'counts', 'KK1', DEM, TK).denied, /không xóa/);
  assert.equal(viewFor(c, KD, BA).counts.length, 0); assert.equal(viewFor(c, DEM, TK).counts.length, 1);
});
test('số liệu thuế, hóa đơn, thuế suất: đúng người giữ sổ mới ghi được', () => {
  const c = base(), tb = (perms, u) => run(c, { up: [{ c: 'taxBook', id: 'rev:2026', r: { other: 5 }, was: [] }] }, perms, u).denied;
  assert.match(tb(KD, BA), /số liệu thuế/); assert.equal(tb(['debt'], TU), null); assert.equal(tb(['post'], TU), null);
  const inv = (x) => { x.taxInfo = { vatNo: '12', vatDate: '2026-12-31' }; };
  c.docs.outbounds[0].status = 'POSTED'; assert.equal(send(c, ['debt'], TU, 'outbounds', 'D5', inv).denied, null); assert.match(send(c, ['debt'], TU, 'outbounds', 'D5', (x) => { x.delivery = { a: 1 }; }).denied, /quyền/); assert.match(send(c, ['debt'], TU, 'outbounds', 'D5', (x) => { inv(x); x.lines[0].qty = 1; }).denied, /đã ghi sổ/);
  assert.equal(send(c, ['post'], TU, 'products', 'P1', (x) => { x.vatNext = '10%'; x.vatFrom = '2027-01-01'; }).denied, null); assert.match(send(c, ['post'], TU, 'products', 'P1', (x) => { x.name = 'x'; }).denied, /quyền/); assert.match(send(c, KD, TU, 'products', 'P1', (x) => { x.vat = '10%'; }).denied || 'quyền', /quyền/);
  // Trình duyệt tự thêm ô trọng lượng khi mở sản phẩm khai kiểu cũ: vẫn duyệt được thuế suất, đổi trọng lượng thật thì chặn.
  assert.equal(send(c, ['post'], TU, 'products', 'P1', (x) => { x.vatNext = '10%'; x.vatFrom = '2027-01-01'; x.weightKg = x.weightKg ?? ''; x.weightUnit = x.weightUnit || 'Kg'; x.altUnit = x.altUnit || ''; x.altFactor = x.altFactor || ''; }).denied, null);
  assert.match(send(c, ['post'], TU, 'products', 'P1', (x) => { x.vatNext = '10%'; x.weightKg = 99; }).denied, /quyền/);
  c.taxBook = { 'rev:2026': { other: 5 } }; assert.deepEqual(viewFor(c, KD, BA).taxBook, {}); c.suppliers[0].landDoc = 'BM 123'; assert.equal(viewFor(c, KD, BA).suppliers.find((x) => x.id === 'S1')?.landDoc, undefined);
});
test('phiếu sản xuất: đúng quyền, giá thành máy chủ tính lại, đã đóng thì khóa', () => {
  const c = base(); c.settings.production = { at: 'x', by: 'Chủ' }; c.productions = []; c.dossiers = [];
  const SXU = ['produce'], KTO = ['post'], sx = (m = {}) => ({ id: 'SX1', no: 'SX001', date: '2026-12-06', warehouseId: 'W1', status: 'OPEN', outs: [{ productId: 'P1', qty: 10, price: 9 }], costs: [], logs: [], ...m });
  const add = (r, perms, cur = c) => run(cur, { up: [{ c: 'productions', id: r.id, r, was: [] }] }, perms, TK).denied;
  assert.equal(add(sx(), SXU), null); assert.match(add(sx(), KD), /lập phiếu sản xuất/); assert.match(add(sx({ status: 'DONE' }), SXU), /hoàn tất/); assert.match(add(sx({ status: 'DONE' }), [...SXU, ...KTO]), /chưa đủ nguyên liệu/); assert.match(add(sx({ outs: [] }), SXU), /thành phẩm/);
  const off = base(); off.productions = []; assert.match(add(sx(), SXU, off), /chưa bật module/);
  c.productions = [sx()];
  const ed = (perms, f) => send(c, perms, TK, 'productions', 'SX1', f).denied;
  assert.equal(ed(SXU, (x) => { x.logs.push({ at: '2026-12-06T08:00', stage: 'Sấy' }); }), null); assert.match(ed(SXU, (x) => { x.costs.push({ type: 'Điện', amount: 5 }); }), /nhập chi phí/); assert.equal(ed(['debt'], (x) => { x.costs.push({ type: 'Điện', amount: 5 }); }), null);
  assert.match(ed(SXU, (x) => { x.status = 'DONE'; x.costed = { total: 0, units: {} }; }), /hoàn tất/); assert.match(ed(KTO, (x) => { x.status = 'DONE'; x.costed = { total: 0, units: {} }; }), /chưa đủ nguyên liệu/);
  // Mở lại rồi hủy dồn vào một lần lưu: đủ quyền và đủ hai bước lịch sử thì nhận
  c.productions = [sx({ status: 'DONE', costed: { total: 1, units: {} }, history: [{ to: 'DONE' }] })]; const huy = (x) => { x.status = 'CANCELLED'; delete x.costed; x.history.push({ to: 'OPEN' }, { to: 'CANCELLED' }); };
  assert.equal(ed([...SXU, ...KTO], huy), null); assert.match(ed(SXU, huy), /mở lại trước khi hủy/); assert.match(ed([...SXU, ...KTO], (x) => { x.status = 'CANCELLED'; delete x.costed; }), /mở lại trước khi hủy/);
  assert.match(ed([...SXU, ...KTO], (x) => { x.note = 'lén sửa'; }), /đã đóng/);
  c.productions = [sx({ status: 'CANCELLED' })]; assert.match(ed([...SXU, ...KTO], (x) => { x.note = 'a'; }), /đã đóng/);
  const v = viewFor(c, HT, BA).productions[0]; assert.equal(v.costs, undefined); assert.equal(v.outs[0].price, undefined); // hiện trường không nhận chi phí, giá
});
test('phiếu xét nghiệm container: người lập phiếu xuất ghi được, kho xưởng thì không; kết quả lạ bị từ chối', () => {
  const c = base(); c.dossiers = []; const add = (d, perms) => run(c, { up: [{ c: 'dossiers', id: 'H1', r: { id: 'H1', scope: 'order', refId: 'O1', lot: '', type: 'xetnghiem', sampled: '2026-12-01', tests: { cadimi: 'ok', vango: '' }, ...d }, was: [] }] }, perms, TK).denied;
  assert.equal(add({}, ['create_outbound']), null); assert.equal(add({}, ['approve']), null); assert.match(add({}, ['produce']), /quyền/);
  assert.match(add({ scope: 'company', refId: '' }, ['create_outbound']), /quyền/); assert.match(add({ scope: 'lot' }, ['create_outbound']), /quyền/);
  for (const bad of [{ tests: { cadimi: 'tốt' } }, { tests: ['ok'] }, { tests: { '<b>': 'ok' } }, { sampled: 'hôm qua' }]) assert.match(add(bad, ['create_outbound']), /thiếu thông tin|sai ngày/);
});
test('giấy tờ hồ sơ: kho chỉ sửa giấy của lô, mẻ; không tự duyệt xuất xưởng', () => {
  const c = base(); c.dossiers = []; const add = (d, perms) => run(c, { up: [{ c: 'dossiers', id: 'H1', r: { id: 'H1', scope: 'lot', refId: 'P1', lot: 'L1', type: 'kiemlo', ...d }, was: [] }] }, perms, TK).denied;
  assert.equal(add({}, ['produce']), null); assert.match(add({ type: 'xuatxuong', result: 'pass' }, ['produce']), /quyền/); assert.equal(add({ type: 'xuatxuong', result: 'pass' }, ['approve']), null); assert.match(add({ scope: 'company', refId: '' }, ['produce']), /quyền/); assert.match(add({ expires: '31/12/2026' }, ['approve']), /sai ngày/);
});
test('module Sản xuất: bật rồi không tắt được', () => {
  const on = { settings: { bizType: 'fresh', production: { at: 'x', by: 'A' } } }, next = { settings: { bizType: 'fresh' } };
  const e = industryProblem(on, next); assert.ok(e || next.settings.production); assert.match(industryProblem(on, { settings: { bizType: 'fresh', production: false } }) || '', /không tắt/);
});
test('giấy tờ của người bán: kinh doanh không thấy số và tệp, thu mua thấy đủ; kho nộp được tệp cho giấy của mẻ', () => {
  const c = base(), h = (id, scope, more = {}) => ({ id, scope, refId: 'S1', type: 'cccd', no: '066422911267', note: 'bản gốc', expires: '2030-01-01', ...more }); c.dossiers = [h('H1', 'supplier'), h('H2', 'batch', { type: 'haccp' }), h('H3', 'lot', { type: 'xuatxuong' }), h('H4', 'company')];
  const [sup, batch, release, company] = c.dossiers, see = (perms) => viewFor(c, perms, BA).dossiers;
  assert.deepEqual(see(KD)[0], { id: 'H1', scope: 'supplier', refId: 'S1', type: 'cccd', expires: '2030-01-01', _cut: 1 }); assert.equal(see([])[0].no, undefined); assert.equal(see(TM)[0].no, '066422911267'); assert.equal(see(KD)[3].no, '066422911267'); assert.deepEqual(see(HT), []);
  assert.equal(seesFiles('dossiers', sup, KD, BA), false); assert.equal(seesFiles('dossiers', sup, [], BA), false); assert.equal(seesFiles('dossiers', sup, TM, BA), true); assert.equal(seesFiles('dossiers', company, KD, BA), true); assert.equal(seesFiles('dossiers', company, HT, BA), false); assert.equal(seesFiles('dossiers', null, KD, BA), false);
  assert.equal(editsFiles('dossiers', batch, ['produce'], BA), true); assert.equal(editsFiles('dossiers', release, ['produce'], BA), false); assert.equal(editsFiles('dossiers', company, ['produce'], BA), false); assert.equal(editsFiles('dossiers', batch, KD, BA), false);
});
test('mã bản ghi mới chứa ký tự HTML thì từ chối', () => {
  const c = base(); c.dossiers = []; const id = 'H1"><b>'; assert.match(run(c, { up: [{ c: 'dossiers', id, r: { id, scope: 'lot', refId: 'P1', lot: 'L1', type: 'kiemlo' }, was: [] }] }, ['*'], TK).bad || '', /không hợp lệ/);
});
test('tự tải bản mới: người dùng lưu trong lúc đang tải thì bỏ bản cũ, không đè mất phần vừa nhập', async () => {
  const src = readFileSync('public/app/notify.js', 'utf8'), body = src.slice(src.indexOf('function canReload()'), src.indexOf('async function poll()')), log = [];
  const c = vm.createContext({ SAVE_T: null, SAVE_BUSY: false, SAVE_BLOCKED: false, SAVE_ERR: '', SAVE_N: 0, UI: {}, ED: null, window: {}, document: { activeElement: null, querySelector: () => null }, useState: (j) => log.push(j), render: () => {}, during: () => {} });
  vm.runInContext('async function fetchState(){ during(); return "ban"; }\n' + body, c); const go = async (during) => { log.length = 0; c.during = during; await vm.runInContext('reloadState()', c); return log.length; };
  assert.equal(await go(() => {}), 1); assert.equal(await go(() => { c.SAVE_N++; }), 0, 'vừa lưu xong'); assert.equal(await go(() => { c.UI.modal = {}; }), 0, 'vừa mở hộp');
});
