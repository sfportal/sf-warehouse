// Sinh functions/_lib/samples/durian-prod-30d.json: HTX thu mua sầu riêng, bóc múi, cấp đông, xuất khẩu trong 30 ngày.
// Chạy: node scripts/gen-durian-prod-sample.mjs. Phiếu đi qua đúng bộ tính kho, giá thành của ứng dụng (functions/_lib/engine.js) nên tồn, giá vốn khớp.
// Mọi tên người, tổ chức, CCCD, số giấy, số tài khoản đều đặt ra. Mức giá, thời gian công đoạn theo mặt bằng tháng 12/2026:
//  - Trái chín cây hoặc già cắt về ủ chín 1,5 đến 2 ngày, tách múi bỏ hạt trong một ca, cấp đông ở -35°C trở xuống, tâm sản phẩm đạt -18°C, bảo quản -18°C (Nghị định thư sầu riêng đông lạnh 19/8/2024).
//  - Phần cơm chiếm khoảng 30% khối lượng trái; Dona loại C khoảng 38.000 đến 43.000 đ/kg, loại A 80.000 đến 92.000 đ/kg.
import { writeFileSync } from 'node:fs';
import { createDoc, rebuildAll, allLedger, prodCalc, COST_TYPES, KIND_INFO } from '../functions/_lib/engine.js';
import * as E from '../functions/_lib/engine.js';

const END = '2026-12-30', DAYS = 30;
const D = (n) => new Date(Date.parse(END + 'T00:00:00Z') + (n - DAYS) * 864e5).toISOString().slice(0, 10);
const plus = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const months = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
/** Giờ Việt Nam của một ngày, ghi theo UTC như ứng dụng. */
const at = (day, hm) => new Date(Date.parse(day + 'T' + hm + ':00Z') - 7 * 36e5).toISOString();
let seed = 20261230; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const between = (a, b, step = 1) => Math.round((a + rnd() * (b - a)) / step) * step;
const pad = (n, l) => String(n).padStart(l, '0');

