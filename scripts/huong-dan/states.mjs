// Dữ liệu ví dụ cho ảnh minh họa trang hướng dẫn: suy ra từ hai bộ mẫu có sẵn, mọi tên và số đều đặt ra.
const J = (o) => JSON.parse(JSON.stringify(o));
const round = (n) => Math.round(n / 500) * 500;
const cong = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const tong = (d) => d.lines.reduce((s, l) => s + (+l.qty || 0) * (+l.price || 0), 0);

/** Nhân giá theo từng sản phẩm, phiếu thu chi co giãn theo chứng từ gốc. */
function giaMoi(s, he) {
  const ty = {};
  for (const k of ['receipts', 'outbounds']) for (const d of s.docs[k]) {
    const cu = tong(d); d.lines.forEach((l) => { if (l.price) l.price = round(l.price * (he[l.productId] || 1)); }); ty[d.id] = cu ? tong(d) / cu : 1;
  }
  (s.payments || []).forEach((p) => { p.amount = Math.round(p.amount * (ty[(p.docIds || [])[0]] || 1)); });
}
const doiMa = (s, m) => { let t = JSON.stringify(s); for (const [a, b] of m) t = t.split(a).join(b); return JSON.parse(t); };

export function traiCay(s0) { const s = J(s0); s.settings.company = 'Công ty Trái cây Mẫu'; s.settings.orgType = ''; return hoanTat(s); }

export function htx(s0) {
  const s = J(s0); s.settings.company = 'HTX Nông nghiệp Mẫu'; s.settings.orgType = 'htx-ca';
  const giao = {}; s.docs.receipts.forEach((d) => { giao[d.supplierId] = (giao[d.supplierId] || 0) + d.lines.reduce((t, l) => t + +l.qty, 0); });
  s.suppliers.forEach((x, i) => { if (x.kind !== 'Nhà vườn' || i > 15) return; x.kind = 'Thành viên HTX'; x.area = +(/([\d.]+) ha/.exec(x.note || '') || [, 2])[1]; x.planQty = Math.ceil((giao[x.id] || 9000) * [1.1, 1.3, 1.6, 2][i % 4] / 1000) * 1000; });
  s.customers.push({ id: 'C9', code: 'TV-NV001', name: 'Trần Thị Hùng', kind: 'Thành viên HTX', country: 'Việt Nam', phone: '0970818399', status: 'Active' });
  return hoanTat(s);
}

export function vatTu(s0) { const s = J(s0); s.settings.company = 'Đại lý Vật tư Nông nghiệp Mẫu'; return hoanTat(s); }

