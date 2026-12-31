// Sinh functions/_lib/samples/htx-krongpac-2026.json: một hợp tác xã ở Krông Pắc trong vụ 2026 (01/8 đến 31/12/2026), bốn mảng:
// sầu riêng tươi xuất khẩu, cơm cấp đông, sấy thăng hoa, phân hữu cơ bán chịu cho nông hộ.
// Chạy: node scripts/mau-krongpac/du-lieu.mjs, rồi node scripts/mau-krongpac/tep.mjs để dựng tệp đính kèm và hồ sơ ký số.
// Phiếu đi qua đúng bộ tính kho, giá thành của ứng dụng (functions/_lib/engine.js) nên tồn, giá vốn khớp.
// Người, tổ chức, CCCD, số giấy, số tài khoản đều đặt ra. Mặt bằng giá, kỹ thuật tham khảo vụ 2026:
//  - Dona A tại vườn 72 đến 98 nghìn, B 58 đến 79 nghìn, C và dạt 27 đến 36 nghìn đồng/kg; Ri6 A 35 đến 54 nghìn. Cuối tháng 12 lên 100 nghìn cho loại A.
//  - Cơm sầu riêng 28 đến 30% khối lượng trái; sấy thăng hoa 3 đến 4 kg cơm ra 1 kg khô, sấy 20 đến 36 giờ sau khi cấp đông -40°C.
//  - Phân hữu cơ vi sinh bao 25 kg 100 đến 250 nghìn đồng.
import { writeFileSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createDoc, rebuildAll, allLedger, allLayers, prodCalc, prodWip, COST_TYPES, validateDoc } from '../../functions/_lib/engine.js';

globalThis.window = globalThis; vm.runInThisContext(readFileSync('public/app/dinhmuc.js', 'utf8'));
const NORM = globalThis.NORM;

export const START = '2026-08-01', END = '2026-12-31', RATE = 26000;
const plus = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const months = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
const Y = (md) => '2026-' + md, pad = (n, l) => String(n).padStart(l, '0');
/** Giờ Việt Nam của một ngày, ghi theo UTC như ứng dụng. */
const at = (day, hm) => new Date(Date.parse(day + 'T' + hm + ':00Z') - 7 * 36e5).toISOString();
let seed = 20261231; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const between = (a, b, step = 1) => Math.round((a + rnd() * (b - a)) / step) * step;
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const sunday = (d) => new Date(d + 'T00:00:00Z').getUTCDay() === 0;
const workday = (d) => { while ([0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay()) || d === '2026-09-02') d = plus(d, 1); return d; };

