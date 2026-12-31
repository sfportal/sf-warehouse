// Định mức sản xuất: số kỳ vọng ở đây tính tay từ bài toán thật, không lấy từ hàm đang kiểm tra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyPatch, permProblem, scopeOf, viewRecord, hash } from '../functions/_lib/sync.js';

const window = {}; new Function('window', readFileSync('public/app/dinhmuc.js', 'utf8'))(window); const { NORM: N } = window;
const near = (a, b, t = 0.005, m) => assert.ok(Math.abs(a - b) <= t, (m || '') + ' ' + a + ' khác ' + b);
const DB = { TL: { unit: 'Kg' }, RUOT5: { unit: 'Thùng', weightKg: 5 }, THUNG: { unit: 'Cái', category: 'Bao bì' }, TAO: { unit: 'Kg' }, GUNG: { unit: 'Kg' }, MAT: { unit: 'Kg' }, AXIT: { unit: 'Gram', category: 'Phụ gia' }, CHAI: { unit: 'Cái', category: 'Bao bì' }, NHAN: { unit: 'Cái', category: 'Tem nhãn' }, SHOT: { unit: 'Hộp', weightKg: 0.36 }, XOAI: { unit: 'Kg' }, SAY: { unit: 'Kg' }, VUN: { unit: 'Kg' }, TUI: { unit: 'Cái', category: 'Bao bì' }, LA: { unit: 'Gói' } };
const P = (id) => DB[id], row = (k, id) => k.rows.find((r) => r.productId === id);

/* Thanh long: 100 thùng 5 kg = 500 kg ruột. Vỏ 36% nên cần 500 ÷ 0,64 = 781,25 kg trái. Thùng hỏng 2%: 100 ÷ 0,98 = 102,04, lĩnh 103 cái. */
const TLONG = { id: 'CT1', no: 'CT001', name: 'Thanh long cấp đông thùng 5 kg', ver: 1, allow: 5, loss: 0, outs: [{ productId: 'RUOT5', qty: 100 }], lines: [{ productId: 'TL', kind: 'nl', qty: 500, loss: 36, for: '' }, { productId: 'THUNG', kind: 'bb', qty: 100, loss: 2, for: '' }], extras: [], costs: [{ type: 'Nhân công', amount: 2000000 }] };
test('thanh long ra thùng 5 kg: cần cấp, thu hồi, cỡ mẻ khác', () => {
  const q = N.need(TLONG, { RUOT5: 100 }, P); near(q[0].qty, 781.25); near(q[1].qty, 102.0408);
  assert.deepEqual(N.need(TLONG, { RUOT5: 100 }, P, true).map((x) => x.qty), [781.25, 103], 'thùng lĩnh nguyên cái');
  near(N.need(TLONG, { RUOT5: 250 }, P)[0].qty, 1953.125); const b = N.balance(TLONG, P); near(b.yield, 64); near(b.diff, 0); assert.deepEqual(N.problems(TLONG, P), []);
});
test('thanh long: so theo số thùng thật ra kho chứ không theo kế hoạch', () => {
  const used = [{ productId: 'TL', qty: 800, cost: 800 * 18000 }, { productId: 'THUNG', qty: 103, cost: 103 * 9000 }];
  const a = N.compare(TLONG, used, [{ productId: 'RUOT5', qty: 100 }], P, null, [{ type: 'Nhân công', amount: 2300000 }]), r = row(a, 'TL');
  near(r.diff, 18.75); near(r.pct, 2.4); near(r.value, 337500, 1); near(r.lossStd, 36); near(r.lossReal, 37.5); assert.equal(r.level, 'ok'); assert.equal(row(a, 'THUNG').level, 'ok', 'lệch dưới một cái là làm tròn'); assert.equal(a.over, 0);
  assert.deepEqual([a.costs[0].std, a.costs[0].real, a.costs[0].diff], [2000000, 2300000, 300000]);
  // Cùng 800 kg mà chỉ ra 94 thùng: 470 ÷ 0,64 = 734,375, vượt 65,625 kg = 8,94%, tiền 1.181.250 đ
  const c = N.compare(TLONG, used.slice(0, 1), [{ productId: 'RUOT5', qty: 94 }], P, null), z = row(c, 'TL'); near(z.need, 734.375); near(z.pct, 8.936); assert.equal(z.level, 'over'); assert.equal(c.over, 1181250); assert.equal(row(c, 'THUNG').level, 'miss');
});
/* Ginger shot: 1.000 hộp 6 chai 60 g = 360 kg. Ruột trong hộp: nước ép táo 240, nước gừng 60, mật ong 23,64, axit 360 g, nước 36. Cộng 360.
 * Dính bồn, đường ống 2% cho cả mẻ. Lượng tinh ghi theo phần nằm trong hộp nên táo cần 240 ÷ 0,65 ÷ 0,98 = 376,766 kg, gừng 60 ÷ 0,55 ÷ 0,98 = 111,317 kg. */