const FM = { // id: mã, tên, đơn vị, đơn vị phụ, hệ số, nhóm, nhãn hàng, nhà sản xuất, giá bán đích
  P1: ['NN-CAM', 'Nước cam lon 330 ml (thùng 24 lon)', 'Thùng', '', '', 'Đồ uống', 'Cam Mẫu', 0, 198000],
  P2: ['NN-SUOI', 'Nước suối chai 500 ml (thùng 24 chai)', 'Thùng', '', '', 'Đồ uống', 'Suối Mẫu', 0, 96000],
  P3: ['NN-TRA', 'Trà xanh chai 455 ml (thùng 24 chai)', 'Thùng', '', '', 'Đồ uống', 'Trà Mẫu', 1, 215000],
  P4: ['TP-MI', 'Mì ăn liền tôm chua cay (thùng 30 gói)', 'Thùng', '', '', 'Thực phẩm', 'Mì Mẫu', 1, 118000],
  P5: ['TP-GAO', 'Gạo thơm túi 5 kg', 'Túi', '', '', 'Thực phẩm', 'Gạo Mẫu', 2, 125000],
  P6: ['TP-NMAM', 'Nước mắm chai 500 ml', 'Chai', 'Thùng', 12, 'Thực phẩm', 'Mắm Mẫu', 2, 42000],
  P7: ['SUA-180', 'Sữa tươi tiệt trùng hộp 180 ml', 'Hộp', 'Thùng', 48, 'Sữa', 'Sữa Mẫu', 3, 7500],
  P8: ['SUA-CHUA', 'Sữa chua hộp 100 g', 'Hộp', 'Thùng', 48, 'Sữa', 'Sữa Mẫu', 3, 6500],
  P9: ['BK-QUY', 'Bánh quy bơ gói 200 g', 'Gói', 'Thùng', 20, 'Bánh kẹo', 'Bánh Mẫu', 3, 28000],
  P10: ['MP-DGOI', 'Dầu gội chai 650 ml', 'Chai', 'Thùng', 8, 'Hóa mỹ phẩm', 'Tóc Mẫu', 4, 135000],
  P11: ['MP-RCHEN', 'Nước rửa chén chai 750 ml', 'Chai', 'Thùng', 12, 'Hóa mỹ phẩm', 'Sạch Mẫu', 4, 29000],
  P12: ['MP-KDR', 'Kem đánh răng tuýp 180 g', 'Cái', 'Thùng', 36, 'Hóa mỹ phẩm', 'Răng Mẫu', 4, 34000],
  P13: ['BK-KEO', 'Kẹo trái cây hũ 1 kg', 'Hộp', '', '', 'Bánh kẹo', 'Kẹo Mẫu', 3, 88000],
  P14: ['GD-CHAO', 'Chảo chống dính 26 cm', 'Cái', '', '', 'Đồ gia dụng', 'Bếp Mẫu', 5, 165000],
  P15: ['GD-HOP', 'Bộ 3 hộp nhựa đựng thực phẩm', 'Cái', '', '', 'Đồ gia dụng', 'Bếp Mẫu', 5, 79000],
  P16: ['GD-GIAY', 'Giấy vệ sinh lốc 10 cuộn', 'Lốc', '', '', 'Đồ gia dụng', 'Giấy Mẫu', 5, 72000],
};
const FM_NCC = [['NCC-NGK', 'Công ty Nước giải khát Mẫu', 'Nhà sản xuất'], ['NCC-PP', 'Nhà phân phối Hưng Mẫu', 'Nhà phân phối'], ['NCC-TP', 'Công ty Thực phẩm Mẫu', 'Nhà sản xuất'], ['NCC-SUA', 'Công ty Sữa Mẫu', 'Nhà sản xuất'], ['NCC-HMP', 'Công ty Hóa mỹ phẩm Mẫu', 'Nhà nhập khẩu'], ['NCC-GD', 'Công ty Gia dụng Mẫu', 'Nhà phân phối']];
const FM_KH = [['DL-01', 'Đại lý Hai Mẫu', 'Đại lý, nhà bán sỉ'], ['DL-02', 'Đại lý Phước Mẫu', 'Đại lý, nhà bán sỉ'], ['DL-03', 'Đại lý Tư Mẫu', 'Đại lý, nhà bán sỉ'], ['ST-01', 'Siêu thị mini Bình Mẫu', 'Siêu thị, cửa hàng tiện lợi'], ['ST-02', 'Cửa hàng tiện lợi 24h Mẫu', 'Siêu thị, cửa hàng tiện lợi'], ['NH-01', 'Nhà hàng Sen Mẫu', 'Nhà hàng, khách sạn, quán'], ['NH-02', 'Quán cà phê Góc Mẫu', 'Nhà hàng, khách sạn, quán'], ['TH-01', 'Tạp hóa Cô Ba', 'Cửa hàng tạp hóa'], ['TH-02', 'Tạp hóa Chú Tám', 'Cửa hàng tạp hóa'], ['TH-03', 'Tạp hóa Bà Sáu', 'Cửa hàng tạp hóa'], ['TH-04', 'Tạp hóa Minh Mẫu', 'Cửa hàng tạp hóa'], ['DN-01', 'Công ty Suất ăn Mẫu', 'Doanh nghiệp']];
export function fmcg(s0) {
  const cu = {}; s0.docs.outbounds.forEach((d) => d.lines.forEach((l) => { if (l.price) cu[l.productId] = l.price; }));
  s0.docs.receipts.forEach((d) => d.lines.forEach((l) => { if (!cu[l.productId]) cu[l.productId] = l.price * 1.12; }));
  let s = doiMa(s0, s0.products.map((p) => [p.code, FM[p.id][0]]));
  s.settings = { ...s.settings, company: 'Nhà phân phối Hàng tiêu dùng Mẫu', bizType: 'fmcg' };
  for (const k of ['licFert', 'licFertExp', 'licPest', 'licPestExp']) delete s.settings[k];
  s.categories = [...new Set(Object.values(FM).map((x) => x[5]))]; s.units = [...new Set([...s.units, 'Lon', 'Lốc', 'Túi'])];
  s.products = s.products.map((p) => { const [code, name, unit, altUnit, altFactor, category, brand, m] = FM[p.id];
    return { id: p.id, code, name, unit, altUnit, altFactor, category, brand, maker: FM_NCC[m][1], vat: '8%', status: 'Active', minStock: p.minStock, trackLot: true, trackFifo: true, shelfMonths: p.shelfMonths ? Math.min(p.shelfMonths, 12) : '', noExpiry: m === 5, barcode: '893' + String(1e9 + +p.id.slice(1) * 7919).slice(1) + '0' }; });
  s.suppliers.forEach((x, i) => Object.assign(x, { code: FM_NCC[i][0], name: FM_NCC[i][1], kind: FM_NCC[i][2] }));
  s.customers.forEach((x, i) => Object.assign(x, { code: FM_KH[i][0], name: FM_KH[i][1], kind: FM_KH[i][2], contact: '' }));
  Object.assign(s.warehouses[0], { name: 'Kho tổng' }); Object.assign(s.warehouses[1], { code: 'KHO-CH', name: 'Kho cửa hàng' });
  s = doiMa(s, [['Khu phân bón', 'Dãy A'], ['Kho thuốc BVTV (khóa riêng)', 'Dãy B'], ['Kệ vật tư', 'Dãy C'], ['của đại lý.', 'của cửa hàng.'], ['Giao tận vườn, khách', 'Giao tận nơi, khách'], ['Lô nhập đầu vụ mưa', 'Lô nhập đầu tháng'], ['Bao phân hữu cơ rách, ướt', 'Túi gạo rách, ướt'], ['cửa hàng Ea Kar', 'cửa hàng']]);
  s.locations.forEach((x, i) => { x.zone = ['Đồ uống, thực phẩm', 'Sữa, hóa phẩm', 'Gia dụng', 'Chung'][i]; });
  s.docs.receipts.concat(s.docs.outbounds).forEach((d) => d.lines.forEach((l) => { if (l.unit) l.unit = FM[l.productId][2]; if (FM[l.productId][7] === 5) l.expDate = l.mfgDate = ''; }));
  giaMoi(s, Object.fromEntries(Object.entries(FM).map(([id, x]) => [id, x[8] / (cu[id] || x[8])])));
  return hoanTat(s);
}