/* ---- Bộ máy ---- */
const GD = 'Nguyễn Đức Thành', KT = 'Trần Thị Thu Hà', TK = 'Lê Văn Hùng', TM = 'Y Thắng Niê', SX = 'H Nga Byă', KD = 'Phạm Minh Tuấn', VT = 'Hoàng Thị Lan', HT = 'Y Phong Mlô';
const S = {
  ver: 3, meta: { seq: 0, counters: {}, idn: 0, sampleEnd: END, keepDates: true, upgraded: 2 },
  settings: { backdatePolicy: 'warn', requireApproval: true, requireLocation: false, agingDays: 90, company: 'HTX Xanh Krông Pắc', bizType: 'fresh', orgType: 'htx-ca', industries: ['durian-cn', 'domestic-fresh', 'agri-input'], csdgCode: 'VN-DLCS-9001', setup: { approval: 1 },
    production: { at: at(START, '07:00'), by: 'Dữ liệu mẫu' }, dossierAsk: { che: '1', xk: '1', nhan: '1', nong: '1', thue: '0' },
    printInfo: { name: 'HTX Xanh Krông Pắc', tax: '6000000000', phone: '0262 000 000', address: 'Thôn 5, xã Krông Pắc, tỉnh Đắk Lắk', director: GD, accountant: KT } },
  categories: ['Sầu riêng tươi', 'Sầu riêng cấp đông', 'Sầu riêng sấy thăng hoa', 'Phân hữu cơ', 'Bao bì, tem nhãn'], units: ['Kg', 'Tấn', 'Túi', 'Thùng', 'Bao', 'Can', 'Cái'],
  products: [], warehouses: [], suppliers: [], customers: [], locations: [],
  docs: { openings: [], receipts: [], costs: [], outbounds: [], returns: [], disposals: [], adjustments: [] },
  derived: {}, audit: [], recalcLogs: [], permVer: 2, payments: [], productions: [], recipes: [], dossiers: [], counts: [], taxBook: {}, bankMarks: {},
  users: [[GD, 'Chủ tịch HĐQT, Giám đốc', 'Quản trị viên'], [KT, 'Kế toán trưởng', 'Kế toán'], [TK, 'Thủ kho', 'Thủ kho'], [TM, 'Tổ trưởng thu mua', 'Thu mua'], [SX, 'Tổ trưởng xưởng chế biến', 'Sản xuất'], [KD, 'Phụ trách bán hàng, xuất khẩu', 'Kinh doanh'], [VT, 'Phụ trách cửa hàng vật tư', 'Kinh doanh'], [HT, 'Nhân viên giao nhận', 'Giao hàng hiện trường']].map(([name, title, role], i) => ({ id: 'U' + (i + 1), name, title, role, status: 'Active' })),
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
const born = { createdAt: at(START, '07:00'), createdBy: GD, status: 'Active' };
const sp = (id, code, name, c, unit, weightKg, vat, x = {}) => S.products.push({ id, code, name, unit, altUnit: '', altFactor: '', category: S.categories[c], vat, kind: '', spec: '', alias: '', minStock: 0, trackLot: true, trackFifo: true, weightKg, weightVal: weightKg, weightUnit: 'Kg', defSupplier: '', ...born, ...x });
sp('P1', 'SR-DONA-A', 'Sầu riêng Dona tươi loại A', 0, 'Kg', 1, '5%', { spec: 'Trái 2,7 hộc trở lên, 2 đến 5 kg' });
sp('P2', 'SR-DONA-B', 'Sầu riêng Dona tươi loại B', 0, 'Kg', 1, '5%', { spec: 'Trái 2 đến 2,5 hộc, 1,8 đến 5,5 kg' });
sp('P3', 'SR-DONA-C', 'Sầu riêng Dona loại C, dạt (bóc múi)', 0, 'Kg', 1, '5%', { spec: 'Lệch hộc, xấu vỏ, cơm đạt' });
sp('P4', 'SR-RI6-A', 'Sầu riêng Ri6 tươi loại A', 0, 'Kg', 1, '5%', { spec: 'Bán nội địa' });
sp('P5', 'SR-RI6-C', 'Sầu riêng Ri6 loại B, C (bóc múi)', 0, 'Kg', 1, '5%', { spec: 'Nguyên liệu bóc múi' });
sp('P6', 'CD-DONA', 'Cơm sầu riêng Dona cấp đông', 1, 'Kg', 1, '5%', { spec: 'Tách hạt, thùng 10 kg, bảo quản -18°C', shelfMonths: 24, minStock: 1000 });
sp('P7', 'CD-RI6', 'Cơm sầu riêng Ri6 cấp đông', 1, 'Kg', 1, '5%', { spec: 'Tách hạt, thùng 10 kg, bảo quản -18°C', shelfMonths: 24, minStock: 300 });
sp('P8', 'CD-VUN', 'Cơm sầu riêng vụn cấp đông', 1, 'Kg', 1, '5%', { spec: 'Thùng 10 kg, làm nhân bánh, kem', shelfMonths: 18 });
sp('P9', 'STH-DONA-50', 'Sầu riêng Dona sấy thăng hoa 50 g', 2, 'Túi', 0.05, '8%', { spec: 'Túi nhôm có khóa kéo, gói hút ẩm', shelfMonths: 18, minStock: 1500 });
sp('P10', 'STH-RI6-50', 'Sầu riêng Ri6 sấy thăng hoa 50 g', 2, 'Túi', 0.05, '8%', { spec: 'Túi nhôm có khóa kéo, gói hút ẩm', shelfMonths: 18, minStock: 500 });
sp('P11', 'STH-VUN', 'Sầu riêng sấy thăng hoa vụn', 2, 'Kg', 1, '8%', { spec: 'Túi 1 kg, làm bánh kẹo', shelfMonths: 12 });
sp('P12', 'PHC-VS-25', 'Phân hữu cơ vi sinh, bao 25 kg', 3, 'Bao', 25, '5%', { ptype: 'Phân bón', spec: 'Hữu cơ 30%, vi sinh vật có ích', shelfMonths: 24, minStock: 300 });
sp('P13', 'PHC-VIEN-25', 'Phân hữu cơ viên nén, bao 25 kg', 3, 'Bao', 25, '5%', { ptype: 'Phân bón', spec: 'Hữu cơ 45%, nén viên', shelfMonths: 24, minStock: 200 });
sp('P14', 'PHC-KHOANG-50', 'Phân hữu cơ khoáng, bao 50 kg', 3, 'Bao', 50, '5%', { ptype: 'Phân bón', spec: 'Hữu cơ 15%, NPK 5-5-5', shelfMonths: 24, minStock: 100 });
sp('P15', 'PHC-DAMCA-20', 'Phân hữu cơ dạng lỏng đạm cá, can 20 lít', 3, 'Can', 22, '5%', { ptype: 'Phân bón', spec: 'Tưới gốc, pha 1:200', shelfMonths: 24, minStock: 20 });
sp('P16', 'BB-THUNG-18', 'Thùng carton sầu riêng tươi 18 kg', 4, 'Cái', 1.1, '8%', { spec: '5 lớp, in nhãn tiếng Trung, MSVT, CSĐG', minStock: 1000 });
sp('P17', 'BB-THUNG-10', 'Thùng carton 10 kg kèm túi PE lót', 4, 'Cái', 0.55, '8%', { spec: 'Hàng cấp đông', minStock: 400 });
sp('P18', 'BB-TUI-50', 'Túi nhôm khóa kéo 50 g kèm gói hút ẩm', 4, 'Cái', 0.012, '8%', { spec: 'In sẵn nhãn hàng sấy thăng hoa', minStock: 4000 });
[['W1', 'XUONG-TUOI', 'Xưởng tiếp nhận, đóng gói, bóc múi'], ['W2', 'KHO-LANH', 'Kho lạnh -18°C và xưởng sấy thăng hoa'], ['W3', 'KHO-KHO', 'Kho thành phẩm sấy, khô mát'], ['W4', 'KHO-PHAN', 'Kho phân hữu cơ']].forEach(([id, code, name]) => S.warehouses.push({ id, code, name, manager: id === 'W4' ? VT : TK, location: 'Thôn 5, xã Krông Pắc, tỉnh Đắk Lắk', ...born }));
[['Khu tiếp nhận', 'Tiếp nhận', 'W1'], ['Phòng ủ chín', 'Ủ chín', 'W1'], ['Khu hàng xuất tươi', 'Hàng tươi', 'W1'], ['Kệ bao bì W1', 'Bao bì', 'W1'], ['Kho lạnh dãy A', 'Kho lạnh', 'W2'], ['Kho lạnh dãy B', 'Kho lạnh', 'W2'], ['Kệ bao bì xưởng sấy', 'Bao bì', 'W2'], ['Kệ thành phẩm sấy', 'Thành phẩm', 'W3'], ['Pallet phân bao', 'Phân bón', 'W4'], ['Pallet phân lỏng', 'Phân bón', 'W4']].forEach(([n, zone, warehouseId], i) => S.locations.push({ id: 'LOC' + (i + 1), code: n, name: n, zone, warehouseId, status: 'Active', createdBy: GD }));

/* Thành viên: vừa bán sầu riêng cho HTX, vừa mua phân của HTX. Mỗi mã số vùng trồng gồm nhiều hộ liền khoảnh. */
const TV = [['Nguyễn Văn An', 3.2], ['Y Bhem Niê', 2.6], ['Trần Thị Cúc', 2.1], ['Lê Văn Dũng', 4.0], ['H Yến Byă', 1.8], ['Phạm Văn Giang', 2.9], ['Hoàng Thị Hà', 2.4], ['Y Khoa Mlô', 3.5], ['Đỗ Văn Lâm', 2.2], ['Bùi Thị Mai', 3.0], ['Võ Văn Nam', 2.7], ['Đặng Thị Oanh', 1.5], ['Phan Văn Phúc', 3.4],
  ['Huỳnh Thị Quý', 2.5], ['Ngô Văn Sơn', 3.1], ['Y Tuân Kbuôr', 2.3], ['Lý Thị Thảo', 2.0], ['Trương Văn Út', 2.8], ['H Loan Ayŭn', 1.6], ['Vũ Đình Vinh', 3.6], ['Cao Thị Xuân', 2.2], ['Mai Văn Yên', 2.6], ['Dương Văn Bảy', 1.9], ['Y Wel Êban', 2.4], ['Tạ Thị Chín', 1.4], ['Lương Văn Đạt', 2.8]];
const XA = ['Krông Pắc', 'Ea Kly', 'Ea Phê', 'Ea Knuếc'];
const VUON = [['Nguyễn Thị Bích', 1.7], ['Y Djan Niê', 1.3], ['Trịnh Văn Hòa', 2.0]];
const person = (i, name, area, tv) => { const n = pad(i, 2), g = i % 4, code = (tv ? 'TV' : 'NV') + n;
  return { code, name, tax: '', address: 'Thôn ' + (i % 9 + 1) + ', xã ' + XA[g] + ', tỉnh Đắk Lắk', phone: '0900 000 1' + n, email: '', contact: name, note: 'Dữ liệu mẫu', msvt: tv ? 'VN-DLRC-900' + (g + 1) : '', area, planQty: Math.round(area * 15.5) * 1000, idNo: '0660000000' + n, bank: 'Ngân hàng Mẫu 00000000' + n }; };
TV.concat(VUON).forEach(([name, area], k) => { const i = k + 1, tv = i <= TV.length, p = person(i, name, area, tv);
  S.suppliers.push({ id: 'S' + i, ...p, kind: tv ? 'Thành viên HTX' : 'Nhà vườn', landDoc: i === 19 ? '' : 'Giấy chứng nhận quyền sử dụng đất số MẪU-' + p.code.slice(2), ...(i === 5 ? { hardArea: true } : {}), ...born, createdBy: TM });
  if (tv) S.customers.push({ id: 'K' + i, code: p.code, name, kind: 'Thành viên HTX', country: 'Việt Nam', tax: '', address: p.address, phone: p.phone, email: '', contact: name, note: 'Mua phân, trừ vào tiền sầu riêng khi thu hoạch', ...born, createdBy: VT }); });
const ncc = (id, code, name, kind, tail, x = {}) => S.suppliers.push({ id, code, name, kind, tax: '60000000' + tail, address: 'Phường Buôn Ma Thuột, tỉnh Đắk Lắk', phone: '0262 000 0' + tail, email: '', bank: 'Ngân hàng Mẫu 00000000' + tail, contact: 'Phòng kinh doanh', note: 'Dữ liệu mẫu', ...born, ...x });
ncc('S41', 'DN01', 'Công ty TNHH Đóng gói Trái cây Mẫu', 'Doanh nghiệp', '41', { address: 'Xã Ea Kly, tỉnh Đắk Lắk', msvt: 'VN-DLRC-9041', csdg: 'VN-DLCS-9041', note: 'Bán hàng loại C sau phân loại, có hóa đơn' });
ncc('S42', 'DN02', 'Công ty CP Phân bón Hữu cơ Mẫu', 'Doanh nghiệp', '42', { note: 'Cho nợ 45 ngày. Mua lại vỏ sầu riêng của HTX để ủ phân' });
ncc('S43', 'DN03', 'Công ty TNHH Bao bì Mẫu', 'Doanh nghiệp', '43', { note: 'Cho nợ 30 ngày' });
ncc('S44', 'DV01', 'Công ty Vận tải lạnh Mẫu', 'Dịch vụ', '44');
const kh = (id, code, name, kind, country, address, x = {}) => S.customers.push({ id, code, name, kind, country, tax: '', address, phone: '', email: '', contact: '', note: 'Dữ liệu mẫu', ...born, createdBy: KD, ...x });
kh('C1', 'CN01', 'Guangxi Sample Fruit Import Co., Ltd', 'Xuất khẩu', 'Trung Quốc', 'Pingxiang, Guangxi, China'); kh('C2', 'CN02', 'Guangzhou Sample Fresh Trading Co., Ltd', 'Xuất khẩu', 'Trung Quốc', 'Guangzhou, Guangdong, China'); kh('C3', 'CN03', 'Shenzhen Sample Frozen Food Co., Ltd', 'Xuất khẩu', 'Trung Quốc', 'Shenzhen, Guangdong, China');
kh('C4', 'ND01', 'Công ty TNHH Nông sản Nội địa Mẫu', 'Nội địa', 'Việt Nam', 'Phường Thủ Đức, TP. Hồ Chí Minh', { tax: '0300000004', phone: '028 0000 0004' }); kh('C5', 'ND02', 'Công ty CP Bánh kẹo Mẫu', 'Nội địa', 'Việt Nam', 'TP. Hồ Chí Minh', { tax: '0300000005', phone: '028 0000 0005' });
kh('C6', 'ND03', 'Công ty TNHH Quà tặng Doanh nghiệp Mẫu', 'Nội địa', 'Việt Nam', 'TP. Hà Nội', { tax: '0100000006', phone: '024 0000 0006' }); kh('C7', 'ND04', 'Siêu thị Đặc sản Tây Nguyên Mẫu', 'Nội địa', 'Việt Nam', 'Phường Buôn Ma Thuột, tỉnh Đắk Lắk', { tax: '6000000007', phone: '0262 000 007' }); kh('C8', 'ND05', 'Cửa hàng Kem Sầu Mẫu', 'Nội địa', 'Việt Nam', 'Phường Buôn Ma Thuột, tỉnh Đắk Lắk', { phone: '0900 000 208' });
[['K31', 'NH01', 'Trịnh Văn Hòa'], ['K32', 'NH02', 'Nguyễn Hữu Lợi'], ['K33', 'NH03', 'Y Blơi Niê'], ['K34', 'NH04', 'Phùng Thị Tâm'], ['K35', 'NH05', 'Đinh Văn Kha']].forEach(([id, code, name], i) => kh(id, code, name, 'Nội địa', 'Việt Nam', 'Thôn ' + (i + 2) + ', xã ' + XA[i % 4] + ', tỉnh Đắk Lắk', { phone: '0900 000 30' + (i + 1), note: 'Nông hộ ngoài HTX, mua phân', createdBy: VT }));
const sup = (id) => S.suppliers.find((x) => x.id === id), prd = (id) => S.products.find((x) => x.id === id);

/* ---- Chứng từ ---- */
function doc(kind, data, by, hm, o = {}) {
  const d = createDoc(S, kind, data, by), day = data.date; d.id = 'KP' + d.seq; d.createdAt = at(day, hm);
  const t = (n) => new Date(Date.parse(d.createdAt) + n * 6e4).toISOString(), step = (to, who, n) => { d.history.push({ from: d.status, to, by: who, at: t(n), reason: '' }); d.status = to; };
  const bad = validateDoc(S, kind, d, { forPost: true }); if (bad.length) throw new Error(d.no + ' ' + day + ': ' + bad.join(' '));
  if (o.stop === 'DRAFT') return d; step('SUBMITTED', by, 5); if (o.stop === 'SUBMITTED') return d;
  step('APPROVED', GD, 25); if (o.stop) return d; step('POSTED', KT, 40); d.postedAt = t(40); d.postedBy = KT; rebuildAll(S);
  const short = Object.values(S.derived).flatMap((r) => r.errors || []); if (short.length) throw new Error(d.no + ' ' + day + ': ' + JSON.stringify(short[0])); return d;
}
const amount = (d) => Math.round(sum(d.lines, (l) => l.qty * l.price));
const pays = [];
const pay = (type, party, partyId, date, amt, docIds, note, method = 'Chuyển khoản', x = {}) => { if (date > END || !(amt > 0)) return null; const p = { type, party, partyId, date, amount: Math.round(amt), method, account: method === 'Chuyển khoản' && type === 'PAY' ? sup(partyId).bank : '', note, docIds, status: 'POSTED', createdBy: KT, createdAt: at(date, '16:30'), ...x }; pays.push(p); return p; };
let nh = 0; const dos = (scope, type, x, day, by = KT) => { if (day <= END) S.dossiers.push({ id: 'HS' + pad(++nh, 4), scope, type, refId: '', lot: '', no: '', issued: '', expires: '', note: '', na: false, reason: '', createdBy: by, createdAt: at(day, '15:00'), ...x }); };

/** Một dòng lịch: [ngày, giờ xếp thứ tự, việc]. Chạy theo thứ tự thời gian. */
const T = []; const on = (day, h, f) => T.push([day + 'T' + pad(h, 2), T.length, f]);

/* Tồn đầu kỳ */
on(START, 6, () => {
  const L = (productId, qty, price, lot, originalDate, x = {}) => ({ productId, qty, price, lot, originalDate, unit: prd(productId).unit, ...x });
  doc('openings', { date: START, warehouseId: 'W4', note: 'Kiểm kê khi bắt đầu dùng phần mềm', lines: [L('P12', 420, 107000, 'VS-2605', '2026-06-10', { mfgDate: '2026-05-20', expDate: '2028-05-20' }), L('P13', 260, 163000, 'VN-2606', '2026-06-24', { mfgDate: '2026-06-02', expDate: '2028-06-02' }), L('P14', 90, 405000, 'KH-2604', '2026-05-15', { mfgDate: '2026-04-11', expDate: '2028-04-11' }), L('P15', 24, 612000, 'DC-2505', '2025-07-20', { mfgDate: '2025-02-10', expDate: '2027-02-10' })] }, TK, '08:00');
  doc('openings', { date: START, warehouseId: 'W1', note: 'Kiểm kê khi bắt đầu dùng phần mềm', lines: [L('P16', 1250, 21500, 'T18-2607', '2026-07-12'), L('P17', 380, 13800, 'T10-2607', '2026-07-12')] }, TK, '08:20');
  doc('openings', { date: START, warehouseId: 'W2', note: 'Hàng vụ 2025 còn lại', lines: [L('P8', 260, 71000, 'VU2025-VUN', '2025-10-18', { mfgDate: '2025-10-17', expDate: '2027-04-17' }), L('P18', 3000, 2650, 'TUI-2606', '2026-06-28')] }, TK, '08:40');
});

/* Mua sầu riêng tại vườn: mỗi phiếu một hộ, chia loại ngay tại vườn. */
let bk = 0, hdv = 0; const G = { P1: 'A', P2: 'B', P3: 'C', P4: 'A', P5: 'C' };
function buy(day, sid, rows, o = {}) {
  const s = sup(sid), org = s.kind === 'Doanh nghiệp', n = S.docs.receipts.length + 1, tag = day.slice(5, 7) + day.slice(8) + '-' + s.code, tx = n % 3 + 1;
  const lines = rows.map(([productId, qty, price]) => ({ productId, lot: G[productId] + tag, location: ['P1', 'P2', 'P4'].includes(productId) ? 'Khu hàng xuất tươi' : 'Khu tiếp nhận', qty, price, unit: 'Kg' }));
  const r = doc('receipts', { date: day, warehouseId: 'W1', supplierId: sid, deliverer: org ? 'Xe bên bán' : 'Tổ cắt, tổ cân của HTX', lines, purchaseDoc: org ? 'invoice' : 'bk02', bkNo: org ? '' : 'BK02-' + pad(++bk, 4), invoiceNo: org ? pad(1200 + ++hdv, 8) : '', invoiceDate: org ? day : '', dueDate: plus(day, org ? 7 : o.due ?? 3), note: org ? 'Hàng loại C sau phân loại, giao tận xưởng.' : 'Cắt, phân loại, cân tại vườn. Hai bên ký phiếu cân, người bán ký Bảng kê 02.', delivery: { status: o.stop ? 'transit' : 'done', ...(o.stop ? { planAt: day + 'T17:30' } : { doneAt: day + 'T' + (o.at || '11:20') }), driver: org ? 'Tài xế bên bán' : 'Tài xế ' + ['Lâm', 'Hải', 'Phước'][tx - 1], vehicle: org ? '47C-000.41' : '47C-000.0' + tx, mode: org ? 'Bên bán giao tận nơi' : 'Thuê đơn vị vận chuyển', carrier: org ? '' : 'Công ty Vận tải lạnh Mẫu' } }, TM, o.hm || '11:40', o);
  if (o.stop) return r;
  const kg = sum(lines, (l) => l.qty);
  if (!org && !o.small) { const ship = Math.round(kg * between(260, 340, 10)); cost(day, r, [['loading', 'Công cắt, phân loại, bốc xếp tại vườn', Math.round(kg * 450)], ['freight', 'Xe tải chở về xưởng', ship], ['vat', 'Thuế GTGT 8% của cước xe', Math.round(ship * .08)]]); }
  const a = amount(r);
  if (o.cash) pay('PAY', 'supplier', sid, day, a, [r.id], 'Trả tiền sầu riêng ' + r.no, 'Tiền mặt');
  else if (o.unpaid) void 0;
  else if (o.two) { pay('PAY', 'supplier', sid, plus(day, 1), Math.round(a * .7 / 1e6) * 1e6, [r.id], 'Trả đợt 1 (70%) tiền sầu riêng ' + r.no); if (o.two !== 'open') pay('PAY', 'supplier', sid, plus(day, 9), a - Math.round(a * .7 / 1e6) * 1e6, [r.id], 'Trả phần còn lại ' + r.no); }
  else if (!o.manual) pay('PAY', 'supplier', sid, plus(day, org ? 5 : 1), a, [r.id], 'Trả tiền sầu riêng ' + r.no);
  return r;
}
function cost(day, r, rows, o = {}) {
  const lines = rows.map(([type, desc, amt]) => { const C = COST_TYPES[type], l = { type, desc, amount: amt, method: 'weight', params: {}, capitalize: !!C.cap, sign: C.sign, alloc: {} };
    if (C.cap) { const w = (x) => x.qty * prd(x.productId).weightKg, tot = sum(r.lines, w); let used = 0; r.lines.forEach((x, i) => { l.alloc[x.lineNo] = i === r.lines.length - 1 ? amt - used : Math.round(amt * w(x) / tot); used += l.alloc[x.lineNo]; }); } return l; });
  return doc('costs', { date: day, warehouseId: r.warehouseId, receiptId: r.id, receiptIds: [r.id], supplierId: 'S44', invoiceNo: pad(3400 + S.docs.costs.length, 8), note: o.note || 'Chi phí thu mua ' + r.no, lines, ...(o.ref ? { outboundRef: o.ref } : {}) }, o.by || TM, o.hm || '14:00');
}
/* Mua có hóa đơn: phân bón, bao bì */
function order(day, sid, wid, rows, o = {}) {
  const r = doc('receipts', { date: day, warehouseId: wid, supplierId: sid, deliverer: 'Xe bên bán', purchaseDoc: 'invoice', invoiceNo: pad(5100 + S.docs.receipts.length * 7, 8), invoiceDate: day, dueDate: plus(day, o.term), note: o.note || 'Đơn giá chưa gồm thuế GTGT.', lines: rows.map(([productId, qty, price, lot, mfgDate]) => ({ productId, qty, price, lot, unit: prd(productId).unit, location: wid === 'W4' ? (productId === 'P15' ? 'Pallet phân lỏng' : 'Pallet phân bao') : wid === 'W2' ? 'Kệ bao bì xưởng sấy' : 'Kệ bao bì W1', ...(mfgDate ? { mfgDate, expDate: months(mfgDate, 24) } : {}) })), delivery: { status: 'done', doneAt: day + 'T09:30', driver: 'Tài xế bên bán', mode: 'Bên bán giao tận nơi' } }, TK, '10:00');
  cost(day, r, [...(o.unload ? [['loading', 'Công bốc xếp xuống kho', o.unload]] : []), ['vat', 'Thuế GTGT ' + (wid === 'W4' ? '5%' : '8%') + ' trên hóa đơn mua', Math.round(amount(r) * (wid === 'W4' ? .05 : .08))]], { by: KT, note: 'Bốc xếp, thuế đầu vào của ' + r.no, hm: '15:00' });
  let left = amount(r); (o.pay || []).forEach(([n, pct]) => { const v = pct === 1 ? left : Math.round(amount(r) * pct / 1e5) * 1e5; left -= v; pay('PAY', 'supplier', sid, workday(plus(day, n)), v, [r.id], (pct === 1 ? 'Trả đủ ' : 'Trả một phần ') + r.no); }); return r;
}

/* Bán hàng */
let hd = 120; const vat = () => pad(++hd, 8);
const layers = (pid, wid) => ((S.derived[pid + '|' + wid] || {}).layers || []).filter((l) => l.remaining > 1e-6), left = (pid, wid) => sum(layers(pid, wid), (l) => l.remaining);
/** Chọn lô nhập trước, chia dòng theo lô. */
const pick = (pid, wid, q, price) => { const out = []; for (const l of layers(pid, wid)) { const t = Math.min(q, l.remaining); if (t > 0) out.push({ productId: pid, qty: t, price, pickLot: l.lot, unit: prd(pid).unit }); q -= t; if (q <= 0) break; } if (q > 0) throw new Error('thiếu ' + pid + ' ' + q + ' ngày ' + S.docs.outbounds.at(-1).date); return out; };
function sell(day, cid, wid, lines, x = {}, o = {}) { const inv = o.noVat || o.stop ? {} : { vatNo: vat(), taxInfo: { vatDate: day } };
  return doc('outbounds', { date: day, warehouseId: wid, outType: 'Sales', customerId: cid, refNo: '', dueDate: plus(day, 7), delivery: { status: 'done', doneAt: day + 'T16:30', mode: 'Tự vận chuyển', driver: HT, byId: 'U8' }, ...inv, ...x, lines: lines.map((l) => ({ unit: prd(l.productId).unit, ...l })) }, o.by || KD, o.hm || '15:15', o); }
/** Bán trong nước: khách trả sau payAfter ngày (null: chưa trả). */
const dom = (day, cid, wid, items, payAfter, x = {}, o = {}) => on(day, o.h || 15, () => { const s = sell(day, cid, wid, items().flatMap((i) => (o.fifo ? [{ productId: i[0], qty: i[1], price: i[2] }] : pick(i[0], wid, i[1], i[2]))), x, o); if (payAfter != null) pay('RECEIPT', 'customer', cid, plus(day, payAfter), amount(s), [s.id], 'Thu tiền hàng ' + s.no); if (o.keep) R[o.keep] = s; });

/* ---- Vụ thu hoạch: mỗi chuyến container gom của 4 hộ trong 2 ngày ---- */
const R = {}, CK = ['supplier', 'trace', 'label'], LAB = 'Phòng xét nghiệm Mẫu, Buôn Ma Thuột'; // dư lượng, Cadimi, vàng O tự lấy từ phiếu xét nghiệm
let ct = 0; const usd = (v) => Math.round(v * RATE);
function exportDoc(day, cid, wid, lines, z) {
  const n = ++ct, ma = pad(n, 2), hdxk = 'HĐXK-2026-' + ma, val = Math.round(sum(lines, (l) => l.qty * l.price)), dep = Math.round(val * .3 / 1e6) * 1e6, clear = plus(day, 3), done = clear <= END && !z.transit;
  const dp = pay('RECEIPT', 'customer', cid, workday(plus(day, -5)), dep, [], 'Khách đặt cọc 30% hợp đồng ' + hdxk + ', quy đổi từ USD');
  const o = sell(day, cid, wid, lines, { refNo: hdxk, containerNo: 'SAMU 000' + ma + '0-' + n % 10, sealNo: 'VNKP' + pad(n, 4), dueDate: plus(day, 10), note: z.note + ' Tỷ giá quy đổi ' + RATE.toLocaleString('vi-VN') + ' đ/USD.',
    compliance: Object.fromEntries((z.miss ? CK.slice(0, 1) : CK).map((c) => [c, { st: 'ok', ref: '', date: plus(day, -1), by: KD, at: at(plus(day, -1), '16:00') }])),
    exportInfo: { destCountry: 'Trung Quốc', contractNo: hdxk, incoterms: 'DAP', borderGate: 'Hữu Nghị', bolNo: 'VD-2026-' + ma, phytoNo: z.miss ? '' : 'KDTV-MẪU-' + ma, invoiceNo: 'INV-2026-' + ma, ...(done ? { customsNo: '3090000000' + ma, customsDate: clear, coNo: 'CO-MẪU-' + ma, vatNo: vat(), vatDate: workday(plus(clear, 1)) <= END ? workday(plus(clear, 1)) : clear } : {}), by: KD, at: at(done ? clear : day, '17:00') },
    delivery: { mode: 'Xe lạnh / container', carrier: 'Công ty Vận tải lạnh Mẫu', driver: 'Tài xế Quốc', vehicle: '47H-000.0' + (n % 5 + 1), from: 'Xã Krông Pắc, tỉnh Đắk Lắk', to: 'Cửa khẩu Hữu Nghị', ...(done ? { status: 'done', doneAt: clear + 'T14:00' } : { status: 'transit', planAt: clear + 'T18:00' }) } }, { hm: '17:00', noVat: 1 });
  if (dp) dp.docIds = [o.id];
  if (wid === 'W1') dos('order', 'xetnghiem', { refId: o.id, no: 'XN-2026-' + ma, lab: LAB, sampled: plus(day, -1), issued: day, tests: { cadimi: 'ok', vango: 'ok', bvtv: 'ok' } }, day, KD); // hàng đông lạnh lấy theo phiếu của từng lô
  const src = S.docs.receipts.filter((r) => r.warehouseId === 'W1' && r.status === 'POSTED' && r.purchaseDoc === 'bk02').at(-1);
  cost(day, src, [['selling', 'Xe container lạnh Krông Pắc đi Hữu Nghị', between(62e6, 70e6, 5e5)], ['selling', 'Lấy mẫu, kiểm nghiệm, kiểm dịch thực vật', between(7e6, 9e6, 1e5)], ['selling', 'Khai hải quan, bến bãi, chuyển tải tại cửa khẩu', between(13e6, 17e6, 5e5)]], { ref: o.id, by: KD, note: 'Chi phí bán hàng của container ' + o.containerNo, hm: '17:40' });
  if (z.rest) z.rest.forEach(([k, pct]) => pay('RECEIPT', 'customer', cid, workday(plus(day, k)), pct === 1 ? val - dep - sum(pays.filter((p) => p !== dp && p.docIds.includes(o.id)), (p) => p.amount) : Math.round((val - dep) * pct / 1e6) * 1e6, [o.id], (pct === 1 ? 'Khách trả phần còn lại ' : 'Khách trả tiếp ') + hdxk));
  return o;
}
const trip = (k, day, cid, [a, b, c], who, most, z = {}) => { const buys = []; let boxes = most;
  who.forEach((sid, i) => on(plus(day, i < 2 ? -2 : -1), 9 + i, () => { const f = .85 + rnd() * .3, w = [2820 * f, 1760 * f, 1080 * f].map((x) => Math.round(x / 10) * 10), j = () => between(-1500, 1500, 500);
    buys.push(buy(plus(day, i < 2 ? -2 : -1), sid, [['P1', w[0], a * 1000 + j()], ['P2', w[1], b * 1000 + j()], ['P3', w[2], c * 1000 + j()]], { ...(z.buy || {})[i], hm: ['10:40', '15:20', '10:30', '15:40'][i], at: ['10:20', '15:00', '10:10', '15:20'][i] })); }));
  on(plus(day, -1), 17, () => { R['c' + k] = buys.map((r) => r.lines[2]); boxes = Math.min(most, Math.floor((left('P1', 'W1') + left('P2', 'W1') - 60) / 180) * 10); doc('outbounds', { date: plus(day, -1), warehouseId: 'W1', outType: 'Internal', customerId: '', refNo: '', note: 'Thùng đóng gói sầu riêng tươi cho container ngày ' + day.slice(8) + '/' + day.slice(5, 7), lines: [{ productId: 'P16', qty: boxes + between(8, 20), unit: 'Cái' }] }, TK, '18:00'); });
  on(day, 14, () => { const kg = boxes * 18, qa = Math.max(kg - left('P2', 'W1'), Math.min(left('P1', 'W1'), Math.round(kg * .62 / 10) * 10)), qb = kg - qa; const up = (p) => Math.round((p * 1000 + (z.up || 17500)) / RATE / .05) * .05;
    R['x' + k] = exportDoc(day, cid, 'W1', [...pick('P1', 'W1', qa, usd(up(a))), ...pick('P2', 'W1', qb, usd(up(b)))], { note: 'Sầu riêng Dona tươi, ' + boxes + ' thùng 18 kg, container lạnh 40 feet đặt 14°C.', rest: [[7, 1]], ...z });
    const la = Math.round(left('P1', 'W1')), lb = Math.round(left('P2', 'W1')), rest = [la && { productId: 'P1', qty: la, price: (a + 7) * 1000 }, lb && { productId: 'P2', qty: lb, price: (b + 6) * 1000 }].filter(Boolean);
    if (rest.length && !z.hold) { const s = sell(day, 'C4', 'W1', rest, { note: 'Hàng còn lại sau khi đóng container, bên mua nhận tại xưởng.', delivery: { status: 'done', doneAt: day + 'T18:00', mode: 'Khách tự đến lấy' } }, { hm: '17:50' }); if (!z.owe) pay('RECEIPT', 'customer', 'C4', plus(day, 6), amount(s), [s.id], 'Thu tiền hàng ' + s.no); } });
};
trip(1, Y('08-17'), 'C1', [82, 64, 33], ['S1', 'S4', 'S8', 'S13'], 960);
trip(2, Y('08-27'), 'C2', [84, 66, 33], ['S6', 'S10', 'S20', 'S15'], 980, { buy: { 1: { two: 1 } } });
trip(3, Y('09-07'), 'C1', [85, 66, 32], ['S2', 'S11', 'S18', 'S26'], 960);
trip(4, Y('09-15'), 'C2', [90, 72, 31], ['S7', 'S14', 'S22', 'S9'], 980, { buy: { 2: { two: 1 } } });
trip(5, Y('09-24'), 'C1', [88, 70, 30], ['S3', 'S16', 'S24', 'S21'], 960);
trip(6, Y('10-05'), 'C1', [78, 60, 28], ['S1', 'S8', 'S17', 'S20'], 980, { up: 16500 });
trip(7, Y('10-14'), 'C2', [74, 58, 27], ['S4', 'S13', 'S10', 'S23'], 960, { up: 16000 });
trip(8, Y('10-26'), 'C1', [80, 62, 29], ['S15', 'S6', 'S18', 'S26'], 980, { rest: [[8, .8], [20, 1]] });
trip(9, Y('11-19'), 'C2', [88, 70, 34], ['S20', 'S2', 'S11', 'S14'], 960, { rest: [[9, .6]] });
trip(10, Y('12-22'), 'C1', [98, 78, 36], ['S4', 'S8', 'S1', 'S13'], 960, { up: 19000, owe: 1, rest: [[7, 1]], buy: { 1: { two: 'open' }, 3: { unpaid: 1, due: 7 } } });
/* Ứng trước cho hộ S20 để giữ vườn chuyến tháng 11; phần ứng trừ vào tiền hàng */
on(Y('11-04'), 8, () => { R.ung = pay('PAY', 'supplier', 'S20', Y('11-04'), 80e6, [], 'Ứng trước tiền sầu riêng trái muộn, trừ khi giao hàng'); });

/* ---- Công thức, định mức ---- */
const COSTS = (o) => Object.entries(o).map(([type, amt]) => ({ type, amount: amt }));
const recipe = (id, no, name, note, body, day) => { const r = { id, no, name, note, status: 'Active', ver: 1, ...body, createdBy: SX, createdAt: at(day, '09:00'), history: [{ ver: 1, by: SX, at: at(day, '09:00') }] }, e = NORM.problems(r, prd); if (e.length) throw new Error(no + e.join()); S.recipes.push(r); return r; };
on(START, 7, () => {
  recipe('CT1', 'CT001', 'Cơm Dona cấp đông từ trái loại C', 'Ủ 1,5 đến 2 ngày, bóc múi bỏ hạt, đông -35°C đến khi tâm đạt -18°C', { allow: 4, loss: 0, outs: [{ productId: 'P6', qty: 2300 }, { productId: 'P8', qty: 160 }], lines: [{ productId: 'P3', kind: 'nl', qty: 2460, loss: 68.5, for: '' }, { productId: 'P17', kind: 'bb', qty: 246, loss: 1.5, for: '' }], extras: [{ name: 'Nước rửa trái', qty: 6000, unit: 'lít' }], costs: COSTS({ 'Nhân công': 15400000, 'Điện, nước, gas': 6600000, 'Khấu hao máy': 5000000, 'Khác': 4200000 }) }, START);
  recipe('CT2', 'CT002', 'Cơm Ri6 cấp đông từ trái loại B, C', 'Ủ 1 đến 1,5 ngày, các bước như Dona', { allow: 4, loss: 0, outs: [{ productId: 'P7', qty: 1900 }, { productId: 'P8', qty: 130 }], lines: [{ productId: 'P5', kind: 'nl', qty: 2030, loss: 68, for: '' }, { productId: 'P17', kind: 'bb', qty: 203, loss: 1.5, for: '' }], extras: [{ name: 'Nước rửa trái', qty: 5000, unit: 'lít' }], costs: COSTS({ 'Nhân công': 12800000, 'Điện, nước, gas': 5500000, 'Khấu hao máy': 5000000, 'Khác': 4200000 }) }, START);
  // Nước rửa không nằm trong thành phẩm nên không đưa vào cân bằng khối lượng
  S.recipes.forEach((r) => { r.note += '. Nước rửa ' + (r.id === 'CT1' ? 6 : 5) + ' m³ một mẻ'; r.extras = []; });
});
const dry = (id, no, raw, out, name, day) => on(day, 7, () => recipe(id, no, name, 'Đông sâu -40°C 4 giờ, sấy 26 đến 30 giờ, nhiệt cuối 38°C, độ ẩm dưới 4%. Đóng túi trong phòng ẩm dưới 40%', { allow: 3, loss: 0, outs: [{ productId: out, qty: 2000 }, { productId: 'P11', qty: 4 }], lines: [{ productId: raw, kind: 'nl', qty: 104, loss: 70, for: '' }, { productId: 'P18', kind: 'bb', qty: 2000, loss: 1, for: out }], extras: [], costs: COSTS({ 'Nhân công': 4600000, 'Điện, nước, gas': 3200000, 'Khấu hao máy': 6500000, 'Khác': 1800000 }) }, day));
dry('CT3', 'CT003', 'P6', 'P9', 'Dona sấy thăng hoa túi 50 g', Y('09-10')); dry('CT4', 'CT004', 'P7', 'P10', 'Ri6 sấy thăng hoa túi 50 g', Y('10-28'));
/* Sau 4 mẻ đầu, thu hồi thực tế thấp hơn dự tính nên sửa định mức. Mẻ cũ vẫn giữ bản 1. */
const revise = (id, day, f) => on(day, 7, () => { const r = S.recipes.find((x) => x.id === id); f(r); r.ver++; r.updatedBy = SX; r.updatedAt = at(day, '09:30'); r.history.push({ ver: r.ver, by: SX, at: r.updatedAt }); });
revise('CT1', Y('09-21'), (r) => { r.lines[0].loss = 69.5; }); revise('CT3', Y('10-19'), (r) => { r.lines[0].loss = 70.5; r.costs.find((c) => c.type.startsWith('Điện')).amount = 3400000; });

/* ---- Sản xuất ---- */
const lotOf = (no, pid) => no + '-' + prd(pid).code;
function make(day, rid, items, o = {}) {
  const std = NORM.snap(S.recipes.find((r) => r.id === rid)), kho = rid === 'CT3' || rid === 'CT4', wid = kho ? 'W2' : 'W1', out = kho ? 'W3' : 'W2', main = std.outs[0].productId, side = std.outs[1].productId, raw = std.lines[0].productId, box = std.lines[1].productId;
  const no = 'SX' + pad(S.productions.length + 1, 3), id = 'SXKP' + pad(S.productions.length + 1, 3), take = items(), kg = sum(take, (l) => l.qty), W = (pid) => prd(pid).weightKg, f = kg * (1 - NORM.lossOf(std.lines[0], std)) / std.lines[0].qty, round = kho ? 50 : 10, plan = Math.round(std.outs[0].qty * f / round) * round, vunP = Math.max(1, Math.round(std.outs[1].qty * f / (kho ? 1 : 10)) * (kho ? 1 : 10));
  const PR = { P6: 185000, P7: 128000, P8: 82000, P9: 46000, P10: 41000, P11: 520000 }, end = plus(day, 3);
  const p = { id, no, status: 'OPEN', date: day, due: end, warehouseId: wid, note: o.note || std.name, outs: [{ productId: main, qty: plan, price: PR[main] }, { productId: side, qty: vunP, price: PR[side] }], plan: [], costs: [], byproducts: [], extras: [], method: 'price', logs: [], from: '', recipeId: rid, std, createdBy: SX, createdAt: at(day, '13:00'), history: [] };
  p.plan = NORM.need(std, { [main]: plan, [side]: vunP }, prd, true).map((x) => ({ productId: x.productId, qty: x.qty })); S.productions.push(p);
  const log = (d, hm, stage, temp, note) => { if (d + hm <= END + '16:00') p.logs.push({ at: d + 'T' + hm, stage, temp, note, by: SX }); };
  const iss = doc('outbounds', { date: day, warehouseId: wid, outType: 'Production', prodId: id, customerId: '', refNo: no, note: 'Nguyên liệu cho ' + no, lines: take.map((l) => ({ productId: raw, qty: l.qty, unit: 'Kg', pickLot: l.lot })) }, SX, '13:45');
  let used = kg; if (o.back) { const l = take.at(-1); doc('returns', { date: plus(day, 1), warehouseId: wid, outboundId: iss.id, outboundNo: iss.no, prodId: id, reason: 'Trả nguyên liệu thừa của ' + no, lines: [{ productId: raw, lot: l.lot, qty: o.back, unit: 'Kg' }] }, SX, '09:00'); used -= o.back; }
  const d1 = plus(day, 1), d2 = plus(day, 2);
  if (kho) {
    log(day, '14:30', 'Rã, xếp khay', -8, 'Cắt miếng 2 cm, xếp khay 9 kg/m²'); log(day, '16:00', 'Đông sâu', -41, 'Giữ -40°C trong 4 giờ'); log(day, '20:30', 'Sấy thăng hoa', -32, 'Chân không 35 Pa');
    log(d1, '10:00', 'Sấy thăng hoa', -12, o.power ? 'Mất điện 70 phút, máy phát chạy chậm, một phần khay bị chảy' : 'Áp suất ổn định'); log(d2, '00:30', 'Sấy giai đoạn 2', 38, 'Sấy tổng ' + (o.power ? 31 : 28) + ' giờ, độ ẩm ' + (o.power ? '3,9' : '3,2') + '%'); log(d2, '08:00', 'Đóng gói', 22, 'Phòng ẩm 35%, cân túi 50 g, thả gói hút ẩm'); log(end, '09:00', 'Nhập kho', 24, 'Kiểm kín túi, dò kim loại');
  } else {
    log(day, '14:00', 'Phân loại', 27, 'Loại trái sâu, thối; treo thẻ lô theo từng vườn'); log(day, '15:30', 'Ủ chín', 28, 'Xếp phòng ủ, thông gió'); log(d1, '16:00', 'Ủ chín', 27, 'Kiểm độ chín: cuống khô, trái có mùi thơm');
    log(d2, '05:30', 'Rửa, bóc múi', 20, o.sau ? 'Nhiều trái sâu, nhão cơm, phải bỏ' : 'Rửa vỏ, để ráo, tách múi bỏ hạt, soi dị vật'); log(d2, '14:30', 'Cấp đông', -38, 'Đưa vào hầm đông, giữ -35°C trở xuống trên 1 giờ'); log(d2, '21:00', 'Cấp đông', -18, 'Tâm sản phẩm đạt -18°C sau 6 giờ 30 phút');
    if (o.power) log(d2, '18:10', 'Cấp đông', -29, 'Mất điện 50 phút, chạy máy phát; loại phần cơm chảy nước'); log(end, '06:30', 'Đóng gói', 8, 'Dò kim loại, đóng thùng 10 kg, dán nhãn mã lô'); log(end, '09:30', 'Nhập kho lạnh', -20, 'Xếp kho lạnh, ghi nhiệt độ mỗi 4 giờ');
  }
  p.logs.sort((a, b) => (a.at < b.at ? -1 : 1)); if (o.open) return p;
  on(end, 8, () => {
    // Thu hồi thực tế quanh 69,5% hao hụt với hàng đông, 70,4% với hàng sấy
    const net = used * (1 - (kho ? .702 + rnd() * .006 : raw === 'P5' ? .676 + rnd() * .012 : .688 + rnd() * .012) - (o.sau ? .022 : 0) - (o.power ? .012 : 0)), vun = kho ? Math.max(2, Math.round(net * .038)) : Math.round(net * .065 / 10) * 10, got = Math.round((net - vun) / W(main) / round) * round;
    const wasteBox = kho ? between(12, 26) : between(2, 5), nBox = kho ? got + wasteBox : Math.ceil((got + vun) / 10) + wasteBox;
    doc('outbounds', { date: d2, warehouseId: wid, outType: 'Production', prodId: id, customerId: '', refNo: no, note: 'Bao bì cho ' + no, lines: [{ productId: box, qty: nBox, unit: 'Cái' }] }, SX, '07:30');
    const old = S.productions.filter((x) => x.costed && x.costed.units[main]).at(-1), T0 = { P6: 142000, P7: 108000, P8: 63000, P9: 33500, P10: 27500, P11: 360000 }, u = (pid) => Math.round(old && old.costed.units[pid] || T0[pid]);
    doc('adjustments', { date: end, warehouseId: out, prodId: id, reason: 'Nhập thành phẩm ' + no, lines: [[main, got], [side, vun]].map(([productId, qty]) => ({ adj: 'inc', type: 'IN', productId, lot: lotOf(no, productId), qty, unit: prd(productId).unit, unitCost: u(productId), mfgDate: d2, expDate: months(d2, prd(productId).shelfMonths), location: kho ? 'Kệ thành phẩm sấy' : S.productions.length % 2 ? 'Kho lạnh dãy A' : 'Kho lạnh dãy B', receiptDate: '' })) }, SX, '09:45');
    const xn = { lab: LAB, sampled: end, tests: { cadimi: 'ok', vango: 'ok', bvtv: 'ok', visinh: 'ok' } };
    if (no === 'SX012') dos('lot', 'kiemlo', { refId: main, lot: lotOf(no, main), no: 'KN-' + no + '-L1', issued: plus(end, 1), ...xn, tests: { ...xn.tests, visinh: 'fail' }, replaced: plus(end, 2), note: 'Lấy mẫu lại vì nghi nhiễm chéo khi lấy mẫu' }, plus(end, 1));
    dos('lot', 'kiemlo', { refId: main, lot: lotOf(no, main), no: 'KN-' + no, issued: plus(end, 2), ...xn }, plus(end, 2)); if (end <= Y('12-20')) dos('lot', 'kiemlo', { refId: side, lot: lotOf(no, side), no: 'KN-' + no, issued: plus(end, 2), note: 'Chung phiếu kiểm nghiệm với lô ' + lotOf(no, main), ...xn }, plus(end, 2)); if (!o.noLog) dos('batch', 'nhietdo', { refId: id, no: 'NĐ-' + no, issued: end, note: kho ? 'Biểu đồ nhiệt độ, chân không của máy sấy' : 'Nhật ký hầm đông và kho lạnh' }, end); dos('batch', 'phieuxuong', { refId: id, no: 'PX-' + no, issued: end }, end);
    if (o.wait) return;
    on(plus(end, 1), 9, () => {
      const k = got * W(main) + vun, m = (v, s = 1e4) => Math.round(v / s) * s;
      p.costs = kho ? [{ type: 'Nhân công', amount: m(1.9e6 + k * 26000), ref: 'Bảng chấm công ' + no }, { type: 'Điện, nước, gas', amount: m(k * (o.power ? 36500 : 32500)), ref: 'Công tơ riêng máy sấy' }, { type: 'Khấu hao máy', amount: 6500000, ref: 'Máy sấy thăng hoa, theo mẻ' }, { type: 'Khác', amount: 1800000, ref: 'Kiểm nghiệm lô' }]
        : [{ type: 'Nhân công', amount: m(k * between(6100, 6500, 50)), ref: 'Bảng chấm công ' + no }, { type: 'Điện, nước, gas', amount: m(k * between(2600, 2800, 20)), ref: 'Phân bổ theo giờ chạy hầm đông' }, { type: 'Khấu hao máy', amount: 5000000, ref: 'Hầm đông, kho lạnh' }, { type: 'Khác', amount: 4200000, ref: 'Kiểm nghiệm lô' }];
      if (!kho) p.byproducts = [{ name: 'Vỏ, hạt bán cho Công ty CP Phân bón Hữu cơ Mẫu', qty: Math.round(used * .62), unit: 'kg', amount: m(used * .62 * 300, 1000) }];
      if (o.power) { p.abnormal = kho ? 3900000 : 5200000; p.abnormalNote = kho ? 'Mất điện 70 phút, bỏ 2 khay bị chảy' : 'Mất điện 50 phút, loại phần cơm chảy nước'; }
      rebuildAll(S); const c = prodCalc(S, p), t = at(plus(end, 1), '09:00');
      p.costed = { at: t, who: KT, material: c.material, other: c.other, byproduct: c.by, abnormal: c.abnormal, total: c.total, byQty: c.byQty, units: c.units, rows: c.rows.map((r) => ({ productId: r.productId, qty: r.qty, cost: r.cost, unit: r.unit, share: r.share, price: r.price })) };
      Object.assign(p, { status: 'DONE', doneBy: KT, doneAt: t }); p.history.push({ to: 'DONE', by: KT, at: t }); rebuildAll(S); if (o.after) o.after(p);
    });
  });
  return p;
}
const L = (r, pid) => r.lines.find((l) => l.productId === pid);
/* Ri6 đầu vụ: loại A bán tươi trong nước, còn lại bóc múi */
[[Y('08-05'), [['S5', 620, 1980], ['S12', 540, 1760], ['S27', 380, 1450]], 46, 27], [Y('08-12'), [['S19', 580, 1840], ['S25', 510, 1620], ['S27', 690, 2130]], 48, 27], [Y('08-21'), [['S28', 420, 1390], ['S12', 600, 1980], ['S23', 640, 2240]], 50, 28]].forEach(([day, who, a, c], i) => {
  on(day, 9, () => { R['r' + i] = who.map(([sid, qa, qc], j) => buy(day, sid, [['P4', qa, a * 1000 + between(-1, 1) * 500], ['P5', qc, c * 1000 + between(-1, 1) * 500]], { hm: ['09:30', '11:00', '14:10'][j], cash: false })); }); on(day, 16, () => make(day, 'CT2', () => R['r' + i].map((r) => L(r, 'P5'))));
  on(plus(day, 1), 9, () => { const q = Math.round(left('P4', 'W1')), s = sell(plus(day, 1), 'C4', 'W1', [{ productId: 'P4', qty: q, price: (a + 11) * 1000 }], { delivery: { status: 'done', doneAt: plus(day, 1) + 'T10:00', mode: 'Khách tự đến lấy' } }, { hm: '08:30' }); pay('RECEIPT', 'customer', 'C4', plus(day, 7), amount(s), [s.id], 'Thu tiền hàng ' + s.no); });
});
/* Dona loại C của mỗi chuyến, thêm hàng C mua của cơ sở đóng gói khác */
const EX = { 1: [2600, 33500], 2: [3100, 33500], 3: [2900, 32500], 4: [3300, 31500], 5: [3400, 30500], 6: [3600, 28500], 7: [4100, 27500], 8: [4000, 29500], 9: [4300, 34500], 10: [3900, 36500] };
const DAYS = ['08-17', '08-27', '09-07', '09-15', '09-24', '10-05', '10-14', '10-26', '11-19', '12-22'].map(Y);
DAYS.forEach((day, i) => { const k = i + 1, z = { 3: { sau: 1 }, 5: { back: 180 }, 6: { power: 1 }, 8: { noLog: 1 } }[k] || {}; on(plus(day, -1), 13, () => { R['e' + k] = buy(plus(day, -1), 'S41', [['P3', EX[k][0], EX[k][1]]], { hm: '14:20' }); }); on(day, 11, () => make(day, 'CT1', () => [...R['c' + k], ...(k === 6 ? [{ lot: layers('P3', 'W1')[0].lot, qty: 180 }] : []), R['e' + k].lines[0], ...(k === 7 ? [R.le1.lines[0]] : [])].filter((l, j, A) => A.findIndex((x) => x.lot === l.lot) === j), z)); });
/* Mẻ thêm từ trái muộn và hàng dạt tháng 11, 12 */
const late = (day, who, price, o = {}) => { on(day, 9, () => { R['l' + day] = who.map(([sid, q], j) => buy(day, sid, [['P3', q, price * 1000 + between(-1, 1) * 500]], { hm: ['09:40', '10:50', '14:00', '15:10'][j], ...(o.buy || {}) })); }); on(day, 16, () => make(day, 'CT1', () => R['l' + day].concat(o.plus ? [R[o.plus]] : []).map((r) => r.lines[0]), o)); };
late(Y('11-02'), [['S9', 2150], ['S22', 2480], ['S41', 3300]], 30); late(Y('12-02'), [['S7', 1980], ['S24', 1760], ['S16', 1840], ['S41', 3800]], 34, { plus: 'le3' }); late(Y('12-10'), [['S10', 2360], ['S15', 2240], ['S3', 1690], ['S41', 3300]], 35, { plus: 'le2' }); late(Y('12-29'), [['S18', 2280], ['S26', 2150], ['S6', 1940]], 37, { open: 1, buy: { unpaid: 1 } });

/* Sấy thăng hoa: lấy cơm đông lạnh, lô nhập trước dùng trước */
const fd = (day, rid, kg, o = {}) => on(day, 8, () => make(day, rid, () => { let q = kg; const out = []; for (const l of layers(rid === 'CT3' ? 'P6' : 'P7', 'W2')) { const t = Math.min(q, l.remaining); out.push({ lot: l.lot, qty: t }); q -= t; if (q <= 0) break; } if (q > 0) throw new Error('thiếu cơm ' + day); return out; }, o));
fd(Y('09-14'), 'CT3', 200, { note: 'Mẻ thử đầu tiên, nửa công suất' }); fd(Y('10-08'), 'CT3', 350); fd(Y('10-20'), 'CT3', 350); fd(Y('10-30'), 'CT4', 350); fd(Y('11-05'), 'CT3', 350); fd(Y('11-12'), 'CT3', 350, { power: 1 }); fd(Y('11-20'), 'CT4', 350); fd(Y('11-25'), 'CT3', 350); fd(Y('12-01'), 'CT3', 350); fd(Y('12-07'), 'CT4', 350); fd(Y('12-12'), 'CT3', 350); fd(Y('12-17'), 'CT3', 350); fd(Y('12-21'), 'CT3', 350); fd(Y('12-27'), 'CT3', 350, { wait: 1 }); fd(Y('12-30'), 'CT4', 350, { open: 1 });

/* ---- Bao bì ---- */
on(Y('08-10'), 8, () => order(Y('08-10'), 'S43', 'W1', [['P16', 2500, 21800, 'T18-2608'], ['P17', 1200, 13900, 'T10-2608']], { term: 30, unload: 400000, pay: [[28, 1]] })); on(Y('09-10'), 8, () => order(Y('09-10'), 'S43', 'W1', [['P16', 3000, 21800, 'T18-2609'], ['P17', 1200, 13900, 'T10-2609']], { term: 30, unload: 450000, pay: [[29, 1]] })); on(Y('10-08'), 7, () => order(Y('10-08'), 'S43', 'W1', [['P16', 2400, 22000, 'T18-2610'], ['P17', 1000, 14000, 'T10-2610']], { term: 30, unload: 380000, pay: [[30, 1]] }));
on(Y('10-02'), 9, () => order(Y('10-02'), 'S43', 'W2', [['P18', 12000, 2550, 'TUI-2610']], { term: 30, pay: [[27, 1]] })); on(Y('11-16'), 8, () => order(Y('11-16'), 'S43', 'W2', [['P18', 15000, 2500, 'TUI-2611']], { term: 30, pay: [[30, .5]] })); on(Y('12-08'), 8, () => order(Y('12-08'), 'S43', 'W1', [['P16', 1500, 22200, 'T18-2612'], ['P17', 800, 14100, 'T10-2612']], { term: 30, unload: 300000 }));

/* ---- Phân hữu cơ: nhập theo đợt bón, bán chịu cho thành viên, trừ vào tiền sầu riêng ---- */
on(Y('08-20'), 8, () => order(Y('08-20'), 'S42', 'W4', [['P12', 600, 108000, 'VS-2608', '2026-08-05'], ['P13', 300, 164000, 'VN-2608', '2026-08-03']], { term: 45, unload: 1350000, pay: [[40, 1]] })); on(Y('09-22'), 8, () => order(Y('09-22'), 'S42', 'W4', [['P12', 1400, 108000, 'VS-2609', '2026-09-08'], ['P13', 900, 164000, 'VN-2609', '2026-09-05'], ['P14', 200, 408000, 'KH-2609', '2026-09-01']], { term: 45, unload: 4200000, pay: [[20, .4], [44, 1]] }));
on(Y('10-19'), 8, () => order(Y('10-19'), 'S42', 'W4', [['P12', 1000, 109000, 'VS-2610', '2026-10-06'], ['P13', 550, 165000, 'VN-2610', '2026-10-02'], ['P14', 100, 410000, 'KH-2610', '2026-10-01'], ['P15', 40, 560000, 'DC-2503', '2025-03-12']], { term: 45, note: 'Đơn giá chưa gồm thuế GTGT. Đạm cá cận hạn nên được giảm giá.', unload: 2700000, pay: [[30, .5], [45, .3]] })); on(Y('12-04'), 8, () => order(Y('12-04'), 'S42', 'W4', [['P12', 700, 110000, 'VS-2611', '2026-11-20'], ['P13', 300, 166000, 'VN-2611', '2026-11-18'], ['P14', 60, 412000, 'KH-2611', '2026-11-15']], { term: 45, unload: 1500000 }));
const GIA = { P12: [122000, 130000], P13: [184000, 195000], P14: [452000, 475000], P15: [690000, 730000] };
/** mode: tru = trừ vào tiền sầu riêng, ck/mat = trả ngay, no = còn nợ, mot = trả một phần */
const phan = (md, k, rows, mode, x = {}) => on(Y(md), 10, () => { const day = Y(md), tv = +k.slice(1) <= 26, s = sell(day, k, 'W4', rows.map(([productId, qty]) => ({ productId, qty, price: GIA[productId][tv ? 0 : 1] })), { dueDate: plus(day, tv ? 60 : 30), note: tv ? 'Bán chịu cho thành viên theo phiếu đăng ký bón sau thu hoạch.' : 'Bán cho nông hộ ngoài HTX.', delivery: { status: 'done', doneAt: day + 'T14:30', mode: 'Tự vận chuyển', driver: HT, byId: 'U8' }, ...x.d }, { by: VT, hm: '09:45', ...x.o }), a = amount(s); if (x.keep) R[x.keep] = s;
  if (mode === 'ck' || mode === 'mat') pay('RECEIPT', 'customer', k, day, a, [s.id], 'Thu tiền phân ' + s.no, mode === 'mat' ? 'Tiền mặt' : 'Chuyển khoản'); if (mode === 'mot') pay('RECEIPT', 'customer', k, plus(day, x.after || 20), Math.round(a * .5 / 1e5) * 1e5, [s.id], 'Trả một phần tiền phân ' + s.no); if (typeof mode === 'number') pay('RECEIPT', 'customer', k, plus(day, mode), a, [s.id], 'Thu tiền phân ' + s.no); });
phan('08-08', 'K12', [['P13', 40]], 30); phan('08-10', 'K5', [['P12', 60]], 'mat'); phan('08-14', 'K31', [['P12', 30]], 'mat'); phan('08-24', 'K19', [['P12', 80], ['P15', 4]], 45); phan('08-29', 'K25', [['P13', 45]], 38);
phan('09-03', 'K33', [['P12', 70]], 'no'); phan('09-08', 'K1', [['P12', 120], ['P13', 60]], 'tru', { keep: 'f1' }); phan('09-10', 'K4', [['P13', 130], ['P14', 30]], 'tru', { keep: 'f4' }); phan('09-12', 'K8', [['P12', 160], ['P15', 6]], 'tru', { keep: 'f8' }); phan('09-17', 'K13', [['P13', 110]], 'tru', { keep: 'f13' }); phan('09-25', 'K10', [['P12', 150], ['P14', 20]], 'tru', { keep: 'f10' }); phan('09-28', 'K32', [['P13', 25]], 'mat');
[['10-01', 'K2', [['P12', 130], ['P13', 40]], 'tru', 'f2'], ['10-02', 'K6', [['P13', 100], ['P14', 25]], 'tru', 'f6'], ['10-06', 'K7', [['P12', 120]], 40], ['10-07', 'K9', [['P12', 100], ['P14', 15]], 35], ['10-09', 'K11', [['P13', 95]], 'tru', 'f11'], ['10-12', 'K14', [['P12', 110], ['P13', 30]], 'tru', 'f14'], ['10-13', 'K16', [['P12', 90]], 30], ['10-16', 'K3', [['P13', 70]], 42], ['10-17', 'K21', [['P12', 100]], 'no'], ['10-21', 'K22', [['P12', 120], ['P15', 5]], 30], ['10-22', 'K24', [['P13', 80]], 'mot'], ['10-23', 'K34', [['P12', 60], ['P14', 10]], 'mot'], ['10-27', 'K17', [['P12', 90]], 'no'], ['10-29', 'K26', [['P13', 105], ['P14', 20]], 50]].forEach(([d, k, r, m, keep]) => phan(d, k, r, m, { keep }));
[['11-03', 'K20', [['P12', 170], ['P13', 60]], 'tru', 'f20'], ['11-04', 'K15', [['P13', 120]], 40], ['11-06', 'K18', [['P12', 130], ['P14', 20]], 'no'], ['11-09', 'K23', [['P12', 85]], 30], ['11-10', 'K35', [['P13', 40]], 'ck'], ['11-13', 'K12', [['P12', 70]], 'no'], ['11-17', 'K5', [['P13', 55]], 'mot'], ['11-18', 'K25', [['P12', 65]], 'no'], ['11-24', 'K9', [['P13', 60], ['P15', 6]], 'no'], ['11-27', 'K7', [['P12', 110], ['P14', 15]], 'no'], ['11-30', 'K32', [['P12', 45]], 'no']].forEach(([d, k, r, m, keep]) => phan(d, k, r, m, { keep }));
[['12-03', 'K16', [['P12', 100]], 'no'], ['12-05', 'K1', [['P13', 90], ['P14', 25]], 'tru', 'f1b'], ['12-08', 'K19', [['P12', 70]], 'no'], ['12-09', 'K22', [['P13', 85]], 'no'], ['12-11', 'K31', [['P12', 50], ['P13', 20]], 'mat'], ['12-14', 'K3', [['P12', 95]], 'no'], ['12-15', 'K26', [['P12', 120], ['P14', 18]], 'no'], ['12-18', 'K20', [['P13', 100]], 'no'], ['12-23', 'K24', [['P12', 90]], 'no'], ['12-28', 'K35', [['P13', 35]], 'ck']].forEach(([d, k, r, m, keep]) => phan(d, k, r, m, { keep }));
/* Trừ nợ phân vào tiền sầu riêng: một phiếu thu và một phiếu chi cùng số tiền, theo biên bản hai bên ký */
let bb = 0; const offset = (day, i, keys) => on(day, 18, () => { const F = keys.map((k) => R[k]), v = sum(F, amount), r = S.docs.receipts.filter((x) => x.supplierId === 'S' + i && x.status === 'POSTED').at(-1), n = 'BB-CT-' + pad(++bb, 2), ck = pays.find((p) => p.type === 'PAY' && p.docIds.includes(r.id) && p.date >= r.date), room = ck ? ck.amount : amount(r); if (v > room) throw new Error('cấn trừ vượt ' + i);
  if (ck) { ck.amount -= v; ck.note += ', đã trừ tiền phân theo ' + n; } pay('PAY', 'supplier', 'S' + i, r.date, v, [r.id], 'Cấn trừ tiền phân vào ' + r.no + ', biên bản ' + n, 'Cấn trừ công nợ'); pay('RECEIPT', 'customer', 'K' + i, r.date, v, F.map((x) => x.id), 'Cấn trừ vào tiền sầu riêng ' + r.no + ', biên bản ' + n, 'Cấn trừ công nợ'); });
offset(Y('10-03'), 1, ['f1']); offset(Y('10-03'), 8, ['f8']); offset(Y('10-12'), 4, ['f4']); offset(Y('10-12'), 13, ['f13']); offset(Y('10-13'), 10, ['f10']); offset(Y('10-24'), 6, ['f6']); offset(Y('11-17'), 2, ['f2']); offset(Y('11-18'), 11, ['f11']); offset(Y('11-18'), 14, ['f14']); offset(Y('11-17'), 20, ['f20']); offset(Y('12-21'), 1, ['f1b']);

/* ---- Bán hàng cấp đông, sấy ---- */
const fz = (day, cid, items, z) => on(Y(day), 14, () => { R['z' + day] = exportDoc(Y(day), cid, 'W2', items().flatMap(([p, q, u]) => pick(p, 'W2', q, usd(u))), { note: 'Cơm sầu riêng cấp đông, thùng 10 kg, container lạnh 20 feet đặt -20°C.', ...z }); });
fz('09-29', 'C3', () => [['P6', 7900, 6.6], ['P7', 900, 4.8]], { rest: [[9, 1]] }); fz('11-10', 'C3', () => [['P6', 9400, 6.3]], { rest: [[10, 1]] }); fz('12-29', 'C3', () => [['P6', 8200, 6.9]], { transit: 1, miss: 1 });
dom(Y('08-19'), 'C8', 'W2', () => [['P8', 120, 84000], ['P7', 80, 132000]], 0); dom(Y('09-04'), 'C5', 'W2', () => [['P8', 400, 80000], ['P7', 600, 126000]], 12, { dueDate: plus(Y('09-04'), 15) }); dom(Y('09-18'), 'C8', 'W2', () => [['P7', 150, 132000]], 0); dom(Y('10-10'), 'C5', 'W2', () => [['P8', 480, 81000], ['P7', 500, 126000]], 14, { dueDate: plus(Y('10-10'), 15) }, { keep: 'd10' }); dom(Y('10-24'), 'C8', 'W2', () => [['P7', 160, 133000]], 2); dom(Y('11-14'), 'C5', 'W2', () => [['P8', 600, 82000], ['P6', 300, 198000]], 15, { dueDate: plus(Y('11-14'), 15) }); dom(Y('12-05'), 'C8', 'W2', () => [['P7', 140, 134000]], 0); dom(Y('12-11'), 'C5', 'W2', () => [['P8', 500, 83000]], null, { dueDate: plus(Y('12-11'), 15) });
dom(Y('09-25'), 'C7', 'W3', () => [['P9', 500, 46000]], 10, {}, { fifo: 1 }); dom(Y('10-16'), 'C7', 'W3', () => [['P9', 900, 46000]], 15, { dueDate: plus(Y('10-16'), 15) }, { fifo: 1 }); dom(Y('10-28'), 'C6', 'W3', () => [['P9', 1500, 45000]], 12, { dueDate: plus(Y('10-28'), 15) }, { keep: 'd28' }); dom(Y('11-11'), 'C7', 'W3', () => [['P9', 700, 46000], ['P10', 600, 41000]], 16, { dueDate: plus(Y('11-11'), 15) }); dom(Y('11-26'), 'C6', 'W3', () => [['P9', 2500, 45000], ['P10', 700, 40000]], 14, { dueDate: plus(Y('11-26'), 15) });
dom(Y('12-03'), 'C5', 'W3', () => [['P11', 16, 540000]], 12, { dueDate: plus(Y('12-03'), 15) }); dom(Y('12-08'), 'C7', 'W3', () => [['P9', 1000, 46500], ['P10', 600, 41500]], 14, { dueDate: plus(Y('12-08'), 15) }); dom(Y('12-16'), 'C6', 'W3', () => [['P9', 3500, 45000], ['P10', 1500, 40000]], null, { dueDate: plus(Y('12-16'), 10), note: 'Đơn quà Tết đợt 1.' }, { keep: 'tet' }); dom(Y('12-26'), 'C7', 'W3', () => [['P9', 1200, 46500]], null, { dueDate: plus(Y('12-26'), 15) }, { fifo: 1 });
on(Y('12-24'), 9, () => pay('RECEIPT', 'customer', 'C6', Y('12-24'), 100e6, [R.tet.id], 'Khách trả trước một phần đơn quà Tết ' + R.tet.no));
/* Khách trả hàng */
const back = (day, key, i, qty, reason) => on(Y(day), 10, () => { const o = R[key], l = o.lines[i]; doc('returns', { date: Y(day), warehouseId: o.warehouseId, outboundId: o.id, outboundNo: o.no, reason, lines: [{ productId: l.productId, lot: l.pickLot, qty, unit: l.unit }], delivery: { status: 'done', doneAt: Y(day) + 'T09:30', mode: 'Khách tự đến lấy' } }, KD, '10:20'); });
back('11-02', 'd28', 0, 40, 'Túi hở mép do hàn nhiệt lỗi, khách trả lại 40 túi'); back('10-12', 'd10', 0, 20, 'Thùng rách khi bốc hàng, cơm còn đông cứng, nhập lại kho');

/* Hủy hàng, xuất dùng, đảo phiếu, phiếu chi hủy */
on(Y('09-14'), 7, () => { const l = layers('P1', 'W1')[0]; doc('disposals', { date: Y('09-14'), warehouseId: 'W1', approver: GD, reason: 'Trái nứt vỏ, thối cuống khi trữ, có biên bản và ảnh chụp', lines: [{ productId: 'P1', lot: l.lot, qty: 46, unit: 'Kg' }] }, TK, '08:10'); });
on(Y('11-03'), 9, () => { doc('disposals', { date: Y('11-03'), warehouseId: 'W3', approver: GD, reason: 'Túi hàn hở, sản phẩm hút ẩm, không bán lại được', lines: [{ productId: 'P9', lot: R.d28.lines[0].pickLot, qty: 40, unit: 'Túi' }] }, TK, '09:00'); });
on(Y('12-20'), 9, () => doc('disposals', { date: Y('12-20'), warehouseId: 'W4', reason: 'Bao rách, phân ẩm vón cục do dột mái kho', lines: [{ productId: 'P12', lot: layers('P12', 'W4')[0].lot, qty: 8, unit: 'Bao' }] }, TK, '09:00'));
on(Y('10-30'), 7, () => doc('outbounds', { date: Y('10-30'), warehouseId: 'W4', outType: 'Internal', customerId: '', refNo: '', note: 'Bón vườn trình diễn 0,5 ha của HTX', lines: [{ productId: 'P12', qty: 25, unit: 'Bao' }] }, VT, '08:00'));
on(Y('12-13'), 9, () => doc('outbounds', { date: Y('12-13'), warehouseId: 'W3', outType: 'Custom', outReason: 'Hàng mẫu, hội chợ', customerId: '', refNo: '', note: 'Hội chợ hàng Tết, phát dùng thử', lines: [{ productId: 'P9', qty: 60, unit: 'Túi' }] }, KD, '09:00'));
on(Y('10-15'), 12, () => { const s = sell(Y('10-15'), 'K3', 'W4', [{ productId: 'P13', qty: 700, price: 184000 }], { note: 'Nhập nhầm số lượng 700 thay vì 70.' }, { by: VT, hm: '16:00', noVat: 1 }), t = at(Y('10-15'), '17:05'); s.history.push({ from: 'POSTED', to: 'CANCELLED', by: KT, at: t, reason: 'Nhập nhầm số lượng, lập lại phiếu đúng' }); Object.assign(s, { status: 'CANCELLED', reversed: true, reversedAt: t, reversedBy: KT, reverseReason: 'Nhập nhầm số lượng, lập lại phiếu đúng' }); rebuildAll(S); });
on(Y('11-21'), 8, () => pay('PAY', 'supplier', 'S11', Y('11-21'), 25e6, [], 'Chi trùng, đã hủy trong ngày', 'Chuyển khoản', { status: 'CANCELLED', cancelReason: 'Lập trùng phiếu', cancelledBy: KT, cancelledAt: at(Y('11-21'), '17:00') }));
/* Mua lẻ trái dạt trả tiền mặt: dưới 5 triệu, một lần được miễn vì hộ ở địa bàn khó khăn, một lần vượt ngưỡng để thấy cảnh báo thuế */
on(Y('10-14'), 8, () => { R.le1 = buy(Y('10-14'), 'S27', [['P3', 130, 26000]], { small: 1, cash: 1, hm: '08:20', at: '08:00' }); }); on(Y('12-02'), 8, () => { R.le3 = buy(Y('12-02'), 'S5', [['P3', 190, 32000]], { small: 1, cash: 1, hm: '08:20', at: '08:00' }); }); on(Y('12-10'), 8, () => { R.le2 = buy(Y('12-10'), 'S29', [['P3', 215, 34000]], { small: 1, cash: 1, hm: '08:20', at: '08:00' }); });

/* Kiểm kê: mỗi tháng một kho */
const count = (day, wid, diffs, o = {}) => on(day, 20, () => {
  const m = new Map(); allLedger(S).filter((x) => x.warehouseId === wid && x.date <= day).forEach((x) => { const k = x.productId + '|' + x.lot, r = m.get(k) || { productId: x.productId, lot: x.lot, q: 0, v: 0 }; r.q += x.qin + x.qret - x.qout - x.qdis; r.v += x.value; m.set(k, r); });
  const q3 = (v) => Math.round(v * 1e3) / 1e3, lines = [...m.values()].filter((r) => r.q > .0005).map((r) => ({ productId: r.productId, lot: r.lot, unit: prd(r.productId).unit, book: q3(r.q), cost: Math.round(r.v / r.q), counted: q3(r.q), cause: '', note: '' }));
  diffs.forEach(([pid, d, cause, note]) => { const l = lines.find((x) => x.productId === pid && x.book > 50); l.counted = l.book + d; l.cause = cause; l.note = note; });
  const n = S.counts.length + 1, c = { id: 'KK' + pad(n, 4), no: 'KK' + pad(n, 3), date: day, warehouseId: wid, status: o.wait ? 'SUBMITTED' : 'APPROVED', lines, createdBy: TK, createdAt: at(day, '16:00'), submittedBy: TK, submittedAt: at(day, '17:00'), ...(o.wait ? {} : { approvedBy: GD, approvedAt: at(day, '17:20') }) }; S.counts.push(c); if (o.wait) return;
  const adj = lines.filter((l) => l.counted !== l.book); if (adj.length) c.adjId = doc('adjustments', { date: day, warehouseId: wid, reason: 'Chênh lệch kiểm kê ' + c.no, countId: c.id, lines: adj.map((l) => ({ adj: 'qty', type: 'OUT', productId: l.productId, lot: l.lot, delta: l.counted - l.book, qty: l.book - l.counted, unit: l.unit, note: l.note })) }, TK, '17:30').id;
});
count(Y('08-31'), 'W4', [['P12', -2, 'hao', 'Bao rách khi đảo pallet, phân rơi vãi']]); count(Y('09-30'), 'W2', [['P8', -4, 'hao', 'Túi rách, rơi vãi khi đảo kho']]); count(Y('10-31'), 'W4', [['P13', -1, 'mat', 'Thiếu 1 bao, thủ kho nhận bồi thường']]); count(Y('11-30'), 'W2', [['P6', -7, 'hao', 'Hao hụt do bốc hơi, rách túi']]); count(Y('12-28'), 'W3', []); count(Y('12-30'), 'W4', [['P13', -3, 'cho', 'Đếm lần 2 vẫn thiếu, đang tra phiếu giao']], { wait: 1 });

/* Việc đang dở hôm nay: chờ duyệt, nháp, đơn đang giao, tiền thu hộ chờ kế toán xác nhận */
on(END, 9, () => { buy(END, 'S22', [['P1', 1480, 100000], ['P2', 860, 80000], ['P3', 540, 34000]], { stop: 'SUBMITTED', hm: '10:15' }); });
on(END, 10, () => { sell(END, 'K14', 'W4', [{ productId: 'P12', qty: 80, price: GIA.P12[0] }], { dueDate: plus(END, 60), delivery: { status: 'plan', planAt: '2027-01-02T08:00', driver: HT, byId: 'U8' } }, { by: VT, hm: '09:10', stop: 'SUBMITTED' }); sell(END, 'C6', 'W3', [{ productId: 'P9', qty: 1500, price: 45000 }], { note: 'Đơn quà Tết đợt 2, giao từ 04/01/2027 nên hóa đơn theo thuế suất 10%.', delivery: { status: 'plan', planAt: '2027-01-04T08:00' } }, { hm: '09:40', stop: 'DRAFT' }); });
on(Y('12-30'), 11, () => { sell(Y('12-30'), 'K33', 'W4', [{ productId: 'P12', qty: 32, price: GIA.P12[1] }], { collect: { amount: 2000000, method: 'Tiền mặt', by: HT, at: at(Y('12-30'), '15:20') }, payMethod: 'Tiền mặt', dueDate: plus(Y('12-30'), 30), note: 'Khách trả trước 2 triệu khi nhận hàng.' }, { by: VT, hm: '13:40', noVat: 1 }); });

/* ---- Chạy lịch: việc phát sinh trong lúc chạy được xếp tiếp vào hàng ---- */
while (T.length) { let k = 0; T.forEach((e, i) => { if (e[0] < T[k][0] || e[0] === T[k][0] && e[1] < T[k][1]) k = i; }); const [e] = T.splice(k, 1); if (e[0].slice(0, 10) <= END) e[2](); }

/* Phiếu ứng trước gắn vào lần giao hàng, bớt phần chuyển khoản của lần đó */
{ const r = S.docs.receipts.filter((x) => x.supplierId === 'S20').at(-1), p = pays.find((x) => x !== R.ung && x.type === 'PAY' && x.method === 'Chuyển khoản' && x.docIds.includes(r.id)); p.amount -= R.ung.amount; p.note += ', trừ 80 triệu đã ứng'; }
const num = { PAY: 0, RECEIPT: 0 }; pays.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).forEach((p, i) => S.payments.push({ id: 'PAY' + pad(i + 1, 4), no: (p.type === 'PAY' ? 'PC' : 'PT') + pad(++num[p.type], 4), ...p }));
/* Người dùng đã xác nhận đúng lô khi giao cho đơn quà Tết */
R.d28.lotCheck = { lines: Object.fromEntries(R.d28.lines.map((l) => [l.lineNo, [{ lot: l.pickLot, qty: l.qty }]])), by: TK, at: at(Y('10-28'), '16:40') };