const SHOT = { id: 'CT2', no: 'CT002', name: 'Ginger shot', ver: 3, allow: 3, loss: 2, outs: [{ productId: 'SHOT', qty: 1000 }], extras: [{ name: 'Nước RO', qty: 36 / 0.98, unit: 'lít' }], costs: [],
  lines: [{ productId: 'TAO', kind: 'nl', qty: 240, loss: 35 }, { productId: 'GUNG', kind: 'nl', qty: 60, loss: 45 }, { productId: 'MAT', kind: 'nl', qty: 23.64, loss: 0 }, { productId: 'AXIT', kind: 'pg', qty: 360, loss: 0 }, { productId: 'CHAI', kind: 'bb', qty: 6000, loss: 1 }, { productId: 'NHAN', kind: 'bb', qty: 6000, loss: 2 }] };
test('ginger shot: nhiều nguyên liệu, phụ gia tính bằng gram, có nước, bao bì không cộng vào cân', () => {
  const m = Object.fromEntries(N.need(SHOT, { SHOT: 1000 }, P).map((x) => [x.productId, x.qty])); near(m.TAO, 376.766); near(m.GUNG, 111.317); near(m.MAT, 24.122); near(m.AXIT, 367.347); near(m.CHAI, 6060.606); near(m.NHAN, 6122.449);
  const b = N.balance(SHOT, P); near(b.into, 360, 0.01); near(b.pct, 0, 0.01); near(b.yield, 360 / (376.766 + 111.317 + 24.122 + 0.367 + 36.735) * 100, 0.01); near(b.share(SHOT.lines[0]), 66.67, 0.01); near(b.share(SHOT.lines[3]), 0.1, 0.001); assert.equal(b.share(SHOT.lines[4]), null);
  // Mẻ 2.500 hộp: mọi thứ nhân 2,5
  near(N.need(SHOT, { SHOT: 2500 }, P).find((x) => x.productId === 'GUNG').qty, 278.293);
});
test('ginger shot: dư gừng, thiếu axit, quên nhãn, thêm hàng lạ đều hiện ra', () => {
  const k = N.compare(SHOT, [{ productId: 'TAO', qty: 380, cost: 380 * 20000 }, { productId: 'GUNG', qty: 125, cost: 125 * 40000 }, { productId: 'MAT', qty: 24, cost: 24 * 150000 }, { productId: 'AXIT', qty: 300, cost: 300 * 90 }, { productId: 'CHAI', qty: 6061, cost: 6061 * 1500 }, { productId: 'LA', qty: 2, cost: 100000 }], [{ productId: 'SHOT', qty: 1000 }], P, () => 200);
  assert.deepEqual(k.rows.map((r) => [r.productId, r.level]), [['TAO', 'ok'], ['GUNG', 'over'], ['MAT', 'ok'], ['AXIT', 'under'], ['CHAI', 'ok'], ['NHAN', 'miss'], ['LA', 'extra']]);
  near(row(k, 'GUNG').pct, 12.29, 0.01); near(k.over, 547310, 60, 'chỉ gừng: 13,683 kg × 40.000'); near(row(k, 'GUNG').lossReal, 52, 0.01);
});
/* Sấy xoài: 1.000 kg trái, ruột sau sấy 120 kg loại 1 và 30 kg vụn. Túi 1 kg chỉ dùng cho loại 1. */
const SAY = { id: 'CT3', no: 'CT003', name: 'Xoài sấy', ver: 1, allow: 5, loss: 0, outs: [{ productId: 'SAY', qty: 120 }, { productId: 'VUN', qty: 30 }], extras: [], costs: [], lines: [{ productId: 'XOAI', kind: 'nl', qty: 150, loss: 85, for: '' }, { productId: 'TUI', kind: 'bb', qty: 120, loss: 0, for: 'SAY' }] };
test('sấy ra hai loại: nguyên liệu theo tổng, túi theo riêng loại 1', () => {
  const k = N.compare(SAY, [{ productId: 'XOAI', qty: 1000, cost: 15000000 }, { productId: 'TUI', qty: 100, cost: 100000 }], [{ productId: 'SAY', qty: 100 }, { productId: 'VUN', qty: 50 }], P); near(row(k, 'XOAI').diff, 0); near(row(k, 'TUI').need, 100); assert.deepEqual(k.mix.map((m) => [m.std, m.real]), [[120, 100], [30, 50]], 'cơ cấu loại 1, vụn lệch thì thấy ở đây');
});
test('số biên: chưa ra hàng, chia cho 0, hao hụt sai, nhập từ mẻ cũ', () => {
  const k = N.compare(TLONG, [{ productId: 'TL', qty: 10, cost: 0 }], [], P); assert.equal(k.f, 0); assert.ok(k.rows.every((r) => Number.isFinite(r.diff) && Number.isFinite(r.value)));
  assert.match(N.problems({ ...TLONG, lines: [{ productId: 'TL', qty: 1, loss: 100 }] }, P).join(), /dưới 100%/); assert.match(N.problems({ ...TLONG, lines: [{ productId: 'RUOT5', qty: 1 }] }, P).join(), /chính nó/); assert.match(N.problems({ ...TLONG, name: ' ', outs: [] }, P).join(), /Đặt tên/);
  const d = { ...TLONG, ...N.fromBatch([{ productId: 'TL', qty: 800 }, { productId: 'THUNG', qty: 103 }], [{ productId: 'RUOT5', qty: 100 }], P, []) }; near(d.lines[0].loss, 37.5); near(N.need(d, { RUOT5: 100 }, P)[0].qty, 800, 0.01, 'lập lại đúng mẻ cũ'); near(N.balance(d, P).pct, 0, 0.05);
});