const GD = 'Nguyễn Văn Mẫu', KT = 'Trần Thị Mẫu', TK = 'Lê Văn Thủ', TM = 'Y Thu Mẫu', SX = 'H Xuân Mẫu', XK = 'Phạm Thị Xuất';
const RATE = 26000;
const S = {
  ver: 3, meta: { seq: 0, counters: {}, idn: 0, sampleEnd: END, upgraded: 2 },
  settings: { backdatePolicy: 'warn', requireApproval: true, requireLocation: false, agingDays: 10, company: 'HTX Sầu riêng Mẫu', bizType: 'fresh', orgType: 'htx-ca', industries: ['durian-cn', 'domestic-fresh'], csdgCode: 'VN-DLCS-9001', setup: { approval: 1 },
    production: { at: at(D(0), '07:00'), by: 'Dữ liệu mẫu' }, dossierAsk: { che: '1', xk: '1', nhan: '1', nong: '1', thue: '0' },
    printInfo: { name: 'HTX Sầu riêng Mẫu', tax: '6000000000', phone: '0262 000 000', address: 'Xã Krông Pắc, tỉnh Đắk Lắk', director: GD, accountant: KT } },
  categories: ['Sầu riêng tươi', 'Sầu riêng cấp đông'], units: ['Kg', 'Tấn', 'Thùng', 'Hộp', 'Cái'],
  products: [], warehouses: [], suppliers: [], customers: [], locations: [],
  docs: { openings: [], receipts: [], costs: [], outbounds: [], returns: [], disposals: [], adjustments: [] },
  derived: {}, audit: [], recalcLogs: [], permVer: 2, payments: [], productions: [], dossiers: [], counts: [],
  users: [[GD, 'Giám đốc HTX', 'Quản trị viên'], [KT, 'Kế toán trưởng', 'Kế toán'], [TK, 'Thủ kho', 'Thủ kho'], [TM, 'Tổ trưởng thu mua', 'Thu mua'], [SX, 'Tổ trưởng xưởng bóc múi', 'Sản xuất'], [XK, 'Phụ trách bán hàng, xuất khẩu', 'Kinh doanh']].map(([name, title, role], i) => ({ id: 'U' + (i + 1), name, title, role, status: 'Active' })),
  roles: {
    'Quản trị viên': { perms: ['*'], desc: 'Toàn quyền' },
    'Quản lý': { perms: ['approve', 'debt'], desc: 'Phê duyệt chứng từ' },
    'Kế toán': { perms: ['post', 'reverse', 'debt'], desc: 'Ghi sổ, đảo chứng từ, xem giá vốn' },
    'Thủ kho': { perms: ['master', 'create_receipt', 'create_outbound', 'create_return', 'create_disposal', 'create_adjust', 'create_opening', 'import'], desc: 'Tạo chứng từ kho' },
    'Thu mua': { perms: ['create_receipt', 'create_cost', 'import'], desc: 'Tạo nhập kho, chi phí thu mua' },
    'Sản xuất': { perms: ['produce'], desc: 'Lập và theo dõi mẻ sản xuất' },
    'Kinh doanh': { perms: ['create_outbound', 'create_return', 'import'], desc: 'Tạo phiếu xuất, hoàn hàng' },
    'Kiểm toán': { perms: ['audit'], desc: 'Xem dữ liệu và Nhật ký thay đổi' },
    'Chỉ xem': { perms: [], desc: 'Chỉ đọc' },
    'Thu mua hiện trường': { perms: ['field', 'create_receipt'], desc: 'Nhân viên cân hàng, thu mua tại vườn' },
    'Giao hàng hiện trường': { perms: ['field', 'create_outbound'], desc: 'Nhân viên xuất hàng, giao cho khách' },
  },
};
/* ---- Danh mục ---- */
const born = { createdAt: at(D(0), '07:00'), createdBy: GD, status: 'Active' };
const sp = (id, code, name, category, x = {}) => S.products.push({ id, code, name, unit: 'Kg', altUnit: '', altFactor: '', category, vat: '5%', kind: '', spec: '', alias: '', minStock: 0, trackLot: true, trackFifo: true, weightKg: 1, weightVal: 1, weightUnit: 'Kg', defSupplier: '', ...born, ...x });
sp('P1', 'SR-DONA-A', 'Sầu riêng Dona tươi loại A', 'Sầu riêng tươi', { spec: 'Trái 2 đến 5 kg, bán tươi' });
sp('P2', 'SR-DONA-C', 'Sầu riêng Dona tươi loại C (bóc múi)', 'Sầu riêng tươi', { spec: 'Trái lệch hộc, xấu vỏ, cơm đạt' });
sp('P3', 'SR-RI6-BC', 'Sầu riêng Ri6 tươi loại B, C (bóc múi)', 'Sầu riêng tươi', { spec: 'Nguyên liệu bóc múi' });
sp('P4', 'CSR-DONA', 'Cơm sầu riêng Dona tách hạt cấp đông', 'Sầu riêng cấp đông', { spec: 'Thùng 10 kg, bảo quản -18°C', shelfMonths: 24, minStock: 500 });
sp('P5', 'CSR-RI6', 'Cơm sầu riêng Ri6 tách hạt cấp đông', 'Sầu riêng cấp đông', { spec: 'Thùng 10 kg, bảo quản -18°C', shelfMonths: 24, minStock: 300 });
sp('P6', 'CSR-VUN', 'Cơm sầu riêng vụn cấp đông', 'Sầu riêng cấp đông', { spec: 'Thùng 10 kg, làm nhân bánh, kem', shelfMonths: 18 });
S.warehouses.push({ id: 'W1', code: 'KHO-TUOI', name: 'Khu tiếp nhận, ủ chín', manager: TK, location: 'Xã Krông Pắc, Đắk Lắk', ...born }, { id: 'W2', code: 'KHO-LANH', name: 'Kho lạnh thành phẩm -18°C', manager: TK, location: 'Xã Krông Pắc, Đắk Lắk', ...born });
[['Khu tiếp nhận', 'Tiếp nhận', 'W1'], ['Phòng ủ chín', 'Ủ chín', 'W1'], ['Khu hàng bán tươi', 'Hàng tươi', 'W1'], ['Kho lạnh dãy A', 'Kho lạnh', 'W2'], ['Kho lạnh dãy B', 'Kho lạnh', 'W2']].forEach(([n, zone, warehouseId], i) => S.locations.push({ id: 'LOC' + (i + 1), code: n, name: n, zone, warehouseId, status: 'Active', createdBy: GD }));

const FARM = [ // tên, diện tích (ha), thành viên
  ['Nguyễn Văn An Mẫu', 3.2, 1], ['Y Bình Mẫu Niê', 2.6, 1], ['Trần Thị Cúc Mẫu', 2.1, 1], ['Lê Văn Dũng Mẫu', 4.0, 1], ['H Êm Mẫu Byă', 1.8, 1], ['Phạm Văn Giang Mẫu', 2.9, 1],
  ['Hoàng Thị Hà Mẫu', 2.4, 1], ['Y Khoa Mẫu Mlô', 3.5, 1], ['Đỗ Văn Lâm Mẫu', 2.2, 1], ['Bùi Thị Mai Mẫu', 3.0, 1], ['Võ Văn Nam Mẫu', 2.7, 1], ['Đặng Thị Oanh Mẫu', 1.5, 1],
  ['Phan Văn Phúc Mẫu', 2.0, 0], ['Huỳnh Thị Quý Mẫu', 2.5, 0], ['Ngô Văn Sơn Mẫu', 3.1, 0],
];
FARM.forEach(([name, area, tv], i) => { const n = pad(i + 1, 2), xa = ['Ea Kly', 'Ea Phê', 'Krông Pắc', 'Ea Knuếc', 'Tân Tiến'][i % 5];
  S.suppliers.push({ id: 'S' + (i + 1), code: (tv ? 'TV' : 'NV') + n, name, kind: tv ? 'Thành viên HTX' : 'Nhà vườn', tax: '', address: 'Thôn ' + (i % 9 + 1) + ', xã ' + xa + ', tỉnh Đắk Lắk', idNo: '0660000000' + n, bank: 'Ngân hàng Mẫu 00000000' + n + ' – ' + name.toUpperCase(), phone: '0900 000 1' + n, email: '', contact: name,
    note: 'Dữ liệu mẫu', msvt: 'VN-DLRC-90' + n, landDoc: i === 11 ? '' : 'Giấy chứng nhận quyền sử dụng đất số MẪU-' + n, area, planQty: Math.round(area * 16) * 1000, ...born }); });