for (const id of ['S27', 'S28']) S.suppliers.find((x) => x.id === id).msvt = 'VN-DLRC-9005'; // vườn ngoài thứ ba chưa có mã, để thấy cảnh báo ở container cuối năm
/* ---- Hồ sơ pháp lý ---- */
const cty = (type, no, i, e, note = '') => dos('company', type, { no, issued: plus(END, i), expires: e ? plus(END, e) : '', note }, START);
cty('dkkd', 'ĐK-MẪU-0001', -1500, 0, 'Bổ sung ngành nghề chế biến và bán phân bón'); cty('attp', 'ATTP-MẪU-0001', -400, 695, 'Sơ chế, cấp đông, sấy thăng hoa'); cty('csdg', 'VN-DLCS-9001', -350, 0); cty('nuocxk', 'GACC-MẪU-0001', -320, 1500, 'Cơ sở sản xuất sầu riêng đông lạnh'); cty('pccc', 'PCCC-MẪU-0001', -380, 0); cty('moitruong', 'MT-MẪU-0001', -380, 1400); cty('nuoc', 'KN-NƯỚC-MẪU', -350, 15, 'Sắp hết hạn, lấy mẫu lại đầu tháng 01/2027'); cty('suckhoe', 'DS-MẪU-0001', -372, -7, 'Đã quá hạn, chờ lịch khám của trạm y tế');
for (const p of ['P6', 'P7', 'P9', 'P10']) { dos('product', 'congbo', { refId: p, no: 'TCB-MẪU-' + prd(p).code, issued: p === 'P10' ? Y('10-26') : p === 'P9' ? Y('09-08') : '2025-08-12' }, p === 'P10' ? Y('10-26') : p === 'P9' ? Y('09-08') : START); if (p !== 'P10') dos('product', 'kiemnghiem', { refId: p, no: 'KN-SP-' + prd(p).code, issued: p === 'P9' ? Y('09-20') : '2026-08-20', expires: p === 'P9' ? '2027-09-20' : '2027-08-20' }, p === 'P9' ? Y('09-20') : Y('08-20')); dos('product', 'nhanhang', { refId: p, no: 'NHAN-' + prd(p).code, issued: p === 'P10' ? Y('10-26') : p === 'P9' ? Y('09-08') : '2025-08-12', note: 'Có thành phần, ngày sản xuất, hạn dùng' }, p === 'P10' ? Y('10-26') : p === 'P9' ? Y('09-08') : START); }
for (const p of ['P12', 'P13', 'P14', 'P15']) dos('product', 'luuhanh', { refId: p, no: 'QĐLH-MẪU-' + p.slice(1), issued: '2024-03-15', expires: p === 'P15' ? '2027-03-15' : '2029-03-15' }, START);
S.suppliers.filter((s) => s.msvt && s.area).forEach((s, i) => { dos('supplier', 'msvt', { refId: s.id, no: s.msvt, issued: '2025-0' + (i % 4 + 3) + '-12', note: 'Hộ ' + s.code + ', ' + String(s.area).replace('.', ',') + ' ha' }, START); if (i % 7 !== 6) dos('supplier', 'camket', { refId: s.id, no: 'CK-' + s.code, issued: Y('07-15'), expires: '2027-07-15', note: 'Nhật ký phun thuốc, thời gian cách ly' }, START); });