/* ---- Máy chủ: ai sửa, ai thấy ---- */
const base = () => ({ ver: 3, meta: { seq: 0, counters: {}, idn: 0 }, settings: { production: { at: 'x' } }, products: Object.entries(DB).map(([id, p]) => ({ id, code: id, name: id, status: 'Active', ...p })), warehouses: [{ id: 'W1', code: 'K1', status: 'Active' }], suppliers: [], customers: [], locations: [], users: [], payments: [], counts: [], productions: [], dossiers: [], recipes: [], categories: [], units: [], roles: {}, audit: [], recalcLogs: [], docs: { openings: [], receipts: [], costs: [], outbounds: [], returns: [], disposals: [], adjustments: [] } });
const R1 = { ...TLONG, status: 'Active', note: '' }, MO = (std, more = {}) => ({ id: 'SX1', no: 'SX001', date: '2026-12-20', warehouseId: 'W1', status: 'OPEN', outs: [{ productId: 'RUOT5', qty: 100, price: 0 }], costs: [], byproducts: [], recipeId: 'CT1', std, ...more });
const with_ = (f) => { const s = base(); f(s); return s; }, snap = N.snap(R1);
test('máy chủ: xưởng không tự sửa định mức, bản mới phải lên số, công thức đã dùng không xóa', () => {
  const a = base(), b = with_((s) => s.recipes.push(R1)); assert.match(permProblem(a, b, ['produce']), /không có quyền sửa công thức/); assert.equal(permProblem(a, b, ['approve']), null);
  assert.match(permProblem(b, with_((s) => s.recipes.push({ ...R1, allow: 9 })), ['*']), /chưa lên phiên bản/); assert.equal(permProblem(b, with_((s) => s.recipes.push({ ...R1, allow: 9, ver: 2 })), ['*']), null); assert.equal(permProblem(b, with_((s) => s.recipes.push({ ...R1, name: 'Tên khác' })), ['*']), null);
  assert.match(permProblem(a, with_((s) => s.recipes.push({ ...R1, lines: [{ productId: 'TL', qty: 1, loss: 100 }] })), ['*']), /không hợp lệ/); assert.match(permProblem(a, with_((s) => { s.settings = {}; s.recipes.push(R1); }), ['*']), /chưa bật module|module/i);
  assert.match(permProblem(with_((s) => { s.recipes.push(R1); s.productions.push(MO(snap)); }), with_((s) => s.productions.push(MO(snap))), ['*']), /chỉ ngừng dùng/);
});
test('máy chủ: định mức chụp vào phiếu phải đúng công thức, sửa công thức sau đó không vướng mẻ cũ', () => {
  const a = with_((s) => s.recipes.push(R1)), mo = (std, r = R1) => with_((s) => { s.recipes.push(r); s.productions.push(MO(std)); });
  assert.equal(permProblem(a, mo(snap), ['produce']), null); assert.match(permProblem(a, mo({ ...snap, allow: 50 }), ['produce']), /không khớp công thức/); assert.match(permProblem(mo(snap), mo({ ...snap, allow: 50 }), ['produce']), /không khớp/);
  const r2 = { ...R1, ver: 2, allow: 1 }; assert.equal(permProblem(mo(snap), mo(snap, r2), ['approve']), null);
  const noted = mo(snap, r2); noted.productions[0].note = 'ghi thêm'; assert.equal(permProblem(mo(snap, r2), noted, ['produce']), null, 'mẻ giữ bản 1 vẫn sửa ghi chú được');
  const drop = mo(snap); delete drop.productions[0].std; assert.match(permProblem(mo(snap), drop, ['produce']), /bỏ công thức/);
});
test('máy chủ: người bán hàng, tài xế không nhận được công thức; phiếu cắt bớt gửi lên không làm mất định mức', () => {
  const sale = scopeOf(['create_outbound']), xuong = scopeOf(['produce']); assert.equal(viewRecord('recipes', R1, sale, {}), null); assert.ok(viewRecord('recipes', R1, xuong, {}));
  const v = viewRecord('productions', MO(snap, { plan: [{ productId: 'TL', qty: 1 }] }), sale, {}); assert.equal(v.std, undefined); assert.equal(v.plan, undefined); assert.equal(v._cut, 1); assert.equal(viewRecord('productions', MO(snap), scopeOf(['create_outbound', 'field']), {}).std, undefined);
  const cur = with_((s) => { s.recipes.push(R1); s.productions.push(MO(snap)); }), r = { ...v, note: 'x' }; delete r.plan;
  const out = applyPatch(cur, { up: [{ c: 'productions', id: 'SX1', r, was: [hash(viewRecord('productions', cur.productions[0], sale, {}))] }], del: [], sets: {}, meta: {} }, { perms: ['create_outbound'], user: { id: 'u', name: 'U' } });
  if (out.next) assert.deepEqual(out.next.productions[0].std, snap); else assert.ok(out.bad || out.conflicts);
});