S.suppliers.push({ id: 'S21', code: 'DN01', name: 'Công ty TNHH Đóng gói Trái cây Mẫu', kind: 'Doanh nghiệp', tax: '6000000021', address: 'Xã Ea Kly, tỉnh Đắk Lắk', phone: '0262 000 021', bank: 'Ngân hàng Mẫu 0000000021', contact: 'Phòng mua bán', msvt: 'VN-DLRC-9021', csdg: 'VN-DLCS-9021', note: 'Bán lại hàng loại C sau phân loại, có hóa đơn', ...born },
  { id: 'S22', code: 'DV01', name: 'Công ty Vận tải lạnh Mẫu', kind: 'Dịch vụ', tax: '6000000022', address: 'Phường Buôn Ma Thuột, tỉnh Đắk Lắk', phone: '0262 000 022', bank: 'Ngân hàng Mẫu 0000000022', contact: 'Điều phối xe', ...born });
const kh = (id, code, name, kind, country, address, x = {}) => S.customers.push({ id, code, name, kind, country, tax: '', address, phone: '', email: '', contact: '', ...born, ...x });
kh('C1', 'KH-CN01', 'Guangxi Mau Frozen Food Co., Ltd', 'Xuất khẩu', 'Trung Quốc', 'Pingxiang, Guangxi, China'); kh('C2', 'KH-CN02', 'Shenzhen Mau Fruit Import Co., Ltd', 'Xuất khẩu', 'Trung Quốc', 'Shenzhen, Guangdong, China');
kh('C3', 'KH-ND01', 'Công ty TNHH Xuất khẩu Trái cây Mẫu', 'Nội địa', 'Việt Nam', 'Phường Buôn Ma Thuột, tỉnh Đắk Lắk', { tax: '6000000031', phone: '0262 000 031' });
kh('C4', 'KH-ND02', 'Công ty CP Bánh kẹo Mẫu', 'Nội địa', 'Việt Nam', 'TP. Hồ Chí Minh', { tax: '0300000032', phone: '028 0000 0032' }); kh('C5', 'KH-ND03', 'Cửa hàng Đặc sản Tây Nguyên Mẫu', 'Nội địa', 'Việt Nam', 'Phường Buôn Ma Thuột, tỉnh Đắk Lắk', { phone: '0900 000 033' });

/* ---- Chứng từ ---- */
function doc(kind, data, by, hm, o = {}) {
  const d = createDoc(S, kind, data, by), day = data.date; d.id = 'D' + d.seq; d.createdAt = at(day, hm);
  const t = (n) => new Date(Date.parse(d.createdAt) + n * 6e4).toISOString(), step = (to, by2, n) => { d.history.push({ from: d.status, to, by: by2, at: t(n), reason: '' }); d.status = to; };
  const bad = E.validateDoc(S, kind, d, { forPost: true }); if (bad.length) throw new Error(d.no + ': ' + bad.join(' '));
  if (o.stop === 'DRAFT') return d; step('SUBMITTED', by, 5); if (o.stop) return d;
  step('APPROVED', GD, 25); step('POSTED', KT, 40); d.postedAt = t(40); d.postedBy = KT; rebuildAll(S);
  const short = Object.values(S.derived).flatMap((r) => r.errors || []); if (short.length) throw new Error(d.no + ': ' + JSON.stringify(short[0])); return d;
}
const amount = (d) => d.lines.reduce((s, l) => s + Math.round(l.qty * l.price), 0);
let np = 0; const cnt = { PAY: 0, RECEIPT: 0 };
const pay = (type, party, partyId, day, amt, docIds, note, method = 'Chuyển khoản', account = '') => S.payments.push({ id: 'PAY' + pad(++np, 4), no: (type === 'PAY' ? 'PC' : 'PT') + pad(++cnt[type], 4), type, party, partyId, date: day, amount: Math.round(amt), method, account, note, docIds, status: 'POSTED', createdBy: KT, createdAt: at(day, '16:30') });
const sup = (id) => S.suppliers.find((x) => x.id === id);