export function nhaMay(s0) {
  let s = doiMa(s0, [['SR-DONA-A', 'NL-XOAI-1'], ['SR-DONA-B', 'NL-XOAI-2'], ['SR-RI6-A', 'NL-MIT-1'], ['SR-RI6-B', 'NL-MIT-2']]);
  const ten = { P1: 'Xoài nguyên liệu loại 1', P2: 'Xoài nguyên liệu loại 2', P3: 'Mít nguyên liệu loại 1', P4: 'Mít nguyên liệu loại 2' };
  s.settings = { ...s.settings, company: 'Nhà máy Chế biến Mẫu', industries: ['other'], orgType: '', csdgCode: '', agingDays: 15 };
  s.categories = ['Nguyên liệu', 'Thành phẩm', 'Bao bì'];
  s.products.forEach((p) => Object.assign(p, { name: ten[p.id], category: 'Nguyên liệu', spec: '' }));
  const tp = (id, code, name) => ({ ...s.products[0], id, code, name, unit: 'Thùng', category: 'Thành phẩm', spec: 'Thùng 10 kg', vat: '8%', weightKg: 10, weightVal: 10, minStock: 40 });
  s.products.push(tp('P5', 'TP-XOAISAY', 'Xoài sấy dẻo thùng 10 kg'), tp('P6', 'TP-MITSAY', 'Mít sấy giòn thùng 10 kg'));
  Object.assign(s.warehouses[0], { code: 'KHO-NL', name: 'Kho nguyên liệu' });
  s.warehouses.push({ ...s.warehouses[0], id: 'W2', code: 'KHO-TP', name: 'Kho thành phẩm' });
  s.customers = [['KH-01', 'Siêu thị Bình Mẫu'], ['KH-02', 'Công ty Phân phối Mẫu'], ['KH-03', 'Chuỗi cửa hàng Quà Mẫu']].map(([code, name], i) => ({ id: 'C' + (i + 1), code, name, kind: 'Nội địa', country: 'Việt Nam', address: 'TP. Buôn Ma Thuột, Đắk Lắk', status: 'Active' }));
  s.docs.receipts.forEach((d) => { d.note = ''; }); giaMoi(s, { P1: .16, P2: .16, P3: .16, P4: .16 });
  const seq = () => ++s.meta.seq, ban = []; s.payments = s.payments.filter((p) => p.party === 'supplier');
  s.docs.outbounds.forEach((d, i) => {
    Object.assign(d, { outType: 'Internal', customerId: '', refNo: 'ME-' + String(i + 1).padStart(2, '0'), note: 'Xuất nguyên liệu cho mẻ ' + String(i + 1).padStart(2, '0') }); for (const k of ['containerNo', 'sealNo', 'weighDiff', 'dueDate', 'delivery', 'exportInfo', 'export']) delete d[k];
    const p = i % 2 ? 'P6' : 'P5', kg = d.lines.reduce((t, l) => t + +l.qty, 0), qty = Math.round(kg * .15 / 10), lot = (i % 2 ? 'MS' : 'XS') + '-ME' + String(i + 1).padStart(2, '0'), base = { date: d.date, status: 'POSTED', postedAt: d.postedAt, postedBy: d.postedBy, createdAt: d.createdAt, createdBy: 'Phạm Văn Nam', history: [], warehouseId: 'W2' };
    if (!qty) return; let n = seq(); s.docs.adjustments.push({ ...base, id: 'D' + n, seq: n, no: 'DC' + String(i + 1).padStart(3, '0'), reason: 'Nhập thành phẩm mẻ ' + String(i + 1).padStart(2, '0'), lines: [{ lineNo: 1, type: 'IN', adj: 'inc', productId: p, lot, qty, unitCost: 1400000, receiptDate: d.date }] });
    n = seq(); ban.push({ ...base, id: 'D' + n, seq: n, no: 'XK' + String(100 + i), createdBy: 'Trần Minh Khoa', outType: 'Sales', customerId: 'C' + (i % 3 + 1), refNo: '', dueDate: cong(d.date, 30), note: '', lines: [{ lineNo: 1, productId: p, qty: Math.max(1, Math.round(qty * .8)), price: 1800000 }] });
    const x = ban.at(-1); if (i < 18) s.payments.push({ id: 'PT' + i, no: 'PT' + String(i + 1).padStart(4, '0'), type: 'RECEIPT', party: 'customer', partyId: x.customerId, date: cong(d.date, 5), amount: tong(x), method: 'Chuyển khoản', account: '', note: 'Thu tiền hàng ' + x.no, docIds: [x.id], status: 'POSTED', createdBy: 'Lê Thị Hồng', createdAt: d.createdAt });
  });
  s.docs.outbounds.push(...ban); Object.assign(s.meta.counters, { outbounds: 130, adjustments: s.docs.adjustments.length });
  s.docs.disposals.forEach((d) => { d.reason = 'Nguyên liệu dập, hỏng khi phân loại'; });
  return hoanTat(s);
}
function hoanTat(s) { s.derived = {}; s.audit = []; s.recalcLogs = []; s.settings.setup = { approval: 1 }; s.settings.printInfo = { name: s.settings.company, tax: '6000000000', phone: '0262 000 000', address: '01 Đường Mẫu, TP. Buôn Ma Thuột, Đắk Lắk', director: 'Nguyễn Văn Mẫu', accountant: 'Trần Thị Mẫu' }; return s; }
export const NGANH = { 'trai-cay': ['durian-30d', traiCay], 'nha-may': ['durian-30d', nhaMay], 'vat-tu': ['agri-input-30d', vatTu], fmcg: ['agri-input-30d', fmcg], htx: ['durian-30d', htx] };