/* ---- Sổ thuế, chốt số từng tháng (cùng cách tính với trang Đối soát tháng) ---- */
rebuildAll(S); const posted = (k) => S.docs[k].filter((d) => d.status === 'POSTED'), LG = allLedger(S), prodId = new Map(['outbounds', 'returns', 'adjustments'].flatMap((k) => S.docs[k].filter((d) => d.prodId).map((d) => [d.id, d.prodId])));
S.taxBook = { period: { v: 'q' }, 'prev:2025': { total: 14600000000 }, 'rev:2026': { other: 86000000 }, 'q:2026-Q3': { carry: 0, dom: 42000000 } };
for (const m of ['2026-08', '2026-09', '2026-10', '2026-11']) {
  const to = plus(months(m + '-01', 1), -1), inM = (x) => x.date >= m + '-01' && x.date <= to, sale = new Set(posted('outbounds').filter((o) => o.outType === 'Sales').map((o) => o.id)), M = LG.filter(inM);
  const ret = sum(posted('returns').filter((d) => inM(d) && !d.prodId), (d) => { const o = S.docs.outbounds.find((x) => x.id === d.outboundId); return sum(d.lines, (l) => l.qty * o.lines.find((z) => z.productId === l.productId).price); });
  const wip = sum(S.productions, (p) => { const X = LG.filter((x) => prodId.get(x.docId) === p.id); if (p.status === 'DONE' && !X.some((x) => x.date > to)) return 0; return Math.max(0, -sum(X.filter((x) => x.date <= to), (x) => x.value)); });
  const snap = { stock: sum(LG.filter((x) => x.date <= to), (x) => x.value), wip, rev: sum(posted('outbounds').filter((o) => inM(o) && o.outType === 'Sales'), amount) - ret, cogs: -sum(M.filter((x) => sale.has(x.docId)), (x) => x.value) - sum(M.filter((x) => x.type === 'Hoàn hàng' && !prodId.get(x.docId)), (x) => x.value), buy: sum(M.filter((x) => x.type === 'Nhập kho'), (x) => x.value) };
  S.taxBook['close:' + m] = { at: at(workday(plus(to, 4)), '16:00'), by: KT, open: 0, snap: Object.fromEntries(Object.entries(snap).map(([k, v]) => [k, Math.round(v)])) };
}
S.audit = []; S.recalcLogs = [];
const out = 'functions/_lib/samples/htx-krongpac-2026.json', D = S.derived; S.derived = {}; writeFileSync(out, JSON.stringify(S)); S.derived = D;
if (process.argv[1].endsWith('du-lieu.mjs')) {
  const f = (v) => Math.round(v / 1e6).toLocaleString('vi-VN') + ' tr';
  console.log('Bộ mẫu:', Math.round(JSON.stringify({ ...S, derived: {} }).length / 1024), 'KB', Object.entries(S.docs).map(([k, v]) => k + ':' + v.length).join(' '), 'mẻ', S.productions.length, 'thu chi', S.payments.length, 'hồ sơ', S.dossiers.length);
  for (const [m, v] of Object.entries(S.taxBook).filter(([k]) => k.startsWith('close'))) console.log(m, Object.entries(v.snap).map(([k, x]) => k + ' ' + f(x)).join(' | '));
  for (const w of S.warehouses) for (const p of S.products) { const q = left(p.id, w.id); if (q > 0) console.log(w.id, p.code, Math.round(q * 100) / 100, f(sum(layers(p.id, w.id), (l) => l.remaining * l.unitCost))); }
  for (const p of S.productions) { const c = prodCalc(S, p), k = NORM.compare(p.std, c.inputs.map((a) => ({ productId: a.productId, qty: a.net, cost: a.cost })), c.outs, prd); console.log(p.no, p.date, p.status, p.std.no, 'v' + p.std.ver, Math.round(sum(c.inputs.filter((a) => prd(a.productId).unit === 'Kg'), (a) => a.net)), c.rows.map((r) => prd(r.productId).code + ' ' + r.qty + ' @' + Math.round(r.unit)).join(', '), k.bad.map((r) => prd(r.productId).code + ' ' + r.level + ' ' + (r.pct || 0).toFixed(1) + '%').join(' ')); }
  for (const o of posted('outbounds').filter((x) => x.containerNo)) { const a = Object.values(S.derived).flatMap((r) => r.allocs).filter((x) => x.outboundId === o.id), g = sum(a, (x) => x.totalCost), s = sum(S.docs.costs.filter((x) => x.outboundRef === o.id), (x) => sum(x.lines, (l) => l.amount)); console.log(o.no, o.date, sum(o.lines, (l) => l.qty), 'kg', f(amount(o)), 'vốn', f(g), 'bán', f(s), 'lãi', ((amount(o) - g - s) / amount(o) * 100).toFixed(1) + '%'); }
  void allLayers; void prodWip; void sunday;
}
export { S, R, GD, KT, TK, KD };