/** Mua tại vườn: loại A bán tươi, loại B, C đưa bóc múi. Trả tiền trong ngày hoặc hôm sau, qua ngân hàng. */
let hdv = 0, bk = 0;
function buy(day, sid, raw, qRaw, qA, o = {}) {
  const s = sup(sid), n = pad(S.docs.receipts.length + 1, 3), org = s.kind === 'Doanh nghiệp', lines = [], pr = raw === 'P2' ? between(38500, 42500, 500) : between(25000, 28000, 500);
  lines.push({ productId: raw, lot: 'NL' + n + '-' + s.code, location: 'Khu tiếp nhận', qty: qRaw, price: o.price || pr + (org ? 1000 : 0), unit: 'Kg' });
  if (qA) lines.push({ productId: 'P1', lot: 'A' + n + '-' + s.code, location: 'Khu hàng bán tươi', qty: qA, price: between(82000, 88000, 500), unit: 'Kg' });
  const r = doc('receipts', { date: day, warehouseId: 'W1', supplierId: sid, deliverer: org ? 'Xe bên bán' : 'Tổ cắt, tổ cân tại vườn', lines, purchaseDoc: org ? 'invoice' : 'bk02', bkNo: org ? '' : 'BK02-' + pad(++bk, 4), invoiceNo: org ? pad(1200 + ++hdv, 8) : '', dueDate: plus(day, org ? 5 : 1), note: org ? 'Hàng loại C sau phân loại, giao tận xưởng.' : 'Cắt, phân loại và cân tại vườn, hai bên ký phiếu cân. Người bán ký Bảng kê 02.', delivery: o.stop ? { status: 'transit', planAt: day + 'T17:00', driver: 'Tài xế Mẫu 1', vehicle: '47C-000.01', mode: 'Thuê đơn vị vận chuyển' } : { status: 'done', doneAt: day + 'T10:30', driver: 'Tài xế Mẫu ' + (S.docs.receipts.length % 3 + 1), vehicle: '47C-000.0' + (S.docs.receipts.length % 3 + 1), mode: org ? 'Bên bán giao tận nơi' : 'Thuê đơn vị vận chuyển' } }, TM, o.hm || '10:45', o);
  if (o.stop) return r;
  if (!org && !o.small) { const kg = qRaw + qA, ship = Math.round(kg * between(280, 340, 10)), ls = [{ type: 'loading', desc: 'Công cắt, bốc xếp tại vườn', amount: Math.round(kg * 220), method: 'weight' }, { type: 'freight', desc: 'Xe tải chở về xưởng', amount: ship, method: 'weight' }, { type: 'vat', desc: 'Thuế GTGT 8% của cước xe', amount: Math.round(ship * 0.08), method: 'weight' }].map((l) => { const T = COST_TYPES[l.type], x = { ...l, params: {}, capitalize: !!T.cap, sign: T.sign }; x.alloc = T.cap ? E.computeAlloc ? E.computeAlloc(S, r, x) : split(r, x.amount) : {}; return x; });
    doc('costs', { date: day, warehouseId: 'W1', receiptId: r.id, receiptIds: [r.id], supplierId: 'S22', invoiceNo: pad(3400 + S.docs.costs.length, 8), note: 'Chi phí thu mua ' + r.no, lines: ls }, TM, '13:30'); }
  if (!o.unpaid) pay('PAY', 'supplier', sid, org ? plus(day, 3) > END ? END : plus(day, 3) : day, amount(r), [r.id], 'Trả tiền mua sầu riêng ' + r.no, o.small ? 'Tiền mặt' : 'Chuyển khoản', o.small ? '' : s.bank);
  return r;
}
const split = (r, amt) => { const a = {}, tot = r.lines.reduce((s, l) => s + l.qty, 0); let used = 0; r.lines.forEach((l, i) => { a[l.lineNo] = i === r.lines.length - 1 ? amt - used : Math.round(amt * l.qty / tot); used += a[l.lineNo]; }); return a; };

/** Một mẻ: ủ chín, tách múi, cấp đông, đóng gói. bat = ngày bắt đầu; out = tỷ lệ cơm nguyên, vụn. */
const BB = { P2: ['P4', 187200, 'Dona'], P3: ['P5', 122200, 'Ri6'] };
function batch(n, raw, recs, o = {}) {
  const [tp, price, giong] = BB[raw], d0 = D(n), d2 = plus(d0, 2), d3 = plus(d0, 3), no = 'SX' + pad(S.productions.length + 1, 3), id = 'SXM' + pad(S.productions.length + 1, 3), take = recs.map((r) => r.lines.find((l) => l.productId === raw)).concat(o.also ? o.also() : []), kg = take.reduce((s, l) => s + l.qty, 0);
  const p = { id, no, status: 'OPEN', date: d0, due: d3, warehouseId: 'W1', note: 'Ủ chín, tách múi bỏ hạt, cấp đông ' + giong, outs: [{ productId: tp, qty: Math.round(kg * .285 / 10) * 10, price }, { productId: 'P6', qty: Math.round(kg * .02 / 10) * 10, price: 78000 }], plan: [], costs: [], byproducts: [], method: 'price', logs: [], from: '', createdBy: SX, createdAt: at(d0, '11:30'), history: [] };
  S.productions.push(p); const log = (day, hm, stage, temp, note) => { if (day + hm <= END + '16:00') p.logs.push({ at: day + 'T' + hm, stage, temp, note, by: SX }); };
  const iss = doc('outbounds', { date: d0, warehouseId: 'W1', outType: 'Production', prodId: id, customerId: '', refNo: no, note: 'Nguyên liệu cho ' + no, lines: take.map((l) => ({ productId: raw, qty: l.qty, unit: 'Kg', pickLot: l.lot })) }, SX, '13:45'); void iss;
  let used = kg; if (o.back) { const l = take.at(-1); doc('returns', { date: plus(d0, 1), warehouseId: 'W1', outboundId: iss.id, outboundNo: iss.no, prodId: id, reason: 'Trả nguyên liệu thừa của ' + no, lines: [{ productId: raw, lot: l.lot, qty: o.back, unit: 'Kg' }] }, SX, '09:00'); used -= o.back; }
  log(d0, '14:00', 'Phân loại', 27, 'Loại trái sâu, thối; treo thẻ lô theo từng vườn'); log(d0, '15:30', 'Ủ chín', 28, 'Xếp phòng ủ, thông gió'); log(plus(d0, 1), '16:00', 'Ủ chín', 27, 'Kiểm độ chín: cuống khô, trái có mùi thơm');
  log(d2, '05:30', 'Rửa, bóc múi', 20, 'Rửa vỏ, để ráo, tách múi bỏ hạt, soi dị vật'); log(d2, '14:30', 'Cấp đông', -38, 'Đưa vào hầm đông, giữ -35°C trở xuống trên 1 giờ'); log(d2, '21:00', 'Cấp đông', -18, 'Tâm sản phẩm đạt -18°C sau 6 giờ 30 phút');
  if (o.power) log(d2, '18:10', 'Cấp đông', -29, 'Mất điện 50 phút, chạy máy phát; loại phần cơm chảy nước');
  log(d3, '06:30', 'Đóng gói', 8, 'Dò kim loại, đóng thùng 10 kg, dán nhãn có mã lô, mã cơ sở'); log(d3, '09:30', 'Nhập kho lạnh', -20, 'Xếp kho lạnh, ghi nhiệt độ mỗi 4 giờ');
  p.logs.sort((a, b) => (a.at < b.at ? -1 : 1));
  if (d3 > END) return p;
  const got = Math.round(used * (raw === 'P2' ? .278 + rnd() * .014 : .292 + rnd() * .012) * (o.power ? .975 : 1) / 10) * 10, vun = Math.round(used * (.018 + rnd() * .006) / 10) * 10, lot = (pid) => no + '-' + S.products.find((x) => x.id === pid).code, loc = S.productions.length % 2 ? 'Kho lạnh dãy A' : 'Kho lạnh dãy B';
  const old = S.productions.filter((x) => x.costed && x.costed.units[tp]).at(-1), u = (pid, d) => Math.round(old && old.costed.units[pid] || d);
  doc('adjustments', { date: d3, warehouseId: 'W2', prodId: id, reason: 'Nhập thành phẩm ' + no, lines: [[tp, got, raw === 'P2' ? 155000 : 100000], ['P6', vun, 63000]].map(([productId, qty, uc]) => ({ adj: 'inc', type: 'IN', productId, lot: lot(productId), qty, unit: 'Kg', unitCost: u(productId, uc), mfgDate: d2, expDate: months(d2, productId === 'P6' ? 18 : 24), location: loc, receiptDate: '' })) }, SX, '09:45');
  dos('lot', { refId: tp, lot: lot(tp), type: 'kiemlo', no: 'KN-MẪU-' + no.slice(2), issued: plus(d3, 2), note: 'Cadimi, vàng O, dư lượng thuốc BVTV, vi sinh: đạt' }, plus(d3, 2)); dos('batch', { refId: id, type: 'nhietdo', no: 'NĐ-' + no, issued: d3, note: 'Nhật ký hầm đông và kho lạnh' }, d3); dos('batch', { refId: id, type: 'phieuxuong', no: 'PX-' + no, issued: d3 }, d3);
  if (o.wait) return p;
  p.costs = [{ type: 'Nhân công', amount: Math.round(got * 6600 / 1e4) * 1e4, ref: 'Bảng chấm công ' + no }, { type: 'Điện, nước, gas', amount: Math.round(got * 2800 / 1e4) * 1e4, ref: 'Phân bổ theo giờ chạy hầm đông' }, { type: 'Bao bì, tem nhãn', amount: Math.round((got + vun) * 2900 / 1e4) * 1e4, ref: 'Túi PE, thùng 10 kg, tem lô' }, { type: 'Khấu hao máy', amount: 5000000, ref: 'Hầm đông, kho lạnh' }, { type: 'Khác', amount: 4200000, ref: 'Kiểm nghiệm lô' }];
  p.byproducts = [{ name: 'Vỏ, hạt bán làm phân hữu cơ', qty: Math.round(used * .62), unit: 'kg', amount: Math.round(used * .62 * 300 / 1000) * 1000 }];
  if (o.power) { p.abnormal = 6200000; p.abnormalNote = 'Mất điện 50 phút, loại 40 kg cơm chảy nước'; }
  rebuildAll(S); const c = prodCalc(S, p), done = at(plus(d3, 1), '09:00');
  p.costed = { at: done, who: KT, material: c.material, other: c.other, byproduct: c.by, abnormal: c.abnormal, total: c.total, byQty: c.byQty, units: c.units, rows: c.rows.map((r) => ({ productId: r.productId, qty: r.qty, cost: r.cost, unit: r.unit, share: r.share, price: r.price })) };
  Object.assign(p, { status: 'DONE', doneBy: KT, doneAt: done }); p.history.push({ to: 'DONE', by: KT, at: done }); rebuildAll(S); return p;
}
let nh = 0; function dos(scope, x, day, by = KT) { if (day > END) return; S.dossiers.push({ id: 'HS' + pad(++nh, 4), scope, refId: '', lot: '', no: '', issued: '', expires: '', note: '', na: false, reason: '', createdBy: by, createdAt: at(day, '15:00'), ...x }); }
let hd = 400; const vat = () => pad(++hd, 8);
function sell(day, cid, lines, x = {}, o = {}) { return doc('outbounds', { date: day, warehouseId: lines[0].productId === 'P1' ? 'W1' : 'W2', outType: 'Sales', customerId: cid, refNo: '', dueDate: plus(day, 7), lines: lines.map((l) => ({ unit: 'Kg', ...l })), ...x }, XK, o.hm || '15:15', o); }
const left = (pid, w, lot) => S.derived[pid + '|' + w].layers.filter((l) => !lot || l.lot === lot).reduce((s, l) => s + l.remaining, 0);
/** Bán hết hàng loại A đang có: xe đến lấy, giá theo ngày. */
const fresh = (n, o = {}) => { const q = Math.round(left('P1', 'W1')) - (o.keep || 0), day = D(n), s = sell(day, 'C3', [{ productId: 'P1', qty: q, price: between(95000, 99000, 500) }], { vatNo: vat(), taxInfo: { vatDate: day }, note: 'Bán tươi cho đơn vị xuất khẩu, bên mua nhận tại xưởng.', delivery: { status: 'done', doneAt: day + 'T17:30', mode: 'Khách tự đến lấy' } }); if (o.paid && D(o.paid) <= END) pay('RECEIPT', 'customer', 'C3', D(o.paid), amount(s), [s.id], 'Thu tiền hàng ' + s.no); return s; };

/* ---- 30 ngày ---- */
const T = []; const on = (n, f) => T.push([n, T.length, f]), R = {};
const lo = (n, raw, list) => on(n - 0.2, () => { R[n] = list.map(([sid, q, a]) => buy(D(n), sid, raw, q, a)); });
lo(1, 'P2', [['S1', 3120, 1240], ['S4', 3560, 1480], ['S21', 2400, 0]]); on(1, () => batch(1, 'P2', R[1]));
lo(3, 'P2', [['S2', 2840, 960], ['S8', 3310, 1320], ['S13', 2760, 780]]); on(3, () => batch(3, 'P2', R[3])); on(4, () => fresh(4, { paid: 9 }));
lo(5, 'P3', [['S3', 2680, 0], ['S6', 3240, 0], ['S14', 2150, 0]]); on(5, () => batch(5, 'P3', R[5]));
lo(8, 'P2', [['S10', 3420, 1150], ['S11', 3080, 1040], ['S21', 2950, 0]]); on(8, () => batch(8, 'P2', R[8]));
lo(10, 'P2', [['S7', 2930, 890], ['S15', 3640, 1410], ['S9', 2520, 760]]); on(10, () => batch(10, 'P2', [R.le9, ...R[10]], { back: 160 })); on(11, () => fresh(11, { paid: 17 }));
lo(13, 'P2', [['S5', 2360, 720], ['S1', 3280, 1190], ['S4', 3450, 1360]]); on(13, () => batch(13, 'P2', R[13], { also: () => [{ lot: R[10].at(-1).lines[0].lot, qty: 160 }] })); on(14, () => fresh(14, { paid: 21 }));
lo(15, 'P3', [['S6', 3380, 0], ['S14', 2920, 0], ['S3', 2240, 0]]); on(15, () => batch(15, 'P3', R[15]));
lo(18, 'P2', [['S8', 3640, 1420], ['S2', 2730, 910], ['S21', 2600, 0]]); on(18, () => batch(18, 'P2', R[18])); on(19, () => fresh(19, { paid: 25 }));
lo(20, 'P2', [['S10', 3510, 1230], ['S13', 2890, 860], ['S11', 2740, 970]]); on(20, () => batch(20, 'P2', R[20], { power: 1 }));
lo(22, 'P3', [['S6', 2960, 0], ['S3', 2480, 0], ['S14', 2710, 0]]); on(22, () => batch(22, 'P3', R[22])); on(22.5, () => fresh(22, { paid: 29 }));
lo(25, 'P2', [['S15', 3720, 1380], ['S7', 2850, 940], ['S9', 2610, 820]]); on(25, () => batch(25, 'P2', [R.le24, ...R[25]], { wait: 1 })); on(26, () => fresh(26));
lo(28, 'P2', [['S4', 3390, 1260], ['S1', 2980, 1120], ['S5', 2270, 640]]); on(28, () => batch(28, 'P2', R[28]));
// Mua lẻ dưới 5 triệu đồng một ngày, trả tiền mặt
on(9, () => R.le9 = buy(D(9), 'S12', 'P2', 105, 0, { small: 1, price: 40000, hm: '08:20' })); on(24, () => R.le24 = buy(D(24), 'S12', 'P2', 112, 0, { small: 1, price: 40500, hm: '08:20' }));
// Hàng tươi hỏng: có người duyệt, có lý do
on(13.9, () => doc('disposals', { date: D(14), warehouseId: 'W1', approver: GD, reason: 'Trái nứt, thối cuống khi trữ, có biên bản và ảnh chụp', lines: [{ productId: 'P1', lot: R[13][1].lines[1].lot, qty: 38, unit: 'Kg' }] }, TK, '08:10'));
/* Xuất khẩu: đặt cọc 30%, phần còn lại sau thông quan */
const usd = (v) => Math.round(v * RATE);
const lots = (pid) => S.derived[pid + '|W2'].layers.filter((l) => l.remaining > 0).map((l) => [l.lot, l.remaining]);
const pick = (pid, q, price) => { const out = []; for (const [lot, r] of lots(pid)) { const t = Math.min(q, r); if (t > 0) out.push({ productId: pid, qty: t, price, pickLot: lot }); q -= t; } if (q > 0) throw new Error('thiếu ' + pid + ' ' + q); return out; };
const CK = ['pesticide', 'metal', 'yellowO', 'trace', 'label'];
function container(n, cid, k, lines, x) {
  const day = D(n), ma = pad(k, 2), dep = lines.reduce((s, l) => s + l.qty * l.price, 0) * .3; pay('RECEIPT', 'customer', cid, D(n - 6), dep, [], 'Khách đặt cọc 30% hợp đồng HĐXK-MẪU-' + ma + ', USD quy đổi');
  const o = sell(day, cid, lines, { refNo: 'HĐXK-MẪU-' + ma, containerNo: 'MAUU 000' + ma + '0-' + k, sealNo: 'VNMAU' + pad(k, 4), dueDate: plus(day, 10), note: 'Cơm sầu riêng cấp đông, container lạnh 20 feet đặt -20°C, thùng 10 kg. Tỷ giá quy đổi ' + RATE.toLocaleString('vi-VN') + ' đ/USD.',
    compliance: Object.fromEntries(CK.map((c) => [c, { st: 'ok', ref: c === 'label' || c === 'trace' ? '' : 'KN-MẪU-' + ma, date: D(n - 1), by: XK, at: at(D(n - 1), '16:00') }])),
    exportInfo: { destCountry: 'Trung Quốc', contractNo: 'HĐXK-MẪU-' + ma, incoterms: 'DAP', borderGate: 'Hữu Nghị', bolNo: 'BK-MẪU-' + ma, phytoNo: 'KDTV-MẪU-' + ma, invoiceNo: 'INV-MẪU-' + ma, labNo: 'KN-MẪU-' + ma, by: XK, at: at(day, '17:00'), ...x.ex }, delivery: { mode: 'Xe lạnh / container', driver: 'Tài xế Mẫu 5', vehicle: 'Đầu kéo 47H-000.05', ...x.dl } }, { hm: '16:00' });
  if (x.rest) pay('RECEIPT', 'customer', cid, D(x.rest), amount(o) - Math.round(dep), [o.id], 'Khách trả phần còn lại ' + o.containerNo); else S.payments.filter((p) => p.partyId === cid).at(-1).docIds = [o.id];
  return o;
}
on(15.5, () => { const c = container(15, 'C1', 1, pick('P4', 9800, usd(7.2)), { rest: 24, ex: { customsNo: '000000000001', customsDate: D(18), coNo: 'CO-MẪU-01', vatNo: vat(), vatDate: D(18) }, dl: { status: 'done', doneAt: D(18) + 'T14:00' } }); S.payments.find((p) => /HĐXK-MẪU-01/.test(p.note)).docIds = [c.id]; });
on(27.5, () => container(27, 'C2', 2, [...pick('P4', 6600, usd(7.15)), ...pick('P5', 3200, usd(4.7))], { dl: { status: 'transit', planAt: D(30) + 'T18:00' } }));
/* Bán trong nước */
const dom = (n, cid, list, payAt, x = {}) => on(n + .6, () => { const o = sell(D(n), cid, list.flatMap(([p, q, g]) => pick(p, q, g)), { vatNo: vat(), taxInfo: { vatDate: D(n) }, delivery: { status: 'done', doneAt: D(n) + 'T17:00', mode: 'Tự vận chuyển' }, ...x }); if (payAt) pay('RECEIPT', 'customer', cid, D(payAt), amount(o), [o.id], 'Thu tiền hàng ' + o.no); R['o' + n] = o; });
dom(9, 'C5', [['P5', 300, 138000]], 9); dom(12, 'C4', [['P6', 480, 78000]], 19); dom(16, 'C5', [['P4', 220, 208000], ['P5', 260, 138000]], 17); dom(21, 'C4', [['P6', 420, 78000], ['P5', 600, 128000]], 28); dom(23, 'C5', [['P5', 340, 138000]], 23); dom(29, 'C4', [['P6', 390, 79000]], 0);
on(24.7, () => { const o = R.o21, l = o.lines[0]; doc('returns', { date: D(24), warehouseId: 'W2', outboundId: o.id, outboundNo: o.no, reason: 'Thùng rách khi bốc hàng, hàng còn đông cứng, khách trả lại', lines: [{ productId: l.productId, lot: l.pickLot, qty: 20, unit: 'Kg' }] }, XK, '10:20'); });
/* Kiểm kê kho lạnh, hao hụt nhỏ do rách túi */
on(24.9, () => {
  const day = D(24), m = new Map(); allLedger(S).filter((x) => x.warehouseId === 'W2' && x.date <= day).forEach((x) => { const k = x.productId + '|' + x.lot, r = m.get(k) || { productId: x.productId, lot: x.lot, q: 0, v: 0 }; r.q += x.qin + x.qret - x.qout - x.qdis; r.v += x.value; m.set(k, r); });
  const lines = [...m.values()].filter((r) => r.q > .0005).map((r) => ({ productId: r.productId, lot: r.lot, unit: 'Kg', book: Math.round(r.q * 1e3) / 1e3, cost: Math.round(r.v / r.q), counted: Math.round(r.q * 1e3) / 1e3, cause: '', note: '' })), w = lines.find((l) => l.productId === 'P5'); w.counted = w.book - 6; w.cause = 'hao'; w.note = 'Túi rách, rơi vãi khi đảo kho';
  const c = { id: 'KK0001', no: 'KK001', date: day, warehouseId: 'W2', status: 'APPROVED', lines, createdBy: TK, createdAt: at(day, '16:00'), submittedBy: TK, submittedAt: at(day, '17:00'), approvedBy: GD, approvedAt: at(day, '17:20') }; S.counts.push(c);
  c.adjId = doc('adjustments', { date: day, warehouseId: 'W2', reason: 'Chênh lệch kiểm kê ' + c.no, countId: c.id, lines: [{ adj: 'qty', type: 'OUT', productId: w.productId, lot: w.lot, delta: -6, qty: 6, unit: 'Kg', note: 'Hao hụt tự nhiên: ' + w.note }] }, TK, '17:30').id;
});
/* Hôm nay: một xe đang về, chờ duyệt */
on(30, () => buy(D(30), 'S8', 'P2', 2650, 980, { stop: 'SUBMITTED', hm: '14:30' }));
T.sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([, , f]) => f());

/* ---- Hồ sơ pháp lý ---- */
const cty = (type, no, i, e, note = '') => dos('company', { type, no, issued: plus(END, i), expires: e ? plus(END, e) : '', note }, D(0));
cty('dkkd', 'ĐK-MẪU-0001', -900, 0); cty('attp', 'ATTP-MẪU-0001', -400, 695, 'Cơ sở sơ chế, chế biến, bảo quản lạnh'); cty('csdg', 'VN-DLCS-9001', -350, 0); cty('nuocxk', 'GACC-MẪU-0001', -320, 1500, 'Đăng ký cơ sở sản xuất sầu riêng đông lạnh'); cty('pccc', 'PCCC-MẪU-0001', -380, 0); cty('moitruong', 'MT-MẪU-0001', -380, 1400); cty('nuoc', 'KN-NƯỚC-MẪU', -290, 75, 'Nên lấy mẫu lại trước khi hết hạn'); cty('suckhoe', 'DS-MẪU-0001', -200, 165);
for (const p of ['P4', 'P5']) { dos('product', { refId: p, type: 'congbo', no: 'TCB-MẪU-' + p, issued: plus(END, -300) }, D(0)); dos('product', { refId: p, type: 'kiemnghiem', no: 'KN-SP-MẪU-' + p, issued: plus(END, -120), expires: plus(END, 245) }, D(0)); dos('product', { refId: p, type: 'nhanhang', no: 'NHAN-' + p, issued: plus(END, -300), note: 'Nhãn tiếng Việt và tiếng Trung' }, D(0)); }
S.suppliers.filter((s) => s.msvt && s.id !== 'S21').forEach((s, i) => { dos('supplier', { refId: s.id, type: 'msvt', no: s.msvt, issued: plus(END, -500 + i * 9), note: 'Diện tích ' + String(s.area).replace('.', ',') + ' ha' }, D(0)); if (i % 6 !== 5) dos('supplier', { refId: s.id, type: 'camket', no: 'CK-MẪU-' + s.code, issued: plus(END, -260 + i * 5), expires: plus(END, 105 + i * 5) }, D(0)); });

rebuildAll(S); S.derived = {}; S.audit = []; S.recalcLogs = [];
const out = 'functions/_lib/samples/durian-prod-30d.json'; writeFileSync(out, JSON.stringify(S)); void KIND_INFO;
console.log('Đã sinh', out, Math.round(JSON.stringify(S).length / 1024) + ' KB', Object.entries(S.docs).map(([k, v]) => k + ':' + v.length).join(' '), 'mẻ:' + S.productions.length, 'thu chi:' + S.payments.length);
